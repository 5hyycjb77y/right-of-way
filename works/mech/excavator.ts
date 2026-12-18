// Synthetic off-line game. The toy's declared planar geometry is the single rig source.
import type { Command, ModelState, PartTypeDefinition } from "../../../../moves-answer/packages/bim-kernel/src/index";
import { excavatorFixture } from "../../../../moves-answer/packages/bim-lint/src/geometry/pave-chain-templates";
import type { PaveChainRequest } from "../../../../moves-answer/packages/bim-lint/src/geometry/pave-chain";
import { checkPaveMove, type PaveMove } from "../../../../moves-answer/packages/bim-lint/src/move-pave";
import type { Pose, PlanarChain } from "../../../../moves-answer/packages/bim-lint/src/geometry/chain";
import type { MoveLink } from "../../../../moves-answer/packages/bim-lint/src/moves";
const fx=excavatorFixture();
/** Works' authored Civil TIN id; the D9 reference used a different standalone fixture id. */
export const DIG_TIN_ID="gs-worksdig" as const;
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
  const {[DIG_TIN_ID]:_earthworkTarget,...elements}=model.elements;
  return checkPaveMove({...model,elements},spec,links);
}
export function biteFootprint(at:readonly number[],x:number,y:number) {
 const p=fx.pieces.find(p=>p.id==="bucket")!, q=rigPoses(at).bucket!;
 const pts=p.points.map(pt=>r(mm(pt),q));
 const xs=pts.map(v=>v[0]), zs=pts.map(v=>v[1]);
 return {x:x+(Math.min(...xs)+Math.max(...xs))/2,y,length:Math.max(...xs)-Math.min(...xs),width:BITE_WIDTH_MM,maxDepth:Math.max(0,-Math.min(...zs))};
}
