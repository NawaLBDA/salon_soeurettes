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

function updateForm() {
  options.hidden = service.value !== "Pack mariée";
  result.hidden = true;
  date.min = todayInSale();
  const monday = date.value && new Date(date.value+"T12:00:00Z").getUTCDay()===1;
  date.setCustomValidity(monday ? "Le salon est fermé le lundi. Choisissez un autre jour." : "");
  const now = new Intl.DateTimeFormat("en-GB",{timeZone:"Africa/Casablanca",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
  for(const option of time.options) option.disabled=Boolean(option.value && date.value===date.min && option.value<=now);
  if(time.selectedOptions[0]?.disabled) time.value="";
}
const me = bookingMode==="phone" ? null : api("me").catch(()=>({user:null}));
function signIn(name) { location.href="/compte?prestation="+encodeURIComponent(name ?? ""); }
async function book(name) {
  if (bookingMode==="phone") { location.hash="contact"; return; }
  const {user}=await me;
  if (!user) { signIn(name); return; }
  form.reset();
  service.value=name ?? "";
  if (service.selectedIndex<0) service.value="";
  updateForm();
  dialog.showModal();
}
document.addEventListener("click",event=>{
  const trigger=event.target.closest("[data-book]");
  if(trigger) book(trigger.dataset.book);
});
const requested = new URLSearchParams(location.search);
if (requested.has("prestation")) book(requested.get("prestation"));
dialog.querySelector(".close").onclick=()=>dialog.close();
form.onchange=updateForm;
form.onsubmit=async event=>{
  event.preventDefault();
  updateForm();
  if(!form.reportValidity()) return;
  const button=form.querySelector("[type=submit]");
  button.disabled=true;
  try {
    const selection=options.hidden?[]:[...options.querySelectorAll("input:checked")].map(input=>input.value);
    await api("bookings",{service:service.value,day:date.value,time:time.value,options:selection});
    result.textContent="Demande envoyée pour "+slot(date.value,time.value)+". ";
    result.append(element("a","Voir mes rendez-vous",{href:"/compte"}));
  } catch(error) { result.textContent=error.message; }
  finally { button.disabled=false; result.hidden=false; }
};
