// The real walk.ts in Node with a stand-in for the page: out of the cab at 519 Chester, to a chair, sit, stand, back, aboard.
//   lot-walk                 about ten seconds
//   lot-walk --fault=ghost   the chairs stop nobody
//   lot-walk --fault=stool   no chair is ever in reach
import "./cast-env";
import * as T from "three";
import {readFileSync} from "node:fs";
import {session} from "./trip/session";
import {mountLot} from "../station9/lot-view";
import {Lot} from "../station9/lot";
const canvas=require("@napi-rs/canvas");
const made=new Map<string,any>();
const stub=(tag="div"):any=>{
 if(tag==="canvas")return Object.assign(canvas.createCanvas(8,8),{style:{},addEventListener(){},setAttribute(){}});
 const kids=new Map<string,any>(),set=new Set<string>();
 return {tag,style:{},dataset:{},hidden:false,open:false,textContent:"",classList:{add:(k:string)=>set.add(k),remove:(k:string)=>set.delete(k),contains:(k:string)=>set.has(k),toggle:(k:string,on?:boolean)=>{(on??!set.has(k))?set.add(k):set.delete(k)}},
  prepend(){},append(){},appendChild(){},replaceChildren(){},remove(){},setAttribute(){},getAttribute(){return null},addEventListener(){},removeEventListener(){},focus(){},close(){this.open=false},showModal(){this.open=true},setPointerCapture(){},getBoundingClientRect(){return {left:0,top:0,width:1440,height:900}},
  querySelector(s:string){if(!kids.has(s))kids.set(s,stub());return kids.get(s)},querySelectorAll:()=>[stub(),stub()]};
};
const page={createElement:stub,createElementNS:(_:string,t:string)=>stub(t),body:stub(),documentElement:stub(),activeElement:null,addEventListener(){},querySelector(s:string){if(!made.has(s))made.set(s,stub());return made.get(s)},querySelectorAll(){return []},getElementById(s:string){return page.querySelector("#"+s)}};
Object.assign(globalThis,{document:page,window:globalThis,innerWidth:1440,innerHeight:900,matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){}});
let red=0;const say=(ok:boolean,n:string,w:string,g:string)=>{console.log((ok?"pass  ":"FAIL  ")+n+"  | want "+w+" | got "+g);if(!ok)red++};
const bad=process.argv.slice(2).find(a=>a.startsWith("--fault="))?.slice(8)??"";
if(bad&&!["ghost","stool"].includes(bad)){console.log("name one of ghost stool");process.exit(2)}
if(bad==="ghost")Lot.prototype.shut=()=>false;if(bad==="stool")Lot.prototype.chair=()=>-1;
(async()=>{
 const {walkMode}=await import("../station9/walk");
 const scene=new T.Scene(),hall=new T.Group();hall.name="station9-c44";scene.add(hall);mountLot(scene);
 const s=session(),tape=JSON.parse(readFileSync("checks/trip/up.json","utf8")) as [number,number,number][],keys=new Set<string>();let n=0,aboard=0,drawn=0;
 const renderer=new Proxy({domElement:stub(),render(){drawn++},getPixelRatio:()=>1} as any,{get:(o,k)=>k in o?o[k]:()=>({})}) as never;
 const walk=await walkMode(renderer,keys,()=>keys.clear(),scene,s.game.units,()=>0,()=>{aboard++},()=>n);
 const look=()=>{(scene.userData.lotDraw as ()=>void)();return walk.draw() as any},tick=()=>{n++;(scene.userData.lotStep as ()=>void)();if(walk.active)walk.step()};
 say(typeof scene.userData.lotStep==="function"&&typeof scene.userData.lotDraw==="function","the two hooks the screen calls","on the scene",Object.keys(scene.userData).join(", "));
 for(const [t,g,l] of tape)for(let i=0;i<t;i++){s.step(g,l);n++;(scene.userData.lotStep as ()=>void)()}
 say(!walk.active,"up the hill","in the cab at tick 9410",n+"");
 const go=(x:number,y:number,stop:number,most=3500)=>{let i=0;for(;i<most;i++){const p=walk.draw(false) as any,d=Math.hypot(x-p.x,y-p.y);if(d<stop)break;const e=Math.atan2(Math.sin(Math.atan2(y-p.y,x-p.x)-p.heading),Math.cos(Math.atan2(y-p.y,x-p.x)-p.heading));keys.clear();if(Math.abs(e)>.03)keys.add(e>0?"arrowleft":"arrowright");if(Math.abs(e)<.5)keys.add("w");tick()}keys.clear();tick();const p=look();return {i,left:Math.hypot(x-p.x,y-p.y),p}};
 // The dial reads 0 a moment before the wheels stop. E pressed then has to open the door by itself, and E at speed must not.
 {const c=s.unit.c,was=c.v;c.v=150;walk.toggle();const early=walk.active;tick();const still=walk.active;c.v=0;tick();const then=walk.active;if(then)walk.toggle();c.v=4000;walk.toggle();tick();c.v=0;tick();const fast=walk.active;if(fast)walk.toggle();c.v=was;aboard=0;
  say(!early&&!still&&then&&!fast,"E in the last bit of rolling","out as she stops, and not from 14 km/h",[early,still,then,fast].join(", "))}
 walk.toggle();const out=look();say(walk.active&&Math.hypot(out.x-125.7,out.y+587.16)<.02,"get out","E 125.70 N -587.16, as on the page",out.x.toFixed(2)+", "+out.y.toFixed(2));
 const a=go(149.1,-613.5,.2);say(a.left<.2&&a.p.chair===0,"walk to a chair","within 0.2 m, chair 1 in reach",a.i+" ticks, "+a.left.toFixed(2)+" m, chair "+(a.p.chair+1));
 walk.toggle();for(let i=0;i<160;i++)tick();const sat=look();say(sat.seated===1&&/Stand/.test(page.getElementById("goDrive").textContent),"sit","seated 1, the button says Stand",sat.seated+", "+page.getElementById("goDrive").textContent);
 const kept=JSON.parse(JSON.stringify(walk.save()));
 // Into the back of the chair from behind: it must stop you.
 walk.toggle();for(let i=0;i<60;i++)tick();const up=look();say(up.seated===0,"stand","seated 0",up.seated+"");
 go(149.4,-611.6,.3);go(146.2,-612.0,.3,900);const push=go(148.6,-613.6,.05,400);say(push.left>.2,"a chair stops you","never through it",push.left.toFixed(2)+" m short, at "+push.p.x.toFixed(2)+", "+push.p.y.toFixed(2));
 go(146.6,-611.4,.3,900);go(147,-608,.3);const c=go(out.x,out.y,.3);say(c.left<.3&&c.p.near===0,"back to the cab","the cab in reach",c.i+" ticks, near "+c.p.near);
 walk.toggle();say(!walk.active&&aboard===1,"drive again","in the cab",walk.active?"on foot":"in the cab");
 // Closed while sitting, and opened again: a new page, the same save.
 {const world=new T.Scene(),bay=new T.Group();bay.name="station9-c44";world.add(bay);mountLot(world);
  const next=await walkMode(renderer,keys,()=>keys.clear(),world,s.game.units,()=>0,()=>{},()=>n),took=next.load(kept);for(let i=0;i<5;i++){(world.userData.lotStep as ()=>void)();if(next.active)next.step()}
  const p=next.draw() as any;say(took&&next.active&&p.seated===1&&Math.hypot(p.x-sat.x,p.y-sat.y)<.01,"closed while sitting, opened again","still in the chair",next.active?"on foot, seated "+p.seated:"in the cab");
  next.toggle();for(let i=0;i<60;i++){(world.userData.lotStep as ()=>void)();next.step()}say((next.draw() as any).seated===0,"  and up again","seated 0",(next.draw() as any).seated+"")
  // Closed again before taking a step.
  const stood=JSON.parse(JSON.stringify(next.save())),last=await walkMode(renderer,keys,()=>keys.clear(),world,s.game.units,()=>0,()=>{},()=>n),held=last.load(stood);
  say(held&&last.active&&(last.draw() as any).seated===0,"closed just after standing up, opened again","on foot by the chair",last.active?"on foot, seated "+(last.draw() as any).seated:"in the cab")}
 console.log(drawn+" pictures drawn");console.log(red?red+" red":"all green");process.exit(red?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
