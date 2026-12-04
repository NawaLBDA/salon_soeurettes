import {api,catalogue,element,deviceProfile,showAccountName} from "./shared.js";

const filters = document.querySelector("#filters");
const category = document.querySelector("#category");
const specific = document.querySelector("#specific");
const format = document.querySelector("#format");
const status = document.querySelector("#portfolio-status");
const grid = document.querySelector("#portfolio-grid");
const more = document.querySelector("#show-more");
const preview = document.querySelector("#preview");
const media = document.querySelector("#preview-media");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const pageSize = 12;
let found = [];
let shown = 0;
let selected = 0;

function makeMedia(item,large) {
  if(item.kind==="image") return element("img",undefined,{src:item.url,alt:"",loading:large?"eager":"lazy",decoding:"async"});
  if(!large && item.poster) return element("img",undefined,{src:item.poster,alt:"",loading:"lazy",decoding:"async"});
  const attributes = {src:item.url+(large?"":"#t=0.1"),playsinline:"",preload:"metadata"};
  if(item.poster) attributes.poster=item.poster;
  if(large) attributes.controls = "";
  else { attributes.muted = ""; attributes.tabindex = "-1"; }
  return element("video",undefined,attributes);
}
function drawPreview() {
  const item = found[selected];
  if (!item) return;
  document.querySelector("#preview-title").textContent = item.label;
  document.querySelector("#preview-count").textContent = (selected+1)+" / "+found.length+" · "+item.serviceLabel;
  media.replaceChildren(makeMedia(item,true));
  previous.hidden = next.hidden = found.length<2;
}
function move(direction) {
  if(found.length<2) return;
  selected = (selected+direction+found.length)%found.length;
  drawPreview();
}
previous.onclick = () => move(-1);
next.onclick = () => move(1);
preview.querySelector(".close").onclick = () => preview.close();
preview.addEventListener("close",()=>media.replaceChildren());
preview.addEventListener("keydown",event=>{
  if(event.target instanceof HTMLVideoElement) return;
  if(event.key==="ArrowLeft") {event.preventDefault();move(-1);}
  if(event.key==="ArrowRight") {event.preventDefault();move(1);}
});

function appendResults() {
  const end = Math.min(shown+pageSize,found.length);
  for(let index=shown;index<end;index++){
    const item = found[index];
    const tile = element("button",undefined,{type:"button",class:"portfolio-tile","aria-label":"Voir "+item.label});
    const photo = element("span",undefined,{class:"portfolio-media","aria-hidden":"true"});
    photo.append(makeMedia(item,false));
    if(item.kind==="video") photo.append(element("span","Vidéo",{class:"video-caption"}));
    const description = element("span",undefined,{class:"portfolio-caption"});
    description.append(element("strong",item.label),element("span",item.serviceLabel));
    tile.append(photo,description);
    tile.onclick = ()=>{selected=index;drawPreview();preview.showModal();};
    grid.append(tile);
  }
  shown = end;
  more.hidden = shown>=found.length;
}
more.onclick = () => {
  const firstNew = shown;
  appendResults();
  grid.children[firstNew]?.focus();
};

try{
  const [{config,bookingMode}, examples] = await Promise.all([
    api("site"),
    fetch("/gallery.json").then(response=>response.ok ? response.json() : {}).catch(()=>({}))
  ]);
  if(bookingMode==="phone") showAccountName(deviceProfile());
  else api("me").then(({user})=>{
    showAccountName(user);
    if(user?.admin) document.querySelector(".portfolio-intro").append(element("a","Gérer les réalisations",{href:"/admin#medias",class:"button secondary"}));
  }).catch(()=>{});
  const logo = config.media.logo?.[0];
  if (logo) document.querySelector(".brand img").src = logo.url;
  const groups = (config.catalogue ?? catalogue).concat([["Pack mariée","bridal-experience",[]]]);
  const entries = [];
  const add = (key,categoryId,serviceLabel)=> {
    const defaults=config.galleryOverrides?.includes(key) ? [] : examples[key] ?? [];
    for(const item of [...defaults, ...(config.media[key] ?? [])]) entries.push({...item,key,categoryId,serviceLabel});
  };
  for(const [title,id,services] of groups){
    add(id,id,title);
    for(const [name] of services) add("service:"+name,id,name);
  }
  if(!entries.length) {
    status.textContent = "Les premières photos et vidéos seront bientôt disponibles.";
    status.classList.add("portfolio-empty");
  } else {
    const activeGroups = groups.filter(([,id])=>entries.some(item=>item.categoryId===id));
    category.replaceChildren(new Option("Toutes les catégories",""),...activeGroups.map(([title,id])=>new Option(title,id)));
    function refreshServices() {
      const relevant = entries.filter(item=>!category.value || item.categoryId===category.value);
      const options = new Map(relevant.filter(item=>item.key.startsWith("service:")).map(item=>[item.key,item.serviceLabel]));
      specific.replaceChildren(new Option("Toutes les prestations",""),...[...options].map(([key,label])=>new Option(label,key)));
      specific.disabled = !options.size;
    }
    function filter() {
      found = entries.filter(item=>
        (!category.value || item.categoryId===category.value) &&
        (!specific.value || item.key===specific.value) &&
        (!format.value || item.kind===format.value)
      );
      status.textContent = found.length ? found.length+(found.length===1?" réalisation":" réalisations") : "Aucune réalisation pour ces filtres.";
      status.classList.toggle("portfolio-empty",!found.length);
      shown = 0;
      grid.replaceChildren();
      appendResults();
    }
    category.onchange = ()=>{refreshServices();filter();};
    specific.onchange = format.onchange = filter;
    refreshServices();
    filters.hidden = false;
    filter();
  }
}catch{
  status.textContent = "Les réalisations sont momentanément indisponibles.";
  status.classList.add("portfolio-empty");
}
