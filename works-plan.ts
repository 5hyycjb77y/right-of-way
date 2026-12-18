import { HAUL_RAMP } from "./works-patches/haul-ramp";
import site from "./works/works-map.v3.json";
import {modelPointToPaper} from "./mech/overwatch";
import type {Match} from "./spine/contract";
const ns="http://www.w3.org/2000/svg";
const ink="#142c3b",paper="#eff3ee",muted="#5c7179";
type Point={x:number;y:number};
/** Use the native coordination sheet's paper frame, with a legible play
 * layer in place of the hundreds of raw component identifiers. */
export function drawWorksSheet(svg:SVGSVGElement,m:Match,ids:string[],names:Record<string,string>,alternate=false){
 const amber=alternate?"#e69f00":"#ff9545",teal=alternate?"#56b4e9":"#28cab5";
 const project=(p:Point)=>modelPointToPaper(m.model,m.state.plan,p);
 const metres=(x:number,y:number)=>project({x:x*1000,y:y*1000});
 function element(tag:string,attrs:Record<string,string|number>,content?:string){
  const e=document.createElementNS(ns,tag);
  for(const [key,v] of Object.entries(attrs))e.setAttribute(key,String(v));
  if(content)e.textContent=content;
  svg.append(e);return e;
 }
 const text=(x:number,y:number,content:string,size=5,fill=ink,align="middle")=>element("text",{x,y,fill,"text-anchor":align,"font-family":"Helvetica Neue,Arial,sans-serif","font-weight":750,"font-size":size,"paint-order":"stroke",stroke:paper,"stroke-width":1.7,"stroke-linejoin":"round"},content);
 const path=(points:number[][],stroke:string,width:number,dash="")=>element("polyline",{points:points.map(([x,y])=>{const p=metres(x,y);return p.x+","+p.y}).join(" "),fill:"none",stroke,"stroke-width":width,"stroke-linejoin":"round","stroke-linecap":"round",...(dash?{"stroke-dasharray":dash}:{})});
 function block(x:number,y:number,u:number,v:number,fill:string,stroke:string){
  const a=metres(x,y),b=metres(u,v);
  element("rect",{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(a.x-b.x),height:Math.abs(a.y-b.y),rx:1,fill,stroke,"stroke-width":.55});
 }
 const dot=(p:Point,r:number,fill:string,stroke=ink,w=.7)=>element("circle",{cx:p.x,cy:p.y,r,fill,stroke,"stroke-width":w});
 // Save geometry stays in the model and remains available to the checker.
 // This overlay uses the same viewport transform as recording a native ping.
 for(const child of svg.children)child.setAttribute("display","none");
 svg.setAttribute("viewBox","39 7 354 265");
 element("rect",{x:39,y:7,width:354,height:265,fill:paper});
 for(let x=-400;x<=400;x+=50)path([[x,-300],[x,300]],"#dce6e3",.25);
 for(let y=-300;y<=300;y+=50)path([[-400,y],[400,y]],"#dce6e3",.25);
 for(const d of site.laydowns){
  const [x,y,u,v]=d.rectM;block(x,y,u,v,"#e1e7e0","#bccbc4");
  for(const o of d.cover){const [a,b]=o.centerM,[w,h]=o.sizeM;block(a-w/2,b-h/2,a+w/2,b+h/2,"#afbbb2","#94a39e")}
 }
 for(const d of site.districts){
  const {x,y}=d.boundsM;block(x[0],y[0],x[1],y[1],d.zoneId==="zone-channel"?"#b7dcdf":"#cddbd7","#94aaa7");
 }
 for(const road of site.lanes)path(road.polylineM,"#7f9498",Math.max(2.3,road.widthM/2.45));
 for(const road of site.lanes)path(road.polylineM,"#f2f4ec",.45,"2 2");
 path([[-190,150],[-219,150]],"#7f9498",2.9);
 path([[-190,150],[-219,150]],"#f2f4ec",.45,"2 2");
 const haul=HAUL_RAMP.centerlineMm.map(([x,y])=>[x/1000,y/1000]);
 path(haul,"#9b7752",HAUL_RAMP.roadWidthMm/2450);path(haul,"#ffdc91",.6,"2 2");
 const sign=metres(300,38);text(sign.x-6,sign.y+2,"HAUL 10%",4,"#7b4d20","end");
 const trench=m.state.worksTrench?.stage;
 if(trench&&trench!=="open"){
  path([[145,10],[145,150]],"#c05138",2.1,"3 2");
  const at=metres(145,132);
  dot(at,3.3,"#bd472c");text(at.x-5,at.y+2,"EAST RING CLOSED",4,"#963c29","end");
 }
 const bridge=m.mech.get("d10-bridge-leaf"),raised=!!(bridge?.value||bridge?.target);
 path([[-16,10],[4,10]],raised?"#dc5f43":"#169c73",3.5);
 path([[-288,-164],[-134,-164]],"#ab713c",1.5,"1.3 1.7");
 const trial=m.modeState.mode==="certified-time-trial",board=m.modeState.config.beaconBoard;
 for(const d of site.districts){
  const {x,y}=d.boundsM;
  const p=metres((x[0]+x[1])/2,y[1]+10);
  text(p.x,p.y,names[d.zoneId].toUpperCase(),4.8);
 }
 for(const [x,y,name] of [[-284,169.75,"LIFT"],[-204,-164,"RAIL"],[222,-135,"BATCH"],[201,2,"FORGE"]] as const){
  if((name==="BATCH"||name==="FORGE")&&m.modeState.mode!=="the-pour")continue;
  const p=metres(x,y);dot(p,1.65,"#ffc351");if(name==="LIFT")text(p.x-4,p.y+1.6,"Lift",4.1,ink,"end");
 }
 if(m.modeState.mode==="capture-the-beacon"){
  for(const [i,p] of Object.values<Point>(board.pads).entries()){
   const q=project(p);
   if(i)element("rect",{x:q.x-5.6,y:q.y-5.6,width:11.2,height:11.2,fill:"none",stroke:teal,"stroke-width":1.55});
   else dot(q,6.1,"none",amber,1.55);
  }
 }
 if(trial)for(const [i,p] of m.state.worksMap.gates.entries()){
  const q=project(p);dot(q,2.3,"#ffcc5e");text(q.x,q.y-3.7,String(i+1),4.3);
 }
 for(const crew of m.crews){
  const p=project(crew.pose),mine=ids.includes(crew.id),color=crew.team?teal:amber;
  if(mine)dot(p,5.1,"#fff",ink,.8);
  element("path",{d:crew.team?"M 3.7 0 L .6 -2.55 L -2.9 -2.55 L -2.9 2.55 L .6 2.55 Z":"M 3.7 0 L -2.9 -2.45 L -1.6 0 L -2.9 2.45 Z",fill:color,stroke:ink,"stroke-width":.7,transform:"translate("+p.x+" "+p.y+") rotate("+(-crew.pose.h)+")"});
 }
 if(m.modeState.mode==="capture-the-beacon"){
  const p=project(m.state.beacon);dot(p,3.5,"#ffdf50");dot(p,1.2,ink);text(p.x,p.y+10,"BEACON",4.4);
 }
 for(const ping of m.state.pings)dot(project(ping),4.8,"none",ping.team?teal:amber,1.45);
 text(53,15,"THE WORKS    /    SITE PLAN",5.5,ink,"start");text(377,15,"N  ↑",5.5,ink,"end");
 text(53,267,"50 m grid    /    Hatched line marks the rail spur",4.6,muted,"start");
 text(377,267,raised?"BRIDGE UP    /    532 m":"BRIDGE DOWN    /    376 m",4.6,ink,"end");
}
