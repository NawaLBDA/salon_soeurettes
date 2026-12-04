const mediaTypes = {"image/jpeg":".jpg","image/png":".png","image/webp":".webp","video/mp4":".mp4","video/webm":".webm"};
const contentTypes = {html:"text/html; charset=utf-8", css:"text/css; charset=utf-8", js:"text/javascript; charset=utf-8",svg:"image/svg+xml",jpg:"image/jpeg",png:"image/png"};
const encoder = new TextEncoder();
const cookies = "Path=/; Secure; HttpOnly; SameSite=Lax";
const bridalOptions = ["Coiffure de mariée avec styliste","Maquillage de mariée","Épilation des sourcils","Extensions des sourcils"];
function json(data, status = 200, headers = {}) {
  return Response.json(data, {status, headers:{"Cache-Control":"no-store", ...headers}});
}
class RequestError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function fail(message,status) { throw new RequestError(message,status); }
function db(env, sql, ...args) { return env.DB.prepare(sql).bind(...args); }
function phoneNumber(value) {
  const number = String(value ?? "").replace(/[ .()-]/g,"").replace(/^0/,"+212");
  if (!/^\+212[67]\d{8}$/.test(number)) fail("Indiquez un numéro mobile marocain valide.");
  return number;
}
function asText(value,max,min=0) {
  if (typeof value !== "string" || value.trim().length < min || value.length > max) fail("Vérifiez les champs du formulaire.");
  return value.trim();
}
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2,"0")).join("");
const random = size => hex(crypto.getRandomValues(new Uint8Array(size)));
const digest = async value => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
function equals(a,b) {
  let difference = a.length ^ b.length;
  for (let i=0;i<a.length;i++) difference |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0);
  return difference === 0;
}
async function passwordHash(password,salt) {
  const key = await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:encoder.encode(salt),iterations:100000,hash:"SHA-256"},key,256));
}
async function limit(env,key,seconds,max) {
  const window = Math.floor(Date.now()/1000/seconds);
  const scopedKey = await digest(key);
  const row = await db(env,`INSERT INTO limits (key,"window",hits) VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN limits."window"=excluded."window" THEN limits.hits+1 ELSE 1 END, "window"=excluded."window" RETURNING hits`,scopedKey,window).first();
  if (row.hits > max) fail("Trop de tentatives. Réessayez plus tard.",429);
}
function isAdmin(env,phone,verified) {
  return Boolean(verified) && (env.ADMIN_PHONES ?? "").split(",").map(value=>value.trim()).includes(phone);
}
async function session(request,env) {
  const token = request.headers.get("Cookie")?.match(/(?:^|;\s*)__Host-salon=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!token) return null;
  const hashed = await digest(token);
  const account = await db(env,"SELECT a.phone,a.name,a.phone_verified FROM sessions s JOIN accounts a ON a.phone=s.phone WHERE s.token=? AND s.expires>?",hashed,Date.now()).first();
  return account && {...account, admin:isAdmin(env,account.phone,account.phone_verified), token:hashed};
}
async function createSession(env,account) {
  const token = random(32);
  const expires = Date.now()+7*86400000;
  await env.DB.batch([db(env,"DELETE FROM sessions WHERE expires<=?",Date.now()),db(env,"INSERT INTO sessions VALUES (?,?,?)",await digest(token),account.phone,expires)]);
  return json({user:{phone:account.phone,name:account.name,admin:isAdmin(env,account.phone,account.phone_verified)}},200,{"Set-Cookie":"__Host-salon="+token+"; Max-Age=604800; "+cookies});
}
async function verify(env,action,data) {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_VERIFY_SERVICE_SID) fail("La vérification SMS sera disponible après activation par le salon.",503);
  const response = await fetch("https://verify.twilio.com/v2/Services/"+encodeURIComponent(env.TWILIO_VERIFY_SERVICE_SID)+"/"+action,{
    method:"POST",headers:{Authorization:"Basic "+btoa(env.TWILIO_ACCOUNT_SID+":"+env.TWILIO_AUTH_TOKEN)},body:new URLSearchParams(data)
  });
  if (!response.ok) {
    if (action === "VerificationCheck" && response.status === 404) fail("Code SMS expiré. Demandez un nouveau code.");
    if (response.status === 429) fail("Trop de tentatives. Réessayez plus tard.",429);
    fail("Le service SMS est momentanément indisponible.",503);
  }
  return response.json();
}
async function authenticate(path,request,env,body) {
  const phone = phoneNumber(body.phone);
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (path === "/api/auth/code") {
    await limit(env,"sms:ip:"+ip,3600,15);
    await limit(env,"sms:phone:"+phone,900,3);
    await verify(env,"Verifications",{To:phone,Channel:"sms",Locale:"fr"});
    return json({ok:true});
  }
  const password = asText(body.password,128,10);
  if (password !== body.password) fail("Le mot de passe ne doit pas commencer ou finir par une espace.");
  await limit(env,"auth:ip:"+ip,900,30);
  await limit(env,"auth:phone:"+phone,900,8);
  const account = await db(env,"SELECT * FROM accounts WHERE phone=? AND phone_verified=1",phone).first();
  if (path === "/api/auth/login") {
    const computed = await passwordHash(password,account?.salt ?? "unlisted-account-salt");
    if (!account || !equals(computed,account.password)) fail("Numéro ou mot de passe incorrect.",401);
    return createSession(env,account);
  }
  const register = path === "/api/auth/register";
  const name = register ? asText(body.name,100,2) : account?.name;
  if (register && isAdmin(env,phone,true) && !/\badmina\b/iu.test(name)) {
    fail("Ajoutez le mot admina à votre nom pour créer le compte de gestion.");
  }
  const code = asText(body.code,8,4);
  if (!/^\d{4,8}$/.test(code)) fail("Saisissez le code SMS.");
  const check = await verify(env,"VerificationCheck",{To:phone,Code:code});
  if (check.status !== "approved") fail("Code SMS invalide.");
  if (register === Boolean(account)) fail(register ? "Un compte existe déjà. Connectez-vous ou réinitialisez le mot de passe." : "Créez d’abord votre compte.");
  const salt = random(24);
  const hash = await passwordHash(password,salt);
  if (register) {
    const inserted = await db(env,"INSERT OR IGNORE INTO accounts (phone,name,salt,password) VALUES (?,?,?,?)",phone,name,salt,hash).run();
    if (!inserted.meta.changes) fail("Un compte existe déjà.",409);
  } else {
    await env.DB.batch([db(env,"UPDATE accounts SET salt=?,password=?,phone_verified=1 WHERE phone=?",salt,hash,phone),db(env,"DELETE FROM sessions WHERE phone=?",phone)]);
  }
  return createSession(env,{phone,name,phone_verified:1});
}
async function emailAuthentication(path,request,env,body) {
  const email=asText(body.email,254,3).toLowerCase();
  if (!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)) fail("Indiquez une adresse e-mail valide.");
  const password=asText(body.password,128,10);
  if (password!==body.password) fail("Vérifiez votre mot de passe.");
  await limit(env,"email:ip:"+(request.headers.get("CF-Connecting-IP") ?? "unknown"),900,30);
  await limit(env,"email:account:"+email,900,8);
  if (path.endsWith("/login")) {
    const account=await db(env,"SELECT * FROM accounts WHERE email=?",email).first();
    const hash=await passwordHash(password,account?.salt ?? "unlisted-account-salt");
    if (!account || !equals(hash,account.password)) fail("Adresse e-mail ou mot de passe incorrect.",401);
    return createSession(env,account);
  }
  const phone=phoneNumber(body.phone);
  const name=asText(body.name,100,2);
  const adminPhone=isAdmin(env,phone,true);
  let adminRole=0;
  if (adminPhone) {
    const setupCode=env.ADMIN_SETUP_CODE ?? "";
    const supplied=typeof body.adminCode==="string" ? body.adminCode : "";
    await limit(env,"admin-setup:"+phone,3600,8);
    if (setupCode.length<24 || supplied.length>256 || !equals(await digest(supplied),await digest(setupCode))) {
      fail("Utilisez le code de configuration du salon ou la connexion par téléphone.",403);
    }
    if (!/\badmina\b/iu.test(name)) fail("Ajoutez le mot admina à votre nom pour créer le compte de gestion.");
    adminRole=2;
  }
  const salt=random(24);
  const hash=await passwordHash(password,salt);
  const inserted=await db(env,"INSERT OR IGNORE INTO accounts (phone,name,salt,password,email,phone_verified) VALUES (?,?,?,?,?,?)",phone,name,salt,hash,email,adminRole).run();
  if (!inserted.meta.changes) fail("Ce numéro ou cette adresse e-mail est déjà associé à un compte.",409);
  return createSession(env,{phone,name,phone_verified:adminRole});
}
async function notifySalon(env,booking) {
  const {WHATSAPP_TOKEN:token,WHATSAPP_PHONE_ID:sender,WHATSAPP_TEMPLATE:template,WHATSAPP_GRAPH_VERSION:version}=env;
  if (!token || !sender || !template || !version || !/^v\d+\.\d+$/.test(version)) return;
  const recipients=(env.WHATSAPP_RECIPIENTS || "+212665258789,+212665224020").split(",").map(value=>value.trim().replace(/^\+/,""));
  const plain=value=>value.replace(/\s+/g," ").trim();
  const details=[booking.name,booking.phone,booking.service,"À convenir","À convenir",booking.options.join(", ") || "Aucune"];
  const parameters=details.map(value=>({type:"text",text:plain(value)}));
  await Promise.allSettled([...new Set(recipients)].filter(phone=>/^\d{8,15}$/.test(phone)).map(async to=>{
    try {
      const response=await fetch("https://graph.facebook.com/"+version+"/"+encodeURIComponent(sender)+"/messages",{
        method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
        signal:AbortSignal.timeout(4500),
        body:JSON.stringify({messaging_product:"whatsapp",to,type:"template",template:{name:template,language:{code:env.WHATSAPP_TEMPLATE_LANGUAGE || "fr"},components:[{type:"body",parameters}]}})
      });
      if(!response.ok) console.error("WhatsApp notification failed",booking.id,response.status);
      await response.body?.cancel();
    }catch(error){console.error("WhatsApp notification failed",booking.id,error.name);}
  }));
}
const emptySettings = {catalogue:null, media:{}, campaign:{theme:"classic",title:"",percent:0,category:""}};
async function settings(env) {
  const row = await db(env,"SELECT data,revision FROM settings WHERE id=1").first();
  return row ? {config:JSON.parse(row.data),revision:row.revision} : {config:emptySettings,revision:0};
}
function cleanSettings(config) {
  if (!config || !Array.isArray(config.catalogue) || config.catalogue.length > 30) fail("Catalogue invalide.");
  const ids = new Set();
  const names = new Set();
  const catalogue = config.catalogue.map(([title,id,items])=>{
    if (!/^[a-z0-9-]{1,50}$/.test(id) || ids.has(id) || !Array.isArray(items) || items.length > 100) fail("Catégorie invalide.");
    ids.add(id);
    return [asText(title,100,1),id,items.map(([label,price,note=""])=>{
      const name = asText(label,140,1);
      if (names.has(name) || name === "Pack mariée") fail("Deux prestations portent le même nom.");
      names.add(name);
      if (!(Number.isInteger(price) && price>=0 && price<=100000) && !/^Dès [0-9]{1,6} DH$|^Sur devis$/.test(price)) fail("Tarif invalide.");
      return [name,price,asText(note,240)];
    })];
  });
  const media = {};
  const examples = JSON.parse(new TextDecoder().decode(bytes(assets["/gallery.json"])));
  const stock = new Map(Object.values(examples).flat().map(item=>[item.url,item]));
  const galleries = new Set([...ids, "bridal-experience", ...[...names].map(name=>"service:"+name)]);
  for (const key of [...galleries,...[...ids].map(id=>"card:"+id),"hero","bride","sisters","logo"]) {
    const files = config.media?.[key] ?? [];
    if (!Array.isArray(files) || files.length > 16) fail("Galerie invalide.");
    media[key] = files.map(item=>{
      const example=galleries.has(key) && stock.get(item.url);
      if (example) return {...example,label:asText(item.label,160,1)};
      if (!/^\/media\/[0-9a-f]{32}\.(jpg|png|webp|mp4|webm)$/.test(item.url)) fail("Média invalide.");
      const video = /\.(mp4|webm)$/.test(item.url);
      if (video && !galleries.has(key)) fail("Choisissez une image pour cet emplacement.");
      return {url:item.url, kind:video ? "video" : "image", label:asText(item.label,160,1)};
    });
  }
  const {theme,title,percent,category,service=""} = config.campaign ?? {};
  if (!["classic","new-year","summer"].includes(theme) || !Number.isInteger(percent) || percent<0 || percent>100 || (category!=="" && !ids.has(category))) fail("Promotion invalide.");
  if (service && !catalogue.some(([,id,items])=>(!category || category===id) && items.some(([name,price])=>name===service && price!=="Sur devis"))) fail("Choisissez une prestation avec un tarif pour la promotion.");
  const galleryOverrides=Array.isArray(config.galleryOverrides)
    ? [...new Set(config.galleryOverrides.filter(key=>galleries.has(key)))] : [];
  return {catalogue,media,galleryOverrides,campaign:{theme,title:asText(title,100),percent,category,service}};
}
function validSlot(day,time) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || !/^(1\d|20):(00|30)$/.test(time)) return false;
  const requested = new Date(day+"T12:00:00Z");
  if (!Number.isFinite(requested.getTime()) || requested.toISOString().slice(0,10)!==day || requested.getUTCDay()===1) return false;
  const now = new Date();
  const today = new Intl.DateTimeFormat("fr-CA",{timeZone:"Africa/Casablanca",dateStyle:"short"}).format(now);
  const clock = new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Casablanca",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now);
  return day>today || (day===today && time>clock);
}
async function api(request,env,path) {
  if (!env.DB) {
    if (request.method === "GET" && path === "/api/site") return json({config:emptySettings,revision:0,bookingMode:"phone"});
    if (request.method === "GET" && path === "/api/me") return json({user:null,bookingMode:"phone"});
    fail("Les réservations se font par téléphone.",503);
  }
  if (!["GET","POST"].includes(request.method)) fail("Méthode invalide.",405);
  const post = request.method === "POST";
  if (post && request.headers.get("Origin") !== new URL(request.url).origin) fail("Origine invalide.",403);
  async function readBody() {
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) fail("Format attendu JSON.",415);
    try {return await request.json();} catch {fail("Requête invalide.");}
  }
  if (!post && path==="/api/site") return json(await settings(env));
  if (post && ["/api/auth/code","/api/auth/login","/api/auth/register","/api/auth/reset"].includes(path)) return authenticate(path,request,env,await readBody());
  if (post && ["/api/auth/email/login","/api/auth/email/register"].includes(path)) return emailAuthentication(path,request,env,await readBody());
  if (!post && path==="/api/availability") {
    const day=new URL(request.url).searchParams.get("day") ?? "";
    if (!/^\d{4}-\d\d-\d\d$/.test(day)) fail("Date invalide.");
    const {results}=await db(env,"SELECT DISTINCT time FROM bookings WHERE day=? AND status IN ('pending','confirmed')",day).all();
    return json({busy:results.map(row=>row.time)});
  }
  const user = await session(request,env);
  if (!post && path==="/api/me") return json({user:user ? {name:user.name,phone:user.phone,admin:user.admin} : null,adminSetup:(env.ADMIN_SETUP_CODE?.length ?? 0)>=24});

  if (post && path==="/api/auth/logout") {
    if (!user) fail("Connectez-vous pour continuer.",401);
    await db(env,"DELETE FROM sessions WHERE token=?",user.token).run();
    return json({ok:true},200,{"Set-Cookie":"__Host-salon=; Max-Age=0; "+cookies});
  }
  if (path==="/api/bookings") {
    if (!post) fail("Accès réservé à la gestion du salon.",user ? 403 : 401);
    const body=await readBody();
    const name=user?.name ?? asText(body.name,100,2);
    const phone=user?.phone ?? phoneNumber(body.phone);
    const requested=Array.isArray(body.services) ? body.services : [body.service];
    if (requested.length<1 || requested.length>8) fail("Choisissez entre une et huit prestations.");
    const services=[...new Set(requested.map(value=>asText(value,140,1)))];
    const {config}=await settings(env);
    const catalogue=config.catalogue ?? JSON.parse(new TextDecoder().decode(bytes(assets["/catalogue.json"])));
    const allowed=new Set(["Pack mariée",...catalogue.flatMap(([, ,items])=>items.map(([name])=>name))]);
    if (services.some(value=>!allowed.has(value))) fail("Une des prestations est indisponible.");
    const service=services.join(" · ");
    const options=services.includes("Pack mariée") && Array.isArray(body.options) ? bridalOptions.filter(option=>body.options.includes(option)) : [];
    await limit(env,"booking:ip:"+(request.headers.get("CF-Connecting-IP") ?? "unknown"),3600,12);
    await limit(env,"booking:phone:"+phone,3600,5);
    const id=crypto.randomUUID();
    await db(env,"INSERT INTO bookings (id,phone,name,account_phone,day,time,service,options,created) VALUES (?,?,?,?,?,?,?,?,?)",id,phone,name,user?.phone ?? null,"","",service,JSON.stringify(options),Date.now()).run();
    await notifySalon(env,{id,phone,name,service,options});
    return json({id},201);
  }
  if (!user) fail("Connectez-vous pour continuer.",401);
  if (!user.admin) fail("Accès réservé à l’administration.",403);
  if (!post && path==="/api/admin/notifications") {
    const row=await db(env,"SELECT COUNT(*) AS pending FROM bookings WHERE status='pending'").first();
    return json({pending:Number(row.pending)});
  }
  if (post && path==="/api/admin/settings") {
    const body = await readBody();
    if (!Number.isInteger(body.revision) || body.revision<0) fail("Version invalide.");
    const config = cleanSettings(body.config);
    const previous = env.BUCKET?.delete ? (await settings(env)).config.media : {};
    const data = JSON.stringify(config);
    const result = body.revision===0
      ? await db(env,"INSERT OR IGNORE INTO settings VALUES (1,?,1)",data).run()
      : await db(env,"UPDATE settings SET data=?,revision=revision+1 WHERE id=1 AND revision=?",data,body.revision).run();
    if (!result.meta.changes) fail("Le site a été modifié ailleurs. Actualisez avant de réessayer.",409);
    if (env.BUCKET?.delete) {
      const retained=new Set(Object.values(config.media).flat().map(item=>item.url));
      const removed=[...new Set(Object.values(previous).flat().map(item=>item.url))];
      await Promise.allSettled(removed.filter(url=>url.startsWith("/media/") && !retained.has(url)).map(url=>env.BUCKET.delete(url.slice(7))));
    }
    return json({revision:body.revision+1,config});
  }
  if (post && path==="/api/admin/upload") {
    if (!env.BUCKET) fail("Le stockage des médias est indisponible.",503);
    const size = Number(request.headers.get("Content-Length"));
    if (!Number.isFinite(size) || size<=0 || size>25*1024*1024) fail("Taille maximale de 25 Mo.",413);
    const file = (await request.formData()).get("file");
    const extension = file instanceof File && mediaTypes[file.type];
    if (!extension || !file.size || file.size>24*1024*1024) fail("Choisissez une photo JPG, PNG ou WebP, ou une vidéo MP4/WebM de 24 Mo maximum.");
    const key = random(16)+extension;
    try {await env.BUCKET.put(key,file.stream(),{httpMetadata:{contentType:file.type}});}
    catch(error){
      if(error.code==="SALON_MEDIA_QUOTA") fail("Le stockage des médias a atteint sa limite de 100 Mo.",413);
      throw error;
    }
    return json({url:"/media/"+key, kind:file.type.startsWith("video/")?"video":"image"},201);
  }
  if (path==="/api/admin/bookings") {
    if (!post) return json((await db(env,"SELECT * FROM bookings ORDER BY created DESC LIMIT 150").all()).results);
    const {id,status} = await readBody();
    if (!["confirmed","declined"].includes(status)) fail("Statut invalide.");
    const row = await db(env,"SELECT day,time,status FROM bookings WHERE id=?",asText(id,36,36)).first();
    if (!row || row.status!=="pending") fail("Cette demande a déjà été traitée.",409);
    if (status==="confirmed" && row.day && !validSlot(row.day,row.time)) fail("Ce créneau est passé.",409);
    const updated = await db(env,"UPDATE OR IGNORE bookings SET status=? WHERE id=? AND status='pending'",status,id).run();
    if (!updated.meta.changes) fail("Ce créneau est déjà confirmé ou la demande a été traitée.",409);
    return json({ok:true});
  }
  fail("Page introuvable.",404);
}
function bytes(base64) {return Uint8Array.from(atob(base64),char=>char.charCodeAt(0));}
async function serveMedia(request,env,key) {
  if (!env.BUCKET || !/^[a-f0-9]{32}\.(jpg|png|webp|mp4|webm)$/.test(key)) return new Response(null,{status:404});
  const acceptsRange = request.headers.has("Range");
  const object = await env.BUCKET.get(key,acceptsRange ? {range:request.headers} : undefined);
  if (!object) return new Response(null,{status:404});
  const headers = new Headers({"Cache-Control":"public, max-age=86400","Accept-Ranges":"bytes","X-Content-Type-Options":"nosniff"});
  object.writeHttpMetadata(headers);
  const range = object.range;
  if (acceptsRange && range && "offset" in range && "length" in range) {
    headers.set("Content-Range","bytes "+range.offset+"-"+(range.offset+range.length-1)+"/"+object.size);
    headers.set("Content-Length",String(range.length));
    return new Response(object.body,{status:206,headers});
  }
  headers.set("Content-Length",String(object.size));
  return new Response(object.body,{headers});
}
export default {
  async fetch(request,env) {
    const path = new URL(request.url).pathname;
    try {
      if (path.startsWith("/api/")) return await api(request,env,path);
      if (path.startsWith("/media/")) return await serveMedia(request,env,path.slice(7));
      const file = {"/":"/index.html","/admin":"/admin.html","/compte":"/account.html","/realisations":"/realisations.html"}[path] ?? path;
      const content = Object.hasOwn(assets,file) ? assets[file] : null;
      if (!content) return new Response("Page introuvable",{status:404});
      return new Response(bytes(content),{headers:{"Content-Type":contentTypes[file.split(".").pop()] ?? "application/json","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin"}});
    } catch(error) {
      if (error instanceof RequestError) return json({error:error.message},error.status);
      console.error("Salon request failed",path,error.name);
      return json({error:"Une erreur est survenue. Réessayez dans un instant."},500);
    }
  }
};
