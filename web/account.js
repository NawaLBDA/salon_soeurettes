import {api,element,slot,statusNames} from "./shared.js";
const status=document.querySelector("#account-status");
const auth=document.querySelector("#authentication");
const profile=document.querySelector("#profile");
const form=document.querySelector("#credentials");
const submit=form.querySelector("[type=submit]");
const code=document.querySelector("#send-code");
const params=new URLSearchParams(location.search);
const admin=params.has("gestion");
const legacy=admin || params.has("telephone");
const next=admin ? "/admin" : params.has("prestation") ? "/?prestation="+encodeURIComponent(params.get("prestation")) : "";
const labels={login:"Se connecter",register:"Créer mon compte",reset:"Définir un nouveau mot de passe"};
let mode="login";
function setMode(value) {
  mode=value;
  status.textContent=legacy ? "" : "La réservation est aussi possible sans compte.";
  const register=mode==="register";
  const needsPhone=legacy || register;
  document.querySelector("#full-name").hidden=!register;
  document.querySelector("#email-label").hidden=legacy;
  document.querySelector("#phone-label").hidden=!needsPhone;
  document.querySelector("#verification").hidden=!legacy || mode==="login";
  form.elements.name.required=register;
  form.elements.email.required=!legacy;
  form.elements.phone.required=needsPhone;
  form.elements.code.required=legacy && mode!=="login";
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
  try { await api("auth/code",{phone:form.elements.phone.value}); status.textContent="Code envoyé. Saisissez le code reçu par SMS."; }
  catch(error){status.textContent=error.message;}
  finally {code.disabled=false;}
};
async function show(user) {
  if (!user) {profile.hidden=true;auth.hidden=false;setMode("login");return;}
  if(next && (!admin || user.admin)) {location.replace(next);return;}
  auth.hidden=true;
  profile.hidden=false;
  status.textContent=admin && !user.admin ? "Ce compte ne dispose pas des droits d’administration." : "Bonjour, "+user.name+".";
  document.querySelector("#manage").hidden=!user.admin;
  const container=document.querySelector("#requests");
  const rows=await api("bookings");
  container.replaceChildren(...rows.map(row=>{
    const card=element("article",undefined,{class:"request"});
    card.append(element("h3",row.service),element("p",slot(row.day,row.time)+" · "+statusNames[row.status]));
    const options=JSON.parse(row.options);
    if(options.length) card.append(element("p",options.join(" · ")));
    return card;
  }));
  if(!rows.length) container.append(element("p","Vous n’avez aucune demande pour le moment."));
}
form.onsubmit=async event=>{
  event.preventDefault();
  submit.disabled=true;
  try {const {user}=await api((legacy ? "auth/" : "auth/email/")+mode,Object.fromEntries(new FormData(form))); form.reset(); await show(user);}
  catch(error){status.textContent=error.message;}
  finally{submit.disabled=false;}
};
document.querySelector("#logout").onclick=async()=>{
  try{await api("auth/logout",{});location.replace("/compte");}catch(error){status.textContent=error.message;}
};
try {
  const {user,bookingMode}=await api("me");
  if(bookingMode==="phone") location.replace("/#contact");
  else await show(user);
} catch(error){status.textContent=error.message;}
