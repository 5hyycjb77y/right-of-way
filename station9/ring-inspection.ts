import * as T from "three";
import {dome} from "./dome";
import {exhibit} from "../web/station9-src";

type Visitor={x:number;y:number;ready:boolean};
export const atRing=(x:number,y:number)=>Math.hypot(x-dome.x,y-dome.y)<=14;
export function ringInspection(scene:T.Scene,root:HTMLElement,visitor:()=>Visitor,hold:(active:boolean)=>void){
 const mark=new T.Mesh(new T.RingGeometry(13.72,14,96),new T.MeshBasicMaterial({color:0x61ffcf,transparent:true,side:T.DoubleSide}));
 mark.rotation.x=-Math.PI/2;mark.position.set(dome.x,.039,-dome.y);scene.add(mark);
 // A dark inner keyline and low retroreflective studs stay legible
 // against white ground without changing the 14 m trigger. Use the
 // uncoated decal pass (opacity 1) so snow cannot paint them white.
 const keyline=new T.Mesh(new T.RingGeometry(13.45,13.72,96),new T.MeshBasicMaterial({color:0x09202f,transparent:true}));
 keyline.rotation.x=-Math.PI/2;keyline.position.copy(mark.position);scene.add(keyline);
 const studs=new T.InstancedMesh(new T.BoxGeometry(.65,.17,.26),new T.MeshBasicMaterial({color:0x00c79d,transparent:true}),24);
 for(let i=0;i<24;i++){
  const a=i*Math.PI/12;
  studs.setMatrixAt(i,new T.Matrix4().makeRotationY(a).setPosition(dome.x+14.42*Math.sin(a),.1,-dome.y+14.42*Math.cos(a)));
 }
 scene.add(studs);
 const action=document.createElement("button");action.hidden=true;action.id="inspectRing";
 action.style.cssText="position:absolute;pointer-events:auto;z-index:9;top:max(84px,20%);left:50%;transform:translateX(-50%);background:#81f7d4;color:#0b2430;font:800 15px system-ui;min-height:46px;padding:8px 16px;white-space:nowrap;border-radius:9px";
 root.append(action);
 const dialog=document.createElement("dialog");
 dialog.setAttribute("aria-label","Astrodome ring inspection");
 dialog.style.cssText="width:100vw;height:100dvh;max-width:none;max-height:none;padding:0;border:none;margin:0;background:#0d2330;color:white;overflow:hidden";
 dialog.innerHTML='<div style="display:flex;flex-direction:column;height:100%"><header style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(7px,env(safe-area-inset-top)) 12px 7px;font:700 14px system-ui;color:#8bf8d9"><span>XL　/　West ring · 36 seats</span><button type="button" style="background:#ffd176;color:#172632;border:0;padding:0 16px;min-height:44px;border-radius:8px;font:700 14px system-ui">Back to XL</button></header></div>';
 document.body.append(dialog);
 let frame:HTMLIFrameElement|undefined;
 function close(){
   if(!dialog.open)return;
   frame?.contentWindow?.postMessage("row-hold","*");
   dialog.close();hold(false);
 }
 dialog.querySelector("button")!.onclick=close;
 dialog.oncancel=e=>{e.preventDefault();close()};
 window.addEventListener("message",e=>{
   if(frame&&e.source===frame.contentWindow&&e.data==="row-return")close();
 });
 function open(){
   const p=visitor();
   if(dialog.open||!p.ready||!atRing(p.x,p.y))return false;
   hold(true);dialog.showModal();
   if(!frame){
     frame=document.createElement("iframe");frame.title="Ring seat study • precomputed strokes";
     frame.setAttribute("sandbox","allow-scripts");
     frame.style.cssText="flex:1;width:100%;border:0;min-height:0;background:#e9eef0";
     const page=frame;
     exhibit("ring",(html,ok)=>{
       page.srcdoc=html;dialog.firstElementChild!.append(page);
       if(!ok)dialog.addEventListener("close",()=>{page.remove();frame=undefined},{once:true});
     });
   }
   return true;
 }
 action.onclick=open;
 return {open,get active(){return dialog.open},update(x:number,y:number){
   action.hidden=!atRing(x,y);
   if(!action.hidden){
     action.disabled=!visitor().ready;
     const label=action.disabled?"Stop to inspect the ring":"I　Inspect the ring";
     if(action.textContent!==label)action.textContent=label;
   }
 }};
}
