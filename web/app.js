import {catalogue,api,element,deviceProfile,isLocalMobile,showAccountName,watchPending} from "./shared.js";

const {config,bookingMode} = await api("site").catch(()=>({config:{media:{},campaign:{}}}));
const groups = config.catalogue ?? catalogue;
const campaign = config.campaign;
document.body.dataset.theme = campaign.theme ?? "classic";
if (campaign.title || campaign.percent) {
  const bar = document.querySelector("#campaign");
  const category = groups.find(([,id])=>id===campaign.category)?.[0];
  bar.textContent = [campaign.title,campaign.percent ? "−"+campaign.percent+" % · "+(campaign.service || category || "Sur les tarifs chiffrés") : ""].filter(Boolean).join(" · ");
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
const options = document.querySelector("#options");
const result = document.querySelector("#result");

const quotes = new Map();
function quotePrice(value,id,name) {
  const starting=typeof value==="string" && /^Dès (\d+) DH$/.exec(value);
  const base=typeof value==="number" ? value : starting ? Number(starting[1]) : null;
  if(base===null) return {amount:null,label:value};
  const percent=(!campaign.category || campaign.category===id) && (!campaign.service || campaign.service===name) ? (campaign.percent ?? 0) : 0;
  const amount=Math.round(base*(100-percent)/100);
  const prefix=starting ? "Dès " : "";
  return {amount,starting:Boolean(starting),label:prefix+amount+" DH",old:amount!==base ? prefix+base+" DH" : null};
}
for (const [title,id,items] of groups) {
  const card = element("article",undefined,{class:"card"});
  const copy = element("div",undefined,{class:"card-copy"});
  const details = element("details");
  const list = element("ul");
  const group = element("optgroup",undefined,{label:title});
  let discounted=false;
  for (const [name,value,note] of items) {
    const quote=quotePrice(value,id,name);
    discounted ||= Boolean(quote.old);
    quotes.set(name,quote);
    const {label:price,old}=quote;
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
    const visual=element("div",undefined,{class:"service-visual"});
    visual.append(element("img",undefined,{class:"service-photo",src:cover?.url ?? "/assets/"+id+".jpg",alt:"",loading:"lazy",width:"512",height:"512"}));
    if(discounted){
      const badge=element("div",undefined,{class:"discount-badge"});
      badge.append(element("strong","−"+campaign.percent+" %"));
      if(campaign.service) badge.append(element("span",campaign.service));
      visual.append(badge);
    }
    card.append(visual);
  }
  card.append(copy);
  document.querySelector("#catalogue").append(card);
  service.append(group);
}
service.prepend(new Option("Choisir une prestation",""));
service.add(new Option("Pack mariée · Sur devis","Pack mariée"));
quotes.set("Pack mariée",{amount:null,label:"Sur devis"});
service.value = "";
const phoneMode=bookingMode==="phone";
const me=phoneMode ? Promise.resolve({user:null}) : api("me").catch(()=>({user:null}));
me.then(({user})=>{
  const profile=phoneMode ? deviceProfile() : user;
  showAccountName(profile);
  if(user?.admin) {
    const link=document.querySelector(".account-link");
    const dot=element("span",undefined,{class:"nav-notice",role:"status",hidden:"","aria-live":"polite"});
    link.after(dot);
    watchPending(dot,true);
  }
  const url=new URL(location.href);
  const message=url.searchParams.get("compte");
  if(!message) return;
  url.searchParams.delete("compte");
  history.replaceState(history.state,"",url);
  if(!profile) return;
  const text=message==="cree" && user ? "Compte créé" : message==="appareil" && phoneMode ? "Coordonnées enregistrées sur cet appareil" : "";
  if(!text) return;
  const toast=document.querySelector("#account-toast");
  const label=toast.querySelector("span");
  toast.hidden=false;
  label.textContent=text+" · "+profile.name;
  const close=()=>{toast.hidden=true;};
  toast.querySelector("button").onclick=close;
  setTimeout(close,6500);
});

const nameInput=document.querySelector("#booking-name");
const phoneInput=document.querySelector("#booking-phone");
const send=form.querySelector("[type=submit]");
const addService=document.querySelector("#add-service");
const selectedList=document.querySelector("#selected-services");
const selected=new Set();
let submitting=false;
let submitted=false;

const total=document.querySelector("#booking-total");
let summaryText="";
function drawTotal(){
  const items=[...selected].map(name=>quotes.get(name));
  const priced=items.filter(item=>item.amount!==null);
  const minimum=priced.some(item=>item.starting);
  const quoteCount=items.length-priced.length;
  const amount=priced.reduce((sum,item)=>sum+item.amount,0);
  summaryText=priced.length
    ? (minimum ? "À partir de " : "")+amount+" DH"+(quoteCount ? " + sur devis" : "")
    : "Sur devis";
  total.hidden=!items.length;
  total.querySelector("output").textContent=summaryText;
}
function drawSelection() {
  selectedList.replaceChildren(...[...selected].map(name=>{
    const row=element("div",undefined,{class:"selected-service"});
    const remove=element("button","×",{type:"button","aria-label":"Retirer "+name});
    remove.onclick=()=>{selected.delete(name);drawSelection();service.focus();};
    const label=element("span",name);
    label.append(element("small",quotes.get(name).label));
    row.append(label,remove);
    return row;
  }));
  for(const item of service.options) item.disabled=selected.has(item.value);
  options.hidden=!selected.has("Pack mariée");
  if(options.hidden) for(const input of options.querySelectorAll("input")) input.checked=false;
  addService.disabled=!service.value || selected.size>=8;
  drawTotal();
}
function addSelected() {
  if(!service.value || selected.size>=8) return;
  selected.add(service.value);
  service.value="";
  drawSelection();
  result.hidden=true;
}
addService.onclick=addSelected;
service.onchange=()=>{addService.disabled=!service.value || selected.size>=8;};
async function book(name) {
  const {user}=await me;
  if(dialog.open || submitting) return;
  form.reset();
  selected.clear();
  if(name && [...service.options].some(option=>option.value===name)) selected.add(name);
  drawSelection();
  result.hidden=true;
  submitted=false;
  send.disabled=false;
  send.textContent=phoneMode?"Préparer le message WhatsApp":"Envoyer ma demande";
  document.querySelector("#booking-details").hidden=Boolean(user);
  nameInput.required=phoneInput.required=!user;
  const profile=phoneMode ? deviceProfile() : null;
  if(profile){nameInput.value=profile.name;phoneInput.value=profile.phone;}
  dialog.showModal();
}
document.addEventListener("click",event=>{
  const trigger=event.target.closest("[data-book]");
  if(trigger) book(trigger.dataset.book);
});
const requested = new URLSearchParams(location.search);
if (requested.has("prestation")) book(requested.get("prestation"));
dialog.querySelector(".close").onclick=()=>dialog.close();
form.onchange=()=>{if(!submitting && !submitted) result.hidden=true;};
function whatsappLinks(details) {
  const message=["Bonjour, je souhaite prendre rendez-vous.",...details.services,"Total estimé : "+summaryText,details.name,details.phone,...details.options,"Merci de me contacter pour convenir du jour et de l’heure."].join("\n");
  result.textContent="Envoyez le message à l’une des deux sœurs sur WhatsApp. Le salon vous contactera pour confirmer le jour et l’heure.";
  const links=element("div",undefined,{class:"actions"});
  for(const [number,label] of [["212665258789","06 65 25 87 89"],["212665224020","06 65 22 40 20"]]){
    links.append(element("a",label,{class:"button secondary",href:"https://wa.me/"+number+"?text="+encodeURIComponent(message),target:"_blank",rel:"noopener"}));
  }
  result.append(links);
}
form.onsubmit=async event=>{
  event.preventDefault();
  if(submitting || submitted || !form.reportValidity()) return;
  if(service.value && !selected.has(service.value) && selected.size<8) {
    const isBridal=service.value==="Pack mariée";
    addSelected();
    if(isBridal){options.querySelector("input").focus();return;}
  }
  result.hidden=false;
  if(!selected.size){result.textContent="Choisissez au moins une prestation.";service.focus();return;}
  const selection=options.hidden?[]:[...options.querySelectorAll("input:checked")].map(input=>input.value);
  const details={services:[...selected],options:selection,name:nameInput.value.trim(),phone:phoneInput.value.trim()};
  if(!document.querySelector("#booking-details").hidden && (details.name.length<2 || !isLocalMobile(details.phone))){
    result.textContent="Indiquez votre nom complet et un numéro mobile marocain valide.";
    return;
  }
  if(phoneMode){whatsappLinks(details);return;}
  submitting=true;
  send.disabled=true;
  result.textContent="Envoi de la demande…";
  try {
    await api("bookings",details);
    submitted=true;
    result.textContent="Votre demande est enregistrée. Le salon vous contactera pour confirmer le jour et l’heure.";
  } catch(error) {
    send.disabled=false;
    result.textContent=error.message;
  } finally {submitting=false;}
};
