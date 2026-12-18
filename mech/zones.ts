// Right of Way synthetic game only. No real-site or native certification.
import type {ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {biteFootprint} from "./excavator";
import type {planBite} from "./dig";
export type XY={x:number;y:number}; export type XYZ=XY&{z:number}; export type Polygon=readonly XY[];
type Shape={kind:"polygon";points:Polygon}|{kind:"cylinder";center:XY;radius:number}|{kind:"sector";center:XY;radius:number;rear:XY};
type Base="21"|"22"|"23"|"24"|"25";
export type Zone={shape:Shape;z:readonly [number,number];rule:`${Base}-${string}`;basis:"game rule";source:string;refusal:string};
type Row={kind:string;id:string;start?:XYZ;end?:XYZ;points?:readonly {easting:number;northing:number;elevation:number}[];faces?:readonly {a:number;b:number;c:number}[];linearUnit?:string;bounds?:{kind:string;outline?:Polygon};values?:Record<string,unknown>;levelId?:string;elevationMm?:number};
export type LocatedRun={readonly id:string;readonly start:XY;readonly end:XY};
const SRC="Supplied Muse R14 game tuning, ruling ";
const zone=(rule:Zone["rule"],source:string,shape:Shape,z:Zone["z"],refusal:string):Zone=>({rule,shape,z,refusal,source:SRC+rule.split("-")[0]+": "+source,basis:"game rule"});
const allZ=[-Number.MAX_VALUE,Number.MAX_VALUE] as const;
const dist=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
const dot=(a:XY,b:XY)=>a.x*b.x+a.y*b.y;
const sub=(a:XY,b:XY)=>({x:a.x-b.x,y:a.y-b.y});
const at=(a:XY,t:number,b:XY)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const edgeD=(p:XY,a:XY,b:XY)=>{const u=sub(b,a),d=dot(u,u);return dist(p,at(a,d?Math.max(0,Math.min(1,dot(sub(p,a),u)/d)):0,b));};
const cross=(a:XY,b:XY,c:XY)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
const edges=(p:Polygon)=>p.map((a,i)=>[a,p[(i+1)%p.length]!] as const);
function inside(p:XY,poly:Polygon){let yes=false;for(const [a,b] of edges(poly)){if(edgeD(p,a,b)<1e-7)return true;if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;}
function segmentD(a:XY,b:XY,c:XY,d:XY){if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;return Math.min(edgeD(a,c,d),edgeD(b,c,d),edgeD(c,a,b),edgeD(d,a,b));}
function polygonD(a:Polygon,b:Polygon){if(a.some(p=>inside(p,b))||b.some(p=>inside(p,a)))return 0;return Math.min(...edges(a).flatMap(([p,q])=>edges(b).map(([r,s])=>segmentD(p,q,r,s))));}
const rect=(x:number,y:number,hx:number,hy:number)=>[{x:x-hx,y:y-hy},{x:x+hx,y:y-hy},{x:x+hx,y:y+hy},{x:x-hx,y:y+hy}];
function strip(a:XY,b:XY,r:number){const d=dist(a,b);if(!d)return rect(a.x,a.y,r,r);const u={x:(b.x-a.x)/d,y:(b.y-a.y)/d},v={x:-u.y,y:u.x};return [[0,-1,-1],[1,1,-1],[1,1,1],[0,-1,1]].map(([i,j,k])=>{const p=i?b:a;return {x:p.x+r*(j!*u.x+k!*v.x),y:p.y+r*(j!*u.y+k!*v.y)};});}
const finite=(p:XY)=>Number.isFinite(p.x)&&Number.isFinite(p.y);
export function contains(z:Zone,p:XYZ):boolean{
 if(!finite(p)||!Number.isFinite(p.z)||p.z<z.z[0]||p.z>z.z[1])return false;
 const s=z.shape;
 return s.kind==="polygon"?inside(p,s.points):dist(p,s.center)<=s.radius&&(s.kind==="cylinder"||dot(sub(p,s.center),s.rear)>=0);
}
const outlines=(m:ModelState,ids:readonly string[])=>ids.map(id=>{
 const r=m.elements[id] as unknown as Row|undefined;
 const p=r?.kind==="zone"&&r.bounds?.kind==="outline"?r.bounds.outline:undefined;
 if(!p||p.length<3||!p.every(finite))throw Error("Game zone geometry unavailable: "+id);
 return {id,points:p};
});
export function locatedRunSegments(m:ModelState,ids:readonly string[]):LocatedRun[]{
 return ids.map(id=>{
  const r=m.elements[id] as unknown as Row|undefined;
  if(!r||r.kind!=="run_segment"||!r.start||!r.end||!finite(r.start)||!finite(r.end)||!Number.isFinite(r.start.z)||!Number.isFinite(r.end.z))throw Error("Located run unavailable: "+id);
  return {id,start:{x:r.start.x,y:r.start.y},end:{x:r.end.x,y:r.end.y}};
 });
}
/** D12's corridor math also accepts an explicit registry projection from a host adapter. */
export function utilityZonesForRuns(runs:readonly LocatedRun[]):Zone[]{
 const seen=new Set<string>();
 return runs.map(({id,start,end})=>{
  if(!id||seen.has(id))throw Error("Located run registry has an empty or duplicate ID: "+id);
  seen.add(id);
  if(!start||!end||!finite(start)||!finite(end))throw Error("Located run geometry unavailable: "+id);
  return zone("21-utility",id,{kind:"polygon",points:strip(start,end,1000)},allZ,"Machine bite held by located utility corridor.");
 });
}
/** Explicit locate list belongs to game state, never inferred from an ID or pipe label. */
export function utilityZones(m:ModelState,locatedIds:readonly string[]):Zone[]{return utilityZonesForRuns(locatedRunSegments(m,locatedIds));}
export function wrapPlanBite(native:typeof planBite,locatedIds:readonly string[]):typeof planBite{
 return wrapPlanBiteWithRuns(native,model=>locatedRunSegments(model,locatedIds));
}
export function wrapPlanBiteWithRuns(native:typeof planBite,readRuns:(model:ModelState)=>readonly LocatedRun[]|LocatedRun[]):typeof planBite{
 return async (...args)=>{
  const [,model,,spec,target]=args;
  try{
   const p=biteFootprint(target,spec.frame.originMm[0],spec.frame.originMm[1]);
   if(![p.x,p.y,p.length,p.width].every(Number.isFinite))throw Error("Bucket footprint unavailable.");
   const footprint=rect(p.x,p.y,p.length/2+100,p.width/2+100); // D9 taper rim, not just bucket centre.
   const hit=utilityZonesForRuns(readRuns(model)).find(z=>z.shape.kind==="polygon"&&polygonD(z.shape.points,footprint)===0);
   if(hit)return {ok:false,call:{basis:"game-rule",text:hit.refusal,detail:hit}};
  }catch(e){return {ok:false,call:{basis:"game-rule",text:"Utility preflight unknown; bite held.",detail:String(e)}};}
  return native(...args); // Native witness/result is untouched and distinct.
 };
}
export function daylightAction(seconds:number){if(!Number.isFinite(seconds)||seconds<0)throw Error("Invalid game action duration");return {basis:"game rule",action:"hand-daylight",seconds} as const;}
export function excavatorPace(m3:number,factor=1){if(!Number.isFinite(m3)||m3<0||!Number.isFinite(factor)||factor<=0||factor>1)throw Error("Invalid game cycle");return {basis:"game rule",seconds:18*m3*factor,factor,label:factor===1?"18 s/m³ synthetic pace":`Compressed synthetic pace ×${factor}`,source:SRC+"23"} as const;}

export type Protection={boxZoneIds:readonly string[];railZoneIds:readonly string[];unsloped:boolean};
function tin(m:ModelState,id:string){const r=m.elements[id] as unknown as Row|undefined;if(r?.kind!=="civil.grading_surface"||!r.points?.length||!r.faces?.length)throw Error("Trench TIN missing: "+id);
 const f=({mm:1,m:1000,ft:304.8,in:25.4} as Record<string,number>)[r.linearUnit??""];if(!f)throw Error("TIN unit unsupported");
 const p=r.points.map(a=>({x:a.easting*f,y:a.northing*f,z:a.elevation*f}));if(p.some(x=>!finite(x)||!Number.isFinite(x.z)))throw Error("TIN geometry invalid");
 return {p,faces:r.faces};}
function coverage(m:ModelState,ids:readonly string[],kind:string,min:number,face:Polygon,requiredDepth=0){
 return outlines(m,ids).some(a=>{
  const r=m.elements[a.id] as unknown as Row;
  // Caller supplies authored guard/protection zones keyed to physical parts. Missing evidence never grants passage.
  const partId=r.values?.["row.protectionPart"], part=typeof partId==="string"?m.elements[partId]:undefined;
  const declaredDepth=Number(r.values?.["row.depthMm"]);
  return part?.kind==="part"&&r.values?.["row.protectionKind"]===kind&&Number(r.values?.["row.heightMm"]??0)>=min&&
    (!Number.isFinite(declaredDepth)||declaredDepth+1e-7>=requiredDepth)&&a.points.length===4&&
    a.points.every((p,i)=>{const b=a.points[(i+1)%4]!,c=a.points[(i+2)%4]!;return cross(p,b,c)>0;})&&face.every(p=>inside(p,a.points));
 });
}
export function trenchZones(start:ModelState,current:ModelState,id:string,p:Protection):Zone[]{
 const a=tin(start,id),b=tin(current,id),z0=a.p[0]!.z;
 if(a.p.length!==4||a.faces.length!==2||a.p.some(x=>x.z!==z0))throw Error("Only D9's flat starting rectangle is supported");
 const box=rect((Math.min(...a.p.map(p=>p.x))+Math.max(...a.p.map(p=>p.x)))/2,(Math.min(...a.p.map(p=>p.y))+Math.max(...a.p.map(p=>p.y)))/2,(Math.max(...a.p.map(p=>p.x))-Math.min(...a.p.map(p=>p.x)))/2,(Math.max(...a.p.map(p=>p.y))-Math.min(...a.p.map(p=>p.y)))/2);
 if(!box.every(q=>a.p.some(p=>dist(q,p)<1e-7))||b.p.some(q=>!inside(q,box)))throw Error("Excavation outside flat start");
 const out:Zone[]=[];
 for(const f of b.faces){const ps=[b.p[f.a],b.p[f.b],b.p[f.c]];if(ps.some(x=>!x))throw Error("Invalid TIN face");const q=ps as XYZ[];
  const depth=z0-Math.min(...q.map(p=>p.z));if(depth<=1e-7)continue;const s={kind:"polygon",points:q} as const;
  const z=[z0-depth,z0] as const;
  if(depth>=1200&&!coverage(current,p.boxZoneIds,"trench-box",0,q,depth))out.push(zone("22-protection",id,s,z,"Deep cut held: modeled trench-box coverage missing."));
  if(depth>2400&&p.unsloped&&!coverage(current,p.railZoneIds,"barricade",1100,q))out.push(zone("22-barricade",id,s,z,"Deep unsloped cut held: modeled barricade coverage missing."));
  for(const [x,y] of [[q[0]!,q[1]!],[q[1]!,q[2]!],[q[2]!,q[0]!]] as const)if(x.z>=z0-1e-7&&y.z>=z0-1e-7)out.push(zone("22-spoil",id,{kind:"polygon",points:strip(x,y,1000)},allZ,"Spoil placement held at the cut lip."));
 }
 return out;
}
function part(m:ModelState,id:string){if(m.elements[id]?.kind!=="part")throw Error("Toy part unavailable: "+id);}
export type Hook={partId:string;pose:XYZ;groundZ:number;pouring:boolean;route:readonly XY[];wetZoneIds:readonly string[]};
export function ladleZones(m:ModelState,h:Hook):Zone[]{
 part(m,h.partId);
 if(!finite(h.pose)||!Number.isFinite(h.pose.z)||!Number.isFinite(h.groundZ)||h.pose.z<h.groundZ||!h.route.length||!h.route.every(finite))throw Error("Hook pose/route unavailable");
 const z=[h.groundZ,h.pose.z] as const;
 const result=[zone(h.pouring?"24-pour":"24-travel",h.partId,{kind:"cylinder",center:h.pose,radius:h.pouring?6000:3000},z,"Hold outside the moving load zone.")];
 for(const w of outlines(m,h.wetZoneIds)){
  const path=[h.pose,...h.route];
  if(path.some(p=>inside(p,w.points))||path.slice(1).some((b,i)=>edges(w.points).some(([c,d])=>segmentD(path[i]!,b,c,d)===0)))
   result.push(zone("24-wet",w.id,{kind:"cylinder",center:h.pose,radius:10000},z,"Wet route lockout; hold the ladle."));
 }
 return result;
}
export type Mixer={partId:string;pose:XYZ;headingDeg:number;keeperAllowed:boolean;slewing:boolean};
export function mixerZones(m:ModelState,q:Mixer):Zone[]{
 part(m,q.partId);if(!finite(q.pose)||!Number.isFinite(q.pose.z)||!Number.isFinite(q.headingDeg))throw Error("Mixer pose unavailable");
 if(q.keeperAllowed===true&&!q.slewing)return [];
 const a=q.headingDeg*Math.PI/180;
 return [zone("25-chute",q.partId,{kind:"sector",center:q.pose,radius:5000,rear:{x:-Math.cos(a),y:-Math.sin(a)}},allZ,"Keep clear of unlatched or moving chute.")];
}
export function mixerDrive(m:ModelState,q:Mixer){
 try{return {allowed:mixerZones(m,q).length===0,basis:"game rule",refusal:"Drive held until the modeled keeper is seated and chute is still."} as const;}
 catch(e){return {allowed:false,basis:"game rule",refusal:"Mixer pose unknown; drive held.",detail:String(e)} as const;}
}
export function washout(m:ModelState,point:XY,linedIds:readonly string[],stormIds:readonly string[]){
 const r=outlines(m,linedIds).find(x=>inside(point,x.points)&&(m.elements[x.id] as unknown as Row).values?.["row.lined"]===true);
 return {allowed:!!r&&stormIds.length>0&&outlines(m,stormIds).every(x=>polygonD(x.points,r.points)>=15000),basis:"game rule",refusal:"Washout held outside a modeled lined zone with the declared drain separation."} as const;
}
export function zoneCache<I>(derive:(m:ModelState,i:I)=>readonly Zone[]){
 let old:ModelState|undefined,key:string|undefined,z:readonly Zone[]=[];
 return (m:ModelState,i:I)=>{const k=JSON.stringify(i);if(m!==old||k!==key){z=derive(m,i);old=m;key=k;}return z;};
}
export function trenchCut(start:ModelState,candidate:ModelState,id:string,p:Protection){
 try {
  const blocks=trenchZones(start,candidate,id,p).filter(z=>z.rule!=="22-spoil");
  return {allowed:blocks.length===0,basis:"game rule",blocks} as const;
 }catch(e){return {allowed:false,basis:"game rule",blocks:[],refusal:"Trench preflight unknown; cut held.",detail:String(e)} as const;}
}
export function spoilPlacement(zones:readonly Zone[],footprint:Polygon){
 if(footprint.length<3||!footprint.every(finite))return {allowed:false,basis:"game rule",blocks:[],refusal:"Spoil footprint unavailable; placement held."} as const;
 const blocks=zones.filter(z=>z.rule==="22-spoil"&&z.shape.kind==="polygon"&&polygonD(z.shape.points,footprint)===0);
 return {allowed:blocks.length===0,basis:"game rule",blocks} as const;
}
export function ladleDispatch(m:ModelState,h:Hook){
 try{const zones=ladleZones(m,h);
 return {allowed:zones.every(z=>z.rule!=="24-wet"),basis:"game rule",zones} as const;}
 catch(e){return {allowed:false,basis:"game rule",zones:[],refusal:"Ladle route unknown; dispatch held.",detail:String(e)} as const;}
}
