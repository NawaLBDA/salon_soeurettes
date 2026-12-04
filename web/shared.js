export const catalogue = await fetch("/catalogue.json").then(response => response.json());
export const statusNames = {pending:"En attente",confirmed:"Confirmé",declined:"Refusé"};
export async function api(path, data) {
  const options = data === undefined ? {} : {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)};
  if (data instanceof FormData) { options.headers = {}; options.body = data; }
  const response = await fetch("/api/"+path,options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Réessayez dans un instant.");
  return result;
}
export function element(tag,text,attributes={}) {
  const node=document.createElement(tag);
  if (text !== undefined) node.textContent=text;
  for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
  return node;
}
export function slot(day,time) {
  return new Intl.DateTimeFormat("fr-MA",{dateStyle:"full",timeZone:"Africa/Casablanca"}).format(new Date(day+"T12:00:00Z"))+" à "+time;
}

const profileKey="les-soeurettes-contact";
export function deviceProfile() {
  try {return JSON.parse(localStorage.getItem(profileKey)) ?? null;}
  catch {return null;}
}
export function saveDeviceProfile(profile) {
  if (profile) localStorage.setItem(profileKey,JSON.stringify(profile));
  else localStorage.removeItem(profileKey);
}
export const isLocalMobile = value => /^(?:0|\+212)[67]\d{8}$/.test(value.replace(/[ .()-]/g,""));

export function showAccountName(profile) {
  if (!profile?.name) return;
  const link=document.querySelector(".account-link");
  if (!link) return;
  link.textContent=profile.name;
  link.setAttribute("aria-label","Mon compte — "+profile.name);
  link.title=profile.name;
}

export function watchPending(badge,hideZero=false) {
  async function refresh() {
    if(document.hidden) return;
    try {
      const {pending}=await api("admin/notifications");
      badge.textContent=String(pending);
      badge.setAttribute("aria-label",pending+" demandes en attente");
      badge.hidden=hideZero && pending===0;
    } catch {badge.hidden=true;}
  }
  refresh();
  setInterval(refresh,30000);
  document.addEventListener("visibilitychange",refresh);
  document.addEventListener("booking-updated",refresh);
  return refresh;
}
