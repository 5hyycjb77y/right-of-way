// SPDX-License-Identifier: Apache-2.0
// Build Day is invited people only. A link to the yard can carry the invite as #site=…, which never leaves the browser.
// It is kept for this tab and taken out of the address bar straight away, so a shared screen never shows it.
const slot="row.site.1";
/** Where the Build Day site is. Given when the page is built, so it isn't written in this repository. Empty: no gate. */
export const siteAddress:string=(globalThis as {ROW_BUILD_DAY?:string}).ROW_BUILD_DAY??"";
export function takePass(){
 const pass=/^#site=([\w-]{43})$/.exec(location.hash)?.[1];
 if(!pass)return;
 try{sessionStorage.setItem(slot,pass)}catch{}
 history.replaceState(null,"",location.pathname+location.search);
}
export function sitePass(){try{return sessionStorage.getItem(slot)??undefined}catch{return undefined}}
/** Off to the site, with the radio left on. */
export function goToSite(station?:string){
 const pass=sitePass();if(!siteAddress||!pass)return false;
 location.assign(siteAddress+"/walk#"+new URLSearchParams({key:pass,...station?{radio:station}:{}}));
 return true;
}
