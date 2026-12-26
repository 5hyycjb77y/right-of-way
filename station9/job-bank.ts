// SPDX-License-Identifier: Apache-2.0
import * as T from "three";
import type {Action,Weather} from "./job-weather";
import type {Site,Unit} from "../machines/free";
import {readPainted} from "../render/scenery";
// Four separating axes for a world rectangle and each rotated truck layer.
// Include the drive clearance so a rising patch cannot imprison a parked rig.
export function occupied(units:readonly Unit[],p:Place){
 return units.some(({c})=>{
  const a=c.pose.h*Math.PI/180,u=Math.cos(a),v=Math.sin(a),C=Math.abs(u),S=Math.abs(v);
  const w=p.w/2+.061,d=p.d/2+.061;
  return c.def.layers.some(({x,y,z})=>{
   if(z[0]>=p.h*1000)return false;
   const f=(x[0]+x[1])/2000,l=(y[0]+y[1])/2000,b=(x[1]-x[0])/2000,h=(y[1]-y[0])/2000;
   const dx=c.pose.x/1000+f*u-l*v-p.x,dy=c.pose.y/1000+f*v+l*u-p.y;
   return Math.abs(dx)<w+C*b+S*h&&Math.abs(dy)<d+S*b+C*h&&
    Math.abs(dx*u+dy*v)<b+C*w+S*d&&Math.abs(dy*u-dx*v)<h+S*w+C*d;
  });
 });
}
export type BankHost={obstacles:Site["obstacles"];person:()=>{x:number;y:number}|undefined};
type Place={x:number;y:number;w:number;d:number;h:number};
export const fixtures={
 gate:{x:22,y:0,w:2.4,d:.6,h:3},head:{x:22,y:-1,w:3,d:1.2,h:1.6},
 west:{x:34,y:1.9,w:2,d:.6,h:.57},east:{x:36,y:1.9,w:2,d:.6,h:.57},
 stock:{x:27,y:3,w:2,d:.6,h:.57},road:{x:35,y:7,w:4,d:10,h:.3}
};
export function barrier(id:string,p:Place):Site["obstacles"][number]{
 const span=(x:number,w:number):[number,number]=>[Math.round((x-w/2)*1000),Math.round((x+w/2)*1000)];
 return {id,kind:"box",x:span(p.x,p.w),y:span(p.y,p.d),z:[0,Math.round(1000*p.h)]};
}
export const touches=(p:Place,x:number,y:number,r=.47)=>Math.hypot(Math.max(0,Math.abs(p.x-x)-p.w/2),Math.max(0,Math.abs(p.y-y)-p.d/2))<=r;
export function bankState(actions:readonly Action[],tick:number){
 let open=false,carry=false,west=false,east=false;
 for(const a of actions){
  if(a.tick>tick)break;
  if(a.kind==="open"||a.kind==="close")open=a.kind==="open";
  else if(a.kind==="take")carry=!west||!east;
  else if(carry){if(a.kind==="west")west=true;else east=true;carry=false}
 }
 return {open,carry,west,east};
}
export function spills(w:Weather,state:ReturnType<typeof bankState>){
 return w.depthM[0]>(state.west&&state.east?.07:state.west||state.east?.047:.031);
}
export function installBank(scene:T.Scene,root:HTMLElement,host:BankHost,clock:()=>number,units:()=>readonly Unit[],log:Action[],seed:number){
 const group=new T.Group();group.name="North Road sluice";scene.add(group);
 const lamp=new T.MeshStandardMaterial(),metal=new T.MeshStandardMaterial({color:0xffb727});
 function mount(name:string,p:Place,z=0){
  const g=new T.Group(),fallback=new T.Mesh(new T.BoxGeometry(p.w,p.h,p.d),metal);
  g.name=name;g.position.set(p.x,z,-p.y);fallback.position.y=p.h/2;g.add(fallback);group.add(g);
  readPainted(name,lamp,0xffb727).then(obj=>{g.remove(fallback);fallback.geometry.dispose();g.add(obj)},()=>{});
  return g;
 }
 const {gate,head,stock,west,east,road}=fixtures;
 const wheel=mount("floodgate",gate),pile=mount("sandbags",stock),left=mount("sandbags",west),right=mount("sandbags",east);
 mount("headwall",head);mount("grate",{x:22,y:4.3,w:.9,d:.9,h:.15},-.15);
 const crank=new T.Mesh(new T.TorusGeometry(.23,.035,8,24),metal);
 crank.position.set(22,1,-.36);group.add(crank);
 crank.add(new T.Mesh(new T.BoxGeometry(.46,.04,.05),metal));
 const patch=(p:Place)=>{
  const m=new T.Mesh(new T.BoxGeometry(p.w,.025,p.d),new T.MeshStandardMaterial({color:0x348dae,transparent:true,opacity:.82}));
  m.position.set(p.x,.09,-p.y);group.add(m);m.visible=false;return m;
 };
 const pool=patch(road),tail=patch({x:22,y:-4,w:2,d:4,h:0});
 const solids=new Map<keyof typeof fixtures,ReturnType<typeof barrier>>();
 function enable(k:keyof typeof fixtures,on:boolean){
  const old=solids.get(k);
  if(old&&!on){const i=host.obstacles.indexOf(old);if(i>=0)host.obstacles.splice(i,1);solids.delete(k)}
  if(!old&&on){const b=barrier(k==="road"?"Flooded crossing":"North Road "+k,fixtures[k]);host.obstacles.push(b);solids.set(k,b)}
 }
 const stops=(x:number,y:number)=>[...solids.keys()].some(k=>k!=="road"&&touches(fixtures[k],x,y));
 scene.userData.bankStops=stops;
 const panel=document.createElement("div"),text=document.createElement("span"),button=document.createElement("button");
 panel.style.cssText="position:absolute;bottom:14%;left:50%;transform:translateX(-50%);background:#102835ed;color:white;padding:9px;border-radius:7px;max-width:90%;z-index:4;font:14px system-ui";
 button.style.cssText="background:#ffce64;color:#132937;padding:10px;min-height:44px;width:100%";
 panel.append(text,button);root.append(panel);
 function choice(){
  const p=host.person();if(!p)return;
  const near=(q:Place)=>Math.hypot(q.x-p.x,q.y-p.y)<2.3;
  const state=bankState(log,clock());
  if(near(gate))return state.open?"close":"open";
  if(near(stock)&&!state.carry&&(!state.west||!state.east))return "take";
  if(state.carry)for(const k of ["west","east"] as const){
   const q=fixtures[k];if(!state[k]&&near(q)&&!touches(q,p.x,p.y)&&!occupied(units(),q))return k;
  }
 }
 const labels={open:"Open gate",close:"Shut gate",take:"Carry sandbags",west:"Bag west gap",east:"Bag east gap"};
 const slot="row.bank.1."+seed;
 try{
  const saved=JSON.parse(sessionStorage.getItem(slot)??"[]");let last=-1;
  if(Array.isArray(saved)&&saved.length<=4096&&saved.every(a=>a&&Number.isSafeInteger(a.tick)&&a.tick>=0&&a.tick>last&&Object.hasOwn(labels,a.kind)&&(last=a.tick)>=0))
   log.push(...saved.filter(a=>a.tick<=clock()));
 }catch{}
 button.onclick=()=>{
  const kind=choice(),tick=clock();if(!kind||log.length>=4096||log.at(-1)?.tick===tick)return;
  while(log.length&&log[log.length-1].tick>tick)log.pop();
  log.push({kind,tick});try{sessionStorage.setItem(slot,JSON.stringify(log))}catch{}
  sync();
 };
 let lift=0,turning=false;
 function sync(){
  const state=bankState(log,clock());
  left.visible=state.west;right.visible=state.east;pile.visible=!(state.west&&state.east);
  enable("gate",true);enable("head",true);enable("stock",pile.visible);enable("west",left.visible);enable("east",right.visible);
  const p=host.person(),k=choice();
  panel.hidden=!(p&&Math.abs(p.x-29)<60&&Math.abs(p.y)<38);
  button.style.display=k?"block":"none";if(k)button.textContent=labels[k];
  const msg=state.carry?"Carrying bags · bank (34–36, 2)":state.west&&state.east?"Bank reinforced":"Bags (27, 3)";
  const line="Game only · Wheel (22, 0) "+(state.open?"open":"shut")+" · "+msg;
  if(text.textContent!==line)text.textContent=line;
  return state;
 }
 sync();
 return {get turning(){return turning},step(w:Weather){
  const state=sync(),target=+state.open;
  turning=target!==lift;
  lift+=Math.max(-.04,Math.min(.04,target-lift));
  const leaf=wheel.getObjectByName("leaf"),top=wheel.getObjectByName("wheel");
  if(leaf)leaf.position.y=lift*1.12;if(top)top.rotation.y=lift*4*Math.PI;crank.rotation.z=lift*4*Math.PI;
  pool.visible=spills(w,state);tail.visible=!!w.tailUL;tail.scale.z=Math.min(1,(w.tailUL??0)/12000000);tail.position.z=2+2*tail.scale.z;
  enable("road",pool.visible&&(solids.has("road")||!occupied(units(),road)));
 },dispose(){
  for(const k of Object.keys(fixtures) as (keyof typeof fixtures)[])enable(k,false);
  if(scene.userData.bankStops===stops)delete scene.userData.bankStops;
  group.removeFromParent();panel.remove();
  group.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}});
 }};
}
