import {api,deviceProfile,saveDeviceProfile,isLocalMobile,watchPending} from "./shared.js";
const status=document.querySelector("#account-status");
const auth=document.querySelector("#authentication");
const profile=document.querySelector("#profile");
const form=document.querySelector("#credentials");
const submit=form.querySelector("[type=submit]");
const code=document.querySelector("#send-code");
const params=new URLSearchParams(location.search);
const admin=params.has("gestion");
const legacy=params.has("telephone");
let adminCodeEnabled=false;
const feedback=document.querySelector("#auth-feedback");
const togglePassword=document.querySelector("#toggle-password");
const password=form.elements.password;
function sayAuth(message,kind="info",focus=false){
  feedback.hidden=!message;
  feedback.dataset.kind=kind;
  feedback.textContent=message;
  if(focus && message) feedback.focus();
}
togglePassword.onclick=()=>{
  const visible=password.type==="password";
  password.type=visible?"text":"password";
  togglePassword.setAttribute("aria-pressed",String(visible));
  togglePassword.textContent=visible?"Masquer le mot de passe":"Afficher le mot de passe";
};

const next=admin ? "/admin" : params.has("prestation") ? "/?prestation="+encodeURIComponent(params.get("prestation")) : "";
const labels={login:"Se connecter",register:"Créer mon compte",reset:"Définir un nouveau mot de passe"};
let mode="login";
function setMode(value) {
  mode=value;
  status.textContent=legacy ? "" : "La réservation est aussi possible sans compte.";
  const register=mode==="register";
  document.querySelector("#auth-heading").textContent=register?"Créer un compte":"Connexion";
  submit.disabled=register && admin && !legacy && !adminCodeEnabled;
  sayAuth(submit.disabled ? "La création du compte de gestion est indisponible. Vérifiez ADMIN_SETUP_CODE dans Render, puis redéployez. Si votre compte existe déjà, choisissez Connexion." : "");
  const needsPhone=legacy || register;
  document.querySelector("#full-name").hidden=!register;
  document.querySelector("#email-label").hidden=legacy;
  document.querySelector("#phone-label").hidden=!needsPhone;
  document.querySelector("#verification").hidden=!legacy || mode==="login";
  form.elements.name.required=register;
  form.elements.email.required=!legacy;
  form.elements.phone.required=needsPhone;
  form.elements.code.required=legacy && mode!=="login";
  document.querySelector("#admin-code-label").hidden=!adminCodeEnabled || !register;
  form.elements.adminCode.required=adminCodeEnabled && register;
  form.elements.adminCode.disabled=!adminCodeEnabled || !register;
  auth.querySelector('[data-mode="reset"]').hidden=!legacy;
  form.elements.code.value="";
  form.elements.password.autocomplete=mode==="login"?"current-password":"new-password";
  submit.textContent=labels[mode];
  for(const button of auth.querySelectorAll("[data-mode]")) {
    button.classList.toggle("secondary",button.dataset.mode!==mode);
    button.setAttribute("aria-pressed",String(button.dataset.mode===mode));
  }
}
for(const button of auth.querySelectorAll("[data-mode]")) button.onclick=()=>setMode(button.dataset.mode);
code.onclick=async()=>{
  if(!form.elements.phone.reportValidity()) return;
  code.disabled=true;
  try { await api("auth/code",{phone:form.elements.phone.value}); sayAuth("Code envoyé. Saisissez le code reçu par SMS.","success"); }
  catch(error){sayAuth(error.message,"error",true);}
  finally {code.disabled=false;}
};
async function show(user) {
  if (!user) {profile.hidden=true;auth.hidden=false;setMode("login");return;}
  if(next && (!admin || user.admin)) {location.replace(next);return;}
  auth.hidden=true;
  profile.hidden=false;
  status.textContent=admin && !user.admin ? "Ce compte ne dispose pas des droits d’administration." : "Bonjour, "+user.name+".";
  document.querySelector("#admin-section").hidden=!user.admin;
  if(user.admin) watchPending(document.querySelector("[data-pending]"));
}
form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled) return;
  const action=mode;
  submit.disabled=true;
  submit.setAttribute("aria-busy","true");
  submit.textContent=action==="register" ? "Création…" : "Connexion…";
  sayAuth("");
  try {
    await api((legacy ? "auth/" : "auth/email/")+action,Object.fromEntries(new FormData(form)));
    const {user}=await api("me");
    if(!user) throw new Error("La session n’a pas pu être ouverte. Autorisez les cookies du site, puis choisissez Connexion.");
    if(action==="register"){
      sayAuth("Compte créé. Vous êtes connectée.","success");
      location.replace("/?compte=cree");
      return;
    }
    form.reset();
    await show(user);
  }
  catch(error){sayAuth(error.message,"error",true);}
  finally{
    submit.disabled=mode==="register" && admin && !legacy && !adminCodeEnabled;
    submit.removeAttribute("aria-busy");
    submit.textContent=labels[mode];
  }
};
document.querySelector("#logout").onclick=async()=>{
  try{await api("auth/logout",{});location.replace("/compte");}catch(error){status.textContent=error.message;}
};
function showDeviceAccount(){
  status.textContent="";
  const panel=document.querySelector("#device-account");
  const deviceForm=document.querySelector("#device-form");
  const forget=document.querySelector("#forget-device");
  const saved=deviceProfile();
  if(saved) status.textContent="Bonjour, "+saved.name+".";
  if(saved) for(const key of ["name","email","phone"]) deviceForm.elements[key].value=saved[key] ?? "";
  forget.hidden=!saved;
  panel.hidden=false;
  deviceForm.onsubmit=event=>{
    event.preventDefault();
    const data=Object.fromEntries(new FormData(deviceForm));
    const profile=Object.fromEntries(Object.entries(data).map(([key,value])=>[key,value.trim()]));
    if(profile.name.length<2 || !isLocalMobile(profile.phone)){status.textContent="Indiquez votre nom complet et un numéro mobile marocain valide.";return;}
    try {
      saveDeviceProfile(profile);
      location.replace("/?compte=appareil");
    } catch {status.textContent="Le stockage sur cet appareil est indisponible.";}
  };
  forget.onclick=()=>{
    try {saveDeviceProfile(null);deviceForm.reset();forget.hidden=true;status.textContent="Coordonnées effacées.";}
    catch {status.textContent="Le stockage sur cet appareil est indisponible.";}
  };
}
try {
  const {user,bookingMode,adminSetup}=await api("me");
  adminCodeEnabled=admin && adminSetup && !params.has("telephone");
  document.querySelector("#phone-signin").hidden=!admin || legacy;
  if(bookingMode==="phone" && admin) {
    status.textContent="";
    document.querySelector("#admin-unavailable").hidden=false;
  } else if(bookingMode==="phone") showDeviceAccount();
  else await show(user);
} catch(error){status.textContent=error.message;}
