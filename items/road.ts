import {judge,point,trace,type Survey,type Path} from "../prix/course";
import {paddock,rig} from "../prix/pit";
import type {Pose} from "../spine/contract";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {sin,cos} from "../spine/deterministic-math";
import site from "../works/works-map.v3.json";
import {rules} from "./rules";

const f=rules.foam,rad=Math.PI/180;
export const half=f.straight+2*f.radius*sin(f.angle*rad);
export type Site={gate:number,lane:number,mm:number};
export function local(p:Pose,dx:number,dy:number){
 const c=cos(p.h*rad),s=sin(p.h*rad);
 return {...p,x:p.x+c*dx-s*dy,y:p.y+s*dx+c*dy};
}
function solid(id:string,at:Pose,width:number,depth:number,height:number):PathObstacle{
 return {id,kind:"box",x:[at.x-depth/2,at.x+depth/2],y:[at.y-width/2,at.y+width/2],z:[0,height],rotDeg:at.h,grade:"exact"};
}
function onRoad(p:Pose){
 return site.lanes.some(l=>l.widthM*500>=f.halfRoad&&l.polylineM.slice(1).some(([x,y],i)=>{
  const [u,v]=l.polylineM[i],horizontal=y===v;
  const axis=horizontal?p.x:p.y,a=1000*(horizontal?u:v),b=1000*(horizontal?x:y);
  return Math.abs((horizontal?p.y:p.x)-1000*(horizontal?y:x))<.01&&
   (horizontal?p.h%180===0:p.h%180===90)&&axis-half>=Math.min(a,b)&&axis+half<=Math.max(a,b);
 }));
}
export function eligible(fit:Survey,s:Site){
 const road=fit.gates[s.gate]?.routes[s.lane];if(!road)return false;
 let start=0;
 for(const part of road.parts){
  const end=start+part.length;
  if(part.segment.kind==="straight"&&s.mm-half>=start&&s.mm+half<=end)return onRoad(point(road,s.mm));
  start=end;
 }
 return false;
}
export type Passage={site:Site,at:Pose,box:PathObstacle,path:Path,proofs:{type:string,width:number,id:string}[]};
const saved=new WeakMap<Survey,Map<string,Passage|null>>();
export function field(fit:Survey,s:Site,again=false):Passage|null{
 const key=[s.gate,s.lane,s.mm].join("/");
 let cache=saved.get(fit);if(!cache)saved.set(fit,cache=new Map());
 if(!again&&cache.has(key))return cache.get(key)!;
 if(!eligible(fit,s))return null;
 const p=point(fit.gates[s.gate].routes[s.lane],s.mm);
 const at=local(p,0,f.edge-f.width/2),box=solid("foam/"+key,at,f.width,f.depth,f.height);
 const t=trace(local(p,-half,0));
 t.arc(-f.angle,f.radius/1000);t.arc(f.angle,f.radius/1000);
 t.line(2*f.straight/1000);
 t.arc(f.angle,f.radius/1000);t.arc(-f.angle,f.radius/1000);
 // Wheels and ground-level layers must remain on the road. High spreaders
 // retain their entire overhang against the wall and actual Works solids.
 const edges=[-1,1].map(k=>solid("edge/"+k,local(p,0,k*(f.halfRoad+100)),200,2*half+24000,160));
 const obs=[...fit.obstacles,...edges,box],proofs:Passage["proofs"]=[];
 for(const [type,shop] of Object.entries(paddock(fit)))for(const row of shop.rows){
  const def=rig(type,row.parts),result=judge(t.path,def,obs);
  if(result.state!=="clear"){cache.set(key,null);return null}
  proofs.push({type,width:Math.max(...def.layers.map(l=>l.y[1]-l.y[0])),id:result.id});
 }
 proofs.sort((a,b)=>b.width-a.width);
 const result={site:s,at,box,path:t.path,proofs};cache.set(key,result);return result;
}
export function places(fit:Survey){
 const pads=(fit.bell?rules.pad.bell:rules.pad.circuit).map(([gate,lane,m,kind])=>{
  const mm=m*1000,path=fit.gates[gate].routes[lane];
  if(mm>=path.length)throw Error("Pad beyond gate");
  return {gate,lane,mm,kind,at:point(path,mm),ready:0};
 });
 return pads;
}
