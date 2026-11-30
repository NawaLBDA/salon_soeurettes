import {catalogue,api,element,slot} from "./shared.js";

const {config,bookingMode} = await api("site").catch(()=>({config:{media:{},campaign:{}}}));
const groups = config.catalogue ?? catalogue;
if(bookingMode==="phone") document.querySelector(".account-link").hidden=true;
const campaign = config.campaign;
document.body.dataset.theme = campaign.theme ?? "classic";
if (campaign.title || campaign.percent) {
  const bar = document.querySelector("#campaign");
  const category = groups.find(([,id])=>id===campaign.category)?.[0];
  bar.textContent = [campaign.title,campaign.percent ? "−"+campaign.percent+" % · "+(category ?? "Sur les tarifs chiffrés") : ""].filter(Boolean).join(" · ");
  bar.hidden = false;
}
for (const [key,selector] of [["hero",".hero-storefront img"],["bride",".bridal-image"],["sisters",".about img"],["logo","[data-logo]"]]) {
  const image = config.media[key]?.[0];
  if (!image) continue;
  for (const target of document.querySelectorAll(selector)) {
    if (target instanceof HTMLImageElement) target.src = image.url;
    else target.style.setProperty("--custom-photo",'url("'+image.url+'")');
  }
}
if (config.media.hero?.[0]) document.querySelector(".hero-storefront figcaption").hidden = true;
const dialog = document.querySelector("#booking");
const form = document.querySelector("#appointment");
const service = document.querySelector("#service");
const date = document.querySelector("#date");
const time = document.querySelector("#time");
const options = document.querySelector("#options");
const result = document.querySelector("#result");
const todayInSale = () => new Intl.DateTimeFormat("fr-CA",{timeZone:"Africa/Casablanca",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

function priceLabel(value, id) {
  const eligible = campaign.percent && (!campaign.category || campaign.category===id);
  if (typeof value!=="number") {
    const starting = /^Dès (\d+) DH$/.exec(value);
    return eligible && starting ? ["Dès "+Math.round(Number(starting[1])*(100-campaign.percent)/100)+" DH",value] : [value];
  }
  return eligible ? [Math.round(value*(100-campaign.percent)/100)+" DH",value+" DH"] : [value+" DH"];
}
for (const [title,id,items] of groups) {
  const card = element("article",undefined,{class:"card"});
  const copy = element("div",undefined,{class:"card-copy"});
  const details = element("details");
  const list = element("ul");
  const group = element("optgroup",undefined,{label:title});
  for (const [name,value,note] of items) {
    const [price,old] = priceLabel(value,id);
    const button = element("button",undefined,{type:"button","data-book":name});
    const label = element("span",name);
    if (note) label.append(element("small",note));
    const cost = element("strong",price);
    if (old) cost.prepend(element("del",old));
    button.append(label,cost);
    const row = element("li");
    row.append(button);
    list.append(row);
    group.append(new Option(name+" · "+price,name));
  }
  details.append(element("summary","Afficher les tarifs"),list);
  details.addEventListener("toggle", () => {
    if (!details.open) return;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    details.scrollIntoView({behavior,block:"start"});
  });
  copy.append(element("h3",title,id==="hair" ? {class:"hair-title"} : {}),details);
  const cover = config.media["card:"+id]?.[0];
  const knownCover = ["hair","nails","wax","facial","makeup","eyes"].includes(id);
  if (cover || knownCover) {
    card.append(element("img",undefined,{class:"service-photo",src:cover?.url ?? "/assets/"+id+".jpg",alt:"",loading:"lazy",width:"512",height:"512"}));
  }
  card.append(copy);
  document.querySelector("#catalogue").append(card);
  service.append(group);
}
service.prepend(new Option("Choisir une prestation",""));
service.add(new Option("Pack mariée · Sur devis","Pack mariée"));
service.value = "";
time.add(new Option("Choisir une heure",""));
for (let hour=10;hour<=20;hour++) {
  for(const minute of ["00","30"]) time.add(new Option(hour+" h "+minute,hour+":"+minute));
}

const phoneMode=bookingMode==="phone";
const me=phoneMode ? Promise.resolve({user:null}) : api("me").catch(()=>({user:null}));
const nameInput=document.querySelector("#booking-name");
const phoneInput=document.querySelector("#booking-phone");
const send=form.querySelector("[type=submit]");
const busyByDay=new Map();
let checking=0;
let submitting=false;
const nextOpenDay=()=>{
  let day=todayInSale();
  const midday=new Date(day+"T12:00:00Z");
  if(midday.getUTCDay()===1){midday.setUTCDate(midday.getUTCDate()+1);day=midday.toISOString().slice(0,10);}
  return day;
};
function updateForm() {
  options.hidden = service.value !== "Pack mariée";
  date.min = todayInSale();
  const monday = date.value && new Date(date.value+"T12:00:00Z").getUTCDay()===1;
  date.setCustomValidity(monday ? "Le salon est fermé le lundi. Choisissez un autre jour." : "");
  const now = new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Casablanca",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
  const busy=busyByDay.get(date.value) ?? [];
  for(const option of time.options) {
    const booked=busy.includes(option.value);
    option.disabled=Boolean(option.value && (monday || booked || (date.value===date.min && option.value<=now)));
    if(option.value) option.textContent=option.value.replace(":"," h ")+(booked?" · indisponible":"");
  }
  if(time.selectedOptions[0]?.disabled) time.value="";
}
async function refreshAvailability(){
  const day=date.value;
  const current=++checking;
  updateForm();
  if(phoneMode || !day || !date.validity.valid) {time.disabled=false;return;}
  time.disabled=true;
  try{
    const {busy}=await api("availability?day="+encodeURIComponent(day));
    busyByDay.set(day,busy);
  }catch{
    if(current===checking){result.textContent="Disponibilités momentanément indisponibles. Réessayez.";result.hidden=false;}
  }finally{
    if(current===checking){time.disabled=false;updateForm();}
  }
}
async function book(name) {
  const {user}=await me;
  if(dialog.open) return;
  form.reset();
  result.hidden=true;
  send.disabled=false;
  send.textContent=phoneMode?"Préparer le message WhatsApp":"Envoyer ma demande";
  service.value=name ?? "";
  if (service.selectedIndex<0) service.value="";
  document.querySelector("#booking-details").hidden=Boolean(user);
  nameInput.required=phoneInput.required=!user;
  date.value=nextOpenDay();
  refreshAvailability();
  dialog.showModal();
}
document.addEventListener("click",event=>{
  const trigger=event.target.closest("[data-book]");
  if(trigger) book(trigger.dataset.book);
});
const requested = new URLSearchParams(location.search);
if (requested.has("prestation")) book(requested.get("prestation"));
dialog.querySelector(".close").onclick=()=>dialog.close();
form.onchange=event=>{
  if(!submitting) send.disabled=false;
  result.hidden=true;
  if(event.target===date) refreshAvailability();
  else updateForm();
};
function whatsappLinks(details) {
  const message=["Bonjour, je souhaite prendre rendez-vous.",details.service,slot(details.day,details.time),details.name,details.phone,...details.options].join("\n");
  result.textContent="Envoyez le message à l’une des deux sœurs sur WhatsApp. Le salon vous recontactera pour confirmer le jour et l’heure.";
  const links=element("div",undefined,{class:"actions"});
  for(const [number,label] of [["212665258789","06 65 25 87 89"],["212665224020","06 65 22 40 20"]]){
    links.append(element("a",label,{class:"button secondary",href:"https://wa.me/"+number+"?text="+encodeURIComponent(message),target:"_blank",rel:"noopener"}));
  }
  result.append(links);
}
form.onsubmit=async event=>{
  event.preventDefault();
  updateForm();
  if(submitting || time.disabled || !form.reportValidity() || !time.value) return;
  const selection=options.hidden?[]:[...options.querySelectorAll("input:checked")].map(input=>input.value);
  const details={service:service.value,day:date.value,time:time.value,options:selection,name:nameInput.value.trim(),phone:phoneInput.value.trim()};
  if(!document.querySelector("#booking-details").hidden && (details.name.length<2 || !/^(?:0|\+212)[67]\d{8}$/.test(details.phone.replace(/[ .()-]/g,"")))){
    result.textContent="Indiquez votre nom complet et un numéro mobile marocain valide.";
    result.hidden=false;
    return;
  }
  if(phoneMode){whatsappLinks(details);result.hidden=false;return;}
  submitting=true;
  send.disabled=true;
  try {
    await api("bookings",details);
    result.textContent="Votre demande est enregistrée. Le salon vous contactera pour confirmer le jour et l’heure.";
  } catch(error) {
    send.disabled=false;
    await refreshAvailability();
    result.textContent=error.message;
  } finally { submitting=false; result.hidden=false; }
};
