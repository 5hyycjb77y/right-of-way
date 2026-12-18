// Synthetic off-line game. The toy's declared planar geometry is the single rig source.
import type { Command, ModelState, PartTypeDefinition, Wall, Opening } from "../../../moves-answer/packages/bim-kernel/src/index";
import { excavatorFixture } from "../../../moves-answer/packages/bim-lint/src/geometry/pave-chain-templates";
import type { PaveChainRequest } from "../../../moves-answer/packages/bim-lint/src/geometry/pave-chain";
import { checkPaveMove, type PaveMove } from "../../../moves-answer/packages/bim-lint/src/move-pave";
import type { Pose, PlanarChain } from "../../../moves-answer/packages/bim-lint/src/geometry/chain";
import type { MoveLink } from "../../../moves-answer/packages/bim-lint/src/moves";
import { withoutRemoteAnnex } from "../annex-local";
const fx=excavatorFixture();
export const DIG_ENVELOPE: PaveChainRequest=[[0,20],[-120,-90],[-40,20]];
export const LINE_ENVELOPE: PaveChainRequest=[[40,60],[-70,-35],[0,60]];
type Pt=readonly [number,number];
const mm=([x,y]:Pt):Pt=>[x*1000,y*1000];
const r=(p:Pt,q:Pose):Pt=>{
 const a=q.deg*Math.PI/180;
 return [q.x+Math.cos(a)*p[0]-Math.sin(a)*p[1],q.y+Math.sin(a)*p[0]+Math.cos(a)*p[1]];
};
export function rigPoses(q:readonly number[]):Record<string,Pose>{
 const poses:Pose[]=[];
 for(const [i,j] of fx.joints.entries()){
   const parent=j.parent<0? {x:0,y:0,deg:0}:poses[j.parent]!;
   const [x,y]=r(mm(j.at),parent);
   poses.push({x,y,deg:parent.deg+q[i]!});
 }
 return Object.fromEntries(fx.joints.map((j,i)=>[j.id,poses[i]!]));
}
export const BITE_WIDTH_MM=900; // Game bucket thickness perpendicular to the published toy profile.
const armIds=Object.fromEntries(fx.joints.map(j=>[j.id,`d9-arm-${j.id}`]));
export function excavatorSpec(request:PaveChainRequest, at:readonly number[], x:number,y:number,budget=256):PaveMove {
  if(request.length!==3||at.length!==3||request.some(([a,b],i)=>![a,b,at[i]].every(Number.isFinite)||
    !(a<b)||at[i]!<a||at[i]!>b)) throw new RangeError("Invalid synthetic rig envelope.");
  const links:PlanarChain["links"]=[{id:"chassis"},...fx.pieces.map(p=>({id:p.id,corners:p.points.map(mm)}))];
  const joints:PlanarChain["joints"]=fx.joints.map(j=>({id:j.id,kind:"R",a:j.parent<0?"chassis":fx.joints[j.parent]!.id,b:j.id,at:{a:mm(j.at),b:[0,0]},stops:{min:j.range[0],max:j.range[1]}}));
  return {kind:"pave",chain:{ ground:"chassis",links,joints,driver:fx.joints[0]!.id,drivers:fx.joints.map((j,i)=>({joint:j.id,from:request[i]![0],to:request[i]![1]}))},
    frame:{originMm:[x,y,0],plane:"xz"},links:armIds,start:rigPoses(at),at:at.map((q,i)=>(q-request[i]![0])/(request[i]![1]-request[i]![0])),grid:1,minWidth:1/16,budget};
}
type Primitive=PartTypeDefinition["geometry"][number];
const place=(partId:string,levelId:string,x:number,y:number,mark:string,geometry:Primitive[], side=false):Command=>({
 type:"place_part",partId,typeId:`${partId}-type`,levelId,position:{x,y},mark,
 ...(side?{mount:"on_side" as const,rotationDeg:90}:{}),
 partType:{ familyName:"Dig yard",typeName:mark,category:"mechanical_equipment",typeParams:[],typeValues:{},instanceParams:[],
  connectors:[],geometry,symbol:[{kind:"rect",center:[0,0],size:[200,200]}],tagFields:[],source:{kind:"builtin",libraryVersion:"d9-game"}}
});
// (local X,Y,Z) -> after on_side and +90° turn: (-Y,-Z,X).
const profile=(points:Pt[],w:number):Primitive=>({kind:"extrusion",profile:points.map(([x,z])=>[z,-x]),z:-w/2,height:w});
const box=(center:[number,number,number],size:[number,number,number]):Primitive=>({kind:"box",center,size});
/** Use marker-aligned real solids. Parked rig parts must be regenerated for a different start pose. */
export function excavatorParts(level:string,x:number,y:number,at:readonly number[], includeLine=true):Command[] {
 const poses=rigPoses(at);
 const arm=fx.pieces.map(p=>place(armIds[p.id]!,level,x,y,p.id,[profile(p.points.map(q=>r(mm(q),poses[p.id]!)),BITE_WIDTH_MM)],true));
 const polys=fx.obstacles.flatMap(o=>o.kind==="polygon"?[place(`d9-${o.id}`,level,x,y,o.id,[profile(o.points.map(mm),2500)],true)]:[]);
 const o=fx.obstacles.find(el=>el.kind==="circle")!;
 // Use a conservative 24-gon around the declared circle. The native reader treats the prism as outer, not an exact hit.
 const line=o.kind==="circle"?place("d9-power-line-envelope",level,x,y,"Toy power-line keep-out",[profile(Array.from({length:24},(_,i)=>{
   const a=(i+.5)*Math.PI/12, rr=o.radius/Math.cos(Math.PI/24);
   return mm([o.center[0]+rr*Math.cos(a),o.center[1]+rr*Math.sin(a)]);
 }),10000)],true):undefined;
 return [...arm,...polys,...(line&&includeLine?[line]:[])];
}
/** Native pipe element is a routing command; pinned Moves can only treat its round body as outer. */
export function toyUtility(levelId:string,x:number,y:number,z:number):Command{
 return {type:"route_run",idPrefix:"d9-utility",levelId,domain:"pipe",size:{shape:"pipe",nominalMm:50.8,material:"copper"},elevationMm:z,system:{id:"d9-water",kind:"domestic_cold_water",name:"Toy water service"},points:[{x,y:y-1800},{x,y:y+1800}]};
}
export function exactGameBlock(level:string,x:number,y:number,z:number):Command {
 return place("d9-clearance-control",level,x,y,"Exact synthetic cube",[box([0,0,z],[600,600,600])]);
}
export function nativeDig(model:ModelState, spec:PaveMove, links:readonly MoveLink[]) {
  // The bucket can enter the soft TIN (earthwork target); all other model obstacles stay in scope.
  const footprint=digSweepFootprint(spec);
  let local=withoutRemoteAnnex(model,spec.frame.originMm[0]+21000);
  if(footprint){
    const elements={...local.elements};
    for(const [id,raw] of Object.entries(elements)){
      if(raw.kind!=="opening"||raw.openingType!=="window")continue;
      const opening=raw as Opening,host=elements[opening.hostId];
      if(host?.kind!=="wall")continue;
      const bound=hostWallBound(host,opening);
      if(bound&&disjoint2(bound,footprint))delete elements[id];
    }
    local={...local,elements};
  }
  // The grade is an intentionally soft work target. Every other local record,
  // including unresolved geometry, remains in the native checker.
  const {["d9-yard-grade"]:_earthworkTarget,...elements}=local.elements;
  return checkPaveMove({...local,elements},spec,links);
}
type Box2={minX:number;maxX:number;minY:number;maxY:number};
function digSweepFootprint(spec:PaveMove):Box2|null{
  if(spec.frame.plane!=="xz")return null;
  const origins=new Map<string,number>([[spec.chain.ground,0]]),links=new Map(spec.chain.links.map(x=>[x.id,x]));
  let left=spec.chain.joints.length,reach=0;
  while(left>0){
    let progressed=false;
    for(const joint of spec.chain.joints){
      if(joint.kind!=="R"||origins.has(joint.b))continue;
      const parent=origins.get(joint.a);if(parent===undefined)continue;
      const a=joint.at.a,b=joint.at.b,link=links.get(joint.b);
      if(!link?.corners?.length||![...a,...b,...link.corners.flat()].every(Number.isFinite))return null;
      const origin=parent+Math.hypot(...a)+Math.hypot(...b);
      origins.set(joint.b,origin);
      reach=Math.max(reach,origin+Math.max(...link.corners.map(p=>Math.hypot(...p))));
      left--;progressed=true;
    }
    if(!progressed)return null;
  }
  if(!Number.isFinite(reach))return null;
  const [x,y]=spec.frame.originMm,margin=2;
  return {minX:x-reach-margin,maxX:x+reach+margin,minY:y-BITE_WIDTH_MM/2-margin,maxY:y+BITE_WIDTH_MM/2+margin};
}
function hostWallBound(host:Wall,opening:Opening):Box2|null{
  const nums=[host.start.x,host.start.y,host.end.x,host.end.y,host.thickness,host.height,
    opening.offset,opening.width,opening.height,opening.position.x,opening.position.y];
  if(!nums.every(Number.isFinite)||host.thickness<=0||host.height<=0||opening.width<=0||opening.height<=0)return null;
  const dx=host.end.x-host.start.x,dy=host.end.y-host.start.y,length=Math.hypot(dx,dy);
  if(!(length>0)||opening.offset-opening.width/2<0||opening.offset+opening.width/2>length)return null;
  const px=host.start.x+dx*opening.offset/length,py=host.start.y+dy*opening.offset/length;
  if(Math.hypot(px-opening.position.x,py-opening.position.y)>1)return null;
  const sill=Number(opening.values?.["opening.sill_mm"]??0);
  if(!Number.isFinite(sill)||sill<0||sill+opening.height>host.height)return null;
  // The hosted window fill is in its wall's reveal. Keep an extra 500 mm for
  // its frame while proving plan separation.
  const pad=host.thickness/2+500;
  return {minX:Math.min(host.start.x,host.end.x)-pad,maxX:Math.max(host.start.x,host.end.x)+pad,
    minY:Math.min(host.start.y,host.end.y)-pad,maxY:Math.max(host.start.y,host.end.y)+pad};
}
function disjoint2(a:Box2,b:Box2):boolean{
  return a.maxX<b.minX||b.maxX<a.minX||a.maxY<b.minY||b.maxY<a.minY;
}
export function biteFootprint(at:readonly number[],x:number,y:number) {
 const p=fx.pieces.find(p=>p.id==="bucket")!, q=rigPoses(at).bucket!;
 const pts=p.points.map(pt=>r(mm(pt),q));
 const xs=pts.map(v=>v[0]), zs=pts.map(v=>v[1]);
 return {x:x+(Math.min(...xs)+Math.max(...xs))/2,y,length:Math.max(...xs)-Math.min(...xs),width:BITE_WIDTH_MM,maxDepth:Math.max(0,-Math.min(...zs))};
}
