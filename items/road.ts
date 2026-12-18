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
type Rect=readonly [number,number,number,number];
const bridge=site.slots.bridge.rectM.map(n=>n*1000) as [number,number,number,number];
const intersects=(a:Rect,b:Rect)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
function bounds(p:Pose,x0:number,x1:number,y0:number,y1:number):Rect {
 const pts=[local(p,x0,y0),local(p,x0,y1),local(p,x1,y0),local(p,x1,y1)];
 const xs=pts.map(q=>q.x),ys=pts.map(q=>q.y);
 // Round outward one millimetre, including the tick transform's rounding.
 return [Math.floor(Math.min(...xs))-1,Math.floor(Math.min(...ys))-1,Math.ceil(Math.max(...xs))+1,Math.ceil(Math.max(...ys))+1];
}
const maxOuter=new WeakMap<Survey,number>();
function widestSweep(fit:Survey){
 const cached=maxOuter.get(fit);if(cached!==undefined)return cached;
 let radius=0;
 for(const [type,shop] of Object.entries(paddock(fit)))for(const row of shop.rows)
  for(const l of rig(type,row.parts).layers){
   radius=Math.max(radius,Math.sqrt(Math.max(...l.x.map(x=>x*x))+Math.max(...l.y.map(y=>y*y))));
  }
 // A circumscribed envelope at every heading of the checked fleet, with the
 // same 60 mm reserve as the native proof. Missing bounds refuse the site.
 const v=radius&&Number.isFinite(radius)?Math.ceil(radius)+60:Infinity;
 maxOuter.set(fit,v);return v;
}
export function movableSpan(fit:Survey,p:Pose){
 const wall=bounds(p,-f.depth/2,f.depth/2,f.edge-f.width,f.edge);
 // A:B-A' S-bends never reverse along track: rear axle x stays in [-half,+half]
 // and y stays in [-shift,0]. Inflate by every evaluated rig's full outer radius.
 const shift=Math.ceil(2*f.radius*(1-cos(f.angle*rad)));
 const centre=bounds(p,-half,half,-shift,0);
 const spread=widestSweep(fit);
 if(!Number.isFinite(spread))return {wall,centre,touches:true};
 const passage=bounds(p,-half-spread,half+spread,-shift-spread,spread);
 return {wall,centre,passage,touches:intersects(wall,bridge)||intersects(passage,bridge)};
}
export function eligible(fit:Survey,s:Site,avoidMovable=true){
 const road=fit.gates[s.gate]?.routes[s.lane];if(!road)return false;
 let start=0;
 for(const part of road.parts){
  const end=start+part.length;
  if(part.segment.kind==="straight"&&s.mm-half>=start&&s.mm+half<=end){
   const p=point(road,s.mm);
   return onRoad(p)&&(!avoidMovable||!movableSpan(fit,p).touches);
  }
  start=end;
 }
 return false;
}
export type Passage={site:Site,at:Pose,box:PathObstacle,path:Path,proofs:{type:string,width:number,id:string}[]};
const saved=new WeakMap<Survey,Map<string,Passage|null>>();
export function field(fit:Survey,s:Site,again=false,avoidMovable=true):Passage|null{
 const key=[s.gate,s.lane,s.mm].join("/"),cacheKey=(avoidMovable?"fixed/":"legacy/")+key;
 let cache=saved.get(fit);if(!cache)saved.set(fit,cache=new Map());
 if(!again&&cache.has(cacheKey))return cache.get(cacheKey)!;
 if(!eligible(fit,s,avoidMovable))return null;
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
  if(result.state!=="clear"){cache.set(cacheKey,null);return null}
  proofs.push({type,width:Math.max(...def.layers.map(l=>l.y[1]-l.y[0])),id:result.id});
 }
 proofs.sort((a,b)=>b.width-a.width);
 const result={site:s,at,box,path:t.path,proofs};cache.set(cacheKey,result);return result;
}
export function places(fit:Survey){
 const pads=(fit.bell?rules.pad.bell:rules.pad.circuit).map(([gate,lane,m,kind])=>{
  const mm=m*1000,path=fit.gates[gate].routes[lane];
  if(mm>=path.length)throw Error("Pad beyond gate");
  return {gate,lane,mm,kind,at:point(path,mm),ready:0};
 });
 return pads;
}
