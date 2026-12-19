import type {Garage} from "./activity";

// Keep the Activity document (including its one SDK connection) alive. These
// games own their document, listeners and renderer. Closing it releases all three.
export function openSolo(garage:Garage,path:string,title:string,join:()=>void){
 const activity=window.rowActivity!;
 const panel=document.createElement("section"),back=document.createElement("button"),frame=document.createElement("iframe");
 panel.id="activity-solo";
 panel.style.cssText="position:fixed;inset:var(--safe);display:grid;grid-template-rows:auto minmax(0,1fr);background:#091925;z-index:90";
 back.textContent="‹ Garage  ·  "+title;
 back.style.cssText="padding:9px 14px;text-align:left;color:#8af3d8;background:#102938";
 frame.name="row-solo";frame.title=title;
 frame.style.cssText="width:100%;height:100%;border:none";
 const url=new URL(path,location.origin);
 url.searchParams.set("tier",garage.tier());
 url.searchParams.set("bots",garage.bots());
 url.searchParams.set("toys",garage.toys()?"on":"off");
 url.searchParams.set("intro","0");
 frame.src=url.href;
 const exit=()=>{
  if(!panel.isConnected)return;
  panel.remove();delete activity.exitSolo;garage.back();
 };
 frame.onload=()=>{
  const doc=frame.contentDocument;
  if(!doc)return;
  // An internal return to a standalone garage belongs to the outer Activity.
  if(doc.location.pathname==="/"&&!doc.location.search){exit();return}
  doc.addEventListener("click",event=>{
   const link=(event.target as Element)?.closest?.("a[href]") as HTMLAnchorElement|null;
   if(!link||link.download||link.getAttribute("href")?.startsWith("#"))return;
   event.preventDefault();exit();
  },true);
  const host=doc.getElementById("host")??doc.getElementById("net-create");
  if(host){
   host.textContent="Join voice crew";
   host.onclick=()=>{exit();join()};
  }
  for(const id of ["again","exit"]){
   const button=doc.getElementById(id);
   if(button)button.onclick=exit;
  }
  frame.focus();
 };
 back.onclick=activity.exitSolo=exit;
 garage.hide();document.getElementById("lobby")!.hidden=true;
 panel.append(back,frame);document.body.append(panel);
}
