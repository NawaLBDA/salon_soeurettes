import {catalogue,api,element,slot,statusNames,watchPending} from "./shared.js";
const feedback=document.querySelector("#admin-status");
const management=document.querySelector("#management");
const form=document.querySelector("#settings");
const mediaKey=document.querySelector("#media-key");
let draft;
let examples={};
let replacing=null;
let revision;
const say=message=>{feedback.textContent=message;};
function button(label,action) {
  const control=element("button",label,{class:"button secondary",type:"button"});
  control.onclick=action;
  return control;
}
function field(label,value,action,attributes={}) {
  const wrapper=element("label",label);
  const input=element("input",undefined,attributes);
  input.value=value;
  input.onchange=()=>action(input.value.trim());
  wrapper.append(input);
  return wrapper;
}
const special=[["hero","Accueil"],["bride","Image du pack mariée"],["sisters","Photo des sœurs"],["logo","Logo"],["bridal-experience","Expériences · Pack mariée"]];
function setChoices() {
  const previous=mediaKey.value;
  const currentCampaign=form.elements.category.value;
  const categories=draft.catalogue.map(([title,id])=>[id,title]);
  const covers = categories.map(([id,title])=>["card:"+id,"Photo de la carte · "+title]);
  const individual=draft.catalogue.flatMap(([title,,items])=>items.filter(([name])=>name).map(([name])=>["service:"+name,title+" · "+name]));
  mediaKey.replaceChildren(...[...special,...covers,...categories,...individual].map(([id,title])=>new Option(title,id)));
  if([...mediaKey.options].some(option=>option.value===previous)) mediaKey.value=previous;
  form.elements.category.replaceChildren(new Option("Toutes les catégories",""),...categories.map(([id,title])=>new Option(title,id)));
  if(categories.some(([id])=>id===currentCampaign)) form.elements.category.value=currentCampaign;
  drawMedia();
}
function mediaItems(key) {
  const defaults=draft.galleryOverrides.includes(key) ? [] : examples[key] ?? [];
  return [...defaults,...(draft.media[key] ?? [])].map(item=>({...item}));
}
function saveMediaItems(key,items) {
  if(!draft.galleryOverrides.includes(key)) draft.galleryOverrides.push(key);
  draft.media[key]=items;
}
function resetReplacement(){
  replacing=null;
  document.querySelector("#media-add").textContent="Ajouter le média";
  document.querySelector("#cancel-replace").hidden=true;
}
function drawMedia() {
  const key=mediaKey.value;
  const container=document.querySelector("#media-list");
  const files=mediaItems(key);
  container.replaceChildren(...files.map((item,index)=>{
    const row=element("article",undefined,{class:"media-row"});
    const preview=item.kind==="video" && !item.poster
      ? element("video",undefined,{src:item.url,preload:"metadata",muted:"",playsinline:""})
      : element("img",undefined,{src:item.poster ?? item.url,alt:"",loading:"lazy"});
    const controls=element("div",undefined,{class:"media-tools"});
    const caption=field("Légende",item.label,value=>{
      if(!value) return;
      const items=mediaItems(key);
      items[index].label=value;
      saveMediaItems(key,items);
    },{required:"",maxlength:"160"});
    const actions=element("div",undefined,{class:"actions"});
    actions.append(element("a","Voir le fichier",{href:item.url,target:"_blank",rel:"noopener"}),button("Remplacer",()=>{
      replacing={key,index};
      document.querySelector("#media-label").value=mediaItems(key)[index].label;
      document.querySelector("#media-add").textContent="Remplacer le média";
      document.querySelector("#cancel-replace").hidden=false;
      document.querySelector("#media-file").focus();
    }),button("Retirer",()=>{
      const items=mediaItems(key);
      items.splice(index,1);
      saveMediaItems(key,items);
      resetReplacement();
      drawMedia();
      say("Média retiré du brouillon. Enregistrez pour publier la modification.");
    }));
    controls.append(caption,actions);
    row.append(preview,controls);
    return row;
  }));
  if(!files.length) container.append(element("p","Aucun média à cet emplacement."));
}
function drawCatalogue() {
  const container=document.querySelector("#edit-catalogue");
  container.replaceChildren(...draft.catalogue.map((category,index)=>{
    const [title,id,items]=category;
    const details=element("details",undefined,{class:"edit-group",open:""});
    const heading=element("summary",title||"Nouvelle catégorie");
    details.append(heading,field("Nom de la catégorie",title,value=>{
      category[0]=value;
      heading.textContent=value||"Nouvelle catégorie";
      setChoices();
    },{required:"",maxlength:"100"}));
    for(const [position,item] of items.entries()) {
      const row=element("div",undefined,{class:"edit-row"});
      row.append(field("Prestation",item[0],value=>{
        const old="service:"+item[0];
        if(value && value!==item[0] && mediaItems(old).length && !draft.media["service:"+value]){
          saveMediaItems("service:"+value,mediaItems(old));
          delete draft.media[old];
        }
        item[0]=value;
        setChoices();
      },{required:"",maxlength:"140"}),field("Tarif en DH",item[1],value=>{
        item[1]=/^\d+$/.test(value)?Number(value):value;
      },{required:"",placeholder:"150, Dès 150 DH ou Sur devis",maxlength:"20"}),field("Détail",item[2]??"",value=>{item[2]=value;},{maxlength:"240"}),button("Supprimer",()=>{
        delete draft.media["service:"+item[0]];
        items.splice(position,1);
        drawCatalogue();
      }));
      details.append(row);
    }
    const controls=element("div",undefined,{class:"actions"});
    controls.append(button("Ajouter une prestation",()=>{items.push(["",0,""]);drawCatalogue();}),button("Supprimer la catégorie",()=>{
      if(!confirm("Supprimer cette catégorie et ses prestations ?")) return;
      delete draft.media[id];
      delete draft.media["card:"+id];
      for(const [name] of items) delete draft.media["service:"+name];
      draft.catalogue.splice(index,1);
      drawCatalogue();
    }));
    details.append(controls);
    return details;
  }));
  setChoices();
}
mediaKey.onchange=()=>{resetReplacement();drawMedia();};
document.querySelector("#cancel-replace").onclick=resetReplacement;
document.querySelector("#new-category").onclick=()=>{
  draft.catalogue.push(["Nouvelle catégorie",crypto.randomUUID(),[]]);
  drawCatalogue();
};
document.querySelector("#media-add").onclick=async event=>{
  const fileInput=document.querySelector("#media-file");
  const label=document.querySelector("#media-label");
  const key=mediaKey.value;
  const singleImage=["hero","bride","sisters","logo"].includes(key) || key.startsWith("card:");
  const file=fileInput.files[0];
  if(!file || !label.value.trim()) {say("Choisissez un fichier et saisissez sa légende.");return;}
  if(singleImage && file.type.startsWith("video/")) {say("Choisissez une photo pour cet emplacement.");return;}
  if(file.size>24*1024*1024) {say("Taille maximale de 24 Mo.");return;}
  if(mediaItems(key).length>=16 && !singleImage && !replacing) {say("Cette galerie contient déjà 16 médias.");return;}
  const replacement=replacing?.key===key ? replacing.index : null;
  const data=new FormData();
  data.append("file",file);
  event.currentTarget.disabled=true;
  const control=event.currentTarget;
  try {
    const media=await api("admin/upload",data);
    const item={...media,label:label.value.trim()};
    const items=mediaItems(key);
    if(singleImage) saveMediaItems(key,[item]);
    else {
      if(replacement===null) items.push(item);
      else items[replacement]=item;
      saveMediaItems(key,items);
    }
    resetReplacement();
    label.value="";
    fileInput.value="";
    drawMedia();
    say("Média ajouté au brouillon. Enregistrez pour l’afficher sur le site.");
  } catch(error){say(error.message);}
  finally{control.disabled=false;}
};
document.querySelector("#save").onclick=async event=>{
  document.activeElement?.blur();
  if(!form.reportValidity()) return;
  const control=event.currentTarget;
  control.disabled=true;
  const {theme,title,percent,category}=Object.fromEntries(new FormData(form));
  draft.campaign={theme,title,percent:Number(percent),category};
  try {
    ({revision}=await api("admin/settings",{config:draft,revision}));
    say("Modifications enregistrées.");
  } catch(error){say(error.message);}
  finally{control.disabled=false;}
};
form.onsubmit=event=>event.preventDefault();
async function bookings() {
  const rows=await api("admin/bookings");
  const target=document.querySelector("#admin-bookings");
  target.replaceChildren(...rows.map(row=>{
    const card=element("article",undefined,{class:"request"});
    card.append(element("h3",row.service),element("p",row.day ? slot(row.day,row.time)+" · "+statusNames[row.status] : statusNames[row.status]),element("p",row.name+" · "+row.phone));
    const options=JSON.parse(row.options);
    if(options.length) card.append(element("p",options.join(" · ")));
    if(row.status==="pending"){
      const controls=element("div",undefined,{class:"actions"});
      for(const [label,status] of [["Confirmer","confirmed"],["Refuser","declined"]]) {
        controls.append(button(label,async()=>{
          if(!confirm(label+" cette demande ?")) return;
          try{await api("admin/bookings",{id:row.id,status});await bookings();document.dispatchEvent(new Event("booking-updated"));say("Demande mise à jour.");}
          catch(error){say(error.message);}
        }));
      }
      card.append(controls);
    }
    return card;
  }));
  if(!rows.length)target.append(element("p","Aucune demande pour le moment."));
}
try {
  const {user,bookingMode}=await api("me");
  if(bookingMode==="phone"){
    say("La gestion en ligne est disponible avec le mode de réservation en ligne.");
  }else if(!user){
    say("Connectez-vous avec le compte autorisé du salon.");
    document.querySelector("#admin-login").hidden=false;
  }else if(!user.admin){
    say("Ce compte ne dispose pas des droits d’administration.");
  }else{
    const response=await api("site");
    draft=response.config;
    draft.galleryOverrides??=[];
    examples=await fetch("/gallery.json").then(result=>result.ok ? result.json() : {}).catch(()=>({}));
    revision=response.revision;
    draft.catalogue??=structuredClone(catalogue);
    drawCatalogue();
    for(const [key,value] of Object.entries(draft.campaign))form.elements[key].value=value;
    management.hidden=false;
    say("Connectée en tant que "+user.name+".");
    const refreshBadge=watchPending(document.querySelector("[data-pending]"));
    document.querySelector("#refresh-bookings").onclick=async()=>{
      try {await bookings();await refreshBadge();say("Demandes actualisées.");}
      catch(error){say(error.message);}
    };
    await bookings();
  }
}catch(error){say(error.message);}
