import * as T from "three";
import {effect,registerSharedMaterials} from "./provenance";
import {MACHINE_SPECS,resolveParts,type MachineConfig} from "../machines/spec";
import {toMesh} from "../machines/mesh";
import {decode} from "../machines/yard/decode";
import {actions,pose,requireRig,cuts,radii,type Kind,type Controls} from "../machines/yard/motion";
import type {CrewState} from "../spine/contract";

type Bank=Record<Kind,[Uint8Array,Uint8Array]>;
let bank:Bank={} as Bank;
// The UI supplies the binary imports. Replay workers never bundle a renderer asset.
export function installYard(data:Bank){bank={...bank,...data}}
export function installYardPartial(data:Partial<Bank>){bank={...bank,...data}}
function read(t:Kind,lod:number){
 const {nodes,png}=decode(bank[t][lod]);
 const image=new Image(),map=new T.Texture(image);
 map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const url=URL.createObjectURL(new Blob([png.slice().buffer],{type:"image/png"}));
 image.src=url;
 const ready=image.decode().then(()=>{map.needsUpdate=true}).finally(()=>URL.revokeObjectURL(url));
 const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.46,metalness:.13});
 registerSharedMaterials(material);
 const parts=nodes.map(n=>{
   const g=new T.BufferGeometry();
   g.setAttribute("position",new T.BufferAttribute(n.positions,3));
   g.setAttribute("normal",new T.BufferAttribute(n.normals,3));
   g.setAttribute("uv",new T.BufferAttribute(n.uv,2,true));
   g.setAttribute("color",new T.BufferAttribute(n.color,4,true));
   g.setIndex(new T.BufferAttribute(n.indices,1));
   return {id:n.id,p:n.p,ops:actions(t,n.id,n.p),g};
 });
 return {parts,material,ready};
}
const resources=new Map<string,ReturnType<typeof read>>();
export function makeRig(t:Kind){
 requireRig(t);
 const root=new T.Group();root.name="yard-"+t;
 const levels=[0,1].map(lod=>{
   const key=t+lod;
   if(!resources.has(key))resources.set(key,read(t,lod));
   const src=resources.get(key)!;
   const group=new T.Group();root.add(group);
   const links=src.parts.map(({id,p,ops,g})=>{
     const mesh=effect(new T.Mesh(g,src.material),"machine-rig");
     mesh.name=id;mesh.matrixAutoUpdate=false;mesh.castShadow=mesh.receiveShadow=true;
     group.add(mesh);
     return {mesh,p,ops};
   });
   return {group,links,ready:src.ready};
 });
 function update(q:Controls,lod=0){
   levels[0].group.visible=!lod;levels[1].group.visible=!!lod;
   for(const {mesh,p,ops} of levels[lod].links){
     pose(mesh.matrix,p,ops,q);mesh.matrixWorldNeedsUpdate=true;
   }
 }
 update({});
 return {root,levels,update,ready:Promise.all(levels.map(l=>l.ready))};
}
const unit=(x:number)=>Math.min(1,Math.max(0,x));
function config(parts:MachineConfig){
 return {wide:Number(parts.brush==="wide"||parts.bucket==="wide"||parts.spreader==="40ft"),
   lift:Number(parts.mast==="raised"||parts.boom==="high")};
}
export function mountYard(g:T.Group,c:CrewState,team:number,initial?:MachineConfig){
 const t=c.def.type as Kind,spec=MACHINE_SPECS[t],rig=makeRig(t);
 g.add(rig.root);
 if(spec){
   const parts=resolveParts(spec,initial).filter(p=>/^(crew |beacon bar|ladder rack|cab guard)/.test(p.id));
   const extras=toMesh({...spec,parts,attachments:[]},{},{paint:team,trim:team,crewNumber:Number(c.id.slice(-1))});
   g.add(extras);
 }
 // Read only already resolved state. Service work can contract inside the old
 // clearance. Larger attachments appear only when the drive config changes.
 let previous=-1,turns=0;
 function sync(crew:CrewState,tick:number,lod:number,parts?:MachineConfig,target?:MachineConfig,u=0,foam=false){
   const q:Controls=config(parts??{}),mast=crew.def.mast;
   if(!parts&&mast)q.lift=unit((crew.mast-mast.loweredTop)/(mast.raisedTop-mast.loweredTop));
   if(target)q.wide-=unit(q.wide-config(target).wide)*u;
   if(previous>=0&&tick>previous)turns=(turns+(tick-previous)*crew.v/(120*Math.PI*radii[t]))%1;
   previous=tick;q.roll=(turns+1)%1;q.steer=unit(.5+(t==="reach"?-1:1)*crew.steer/(2*cuts[t]));
   const speed=unit(Math.abs(crew.v)/2400),steer=unit(Math.abs(crew.steer)/36);
   if(t==="flatbed"){q.stake=1;q.load=crew.carrying?1:0}
   if(t==="telehandler"){q.extend=q.lift;q.tilt=q.lift*.75;q.level=steer*.45}
   if(t==="reach"){q.extend=q.lift;q.lock=Number(crew.carrying);q.slew=steer*.6}
   if(t==="tender"){
     q.roofAim=foam?1:0;q.roofYaw=foam?0:steer*.2;q.bumperYaw=steer*.35;q.bumperAim=foam?.62:0;
     q.doorL=q.doorR=target?Math.sin(Math.PI*u):0;
   }
   if(t==="broom"){q.lift=1-speed;q.spin=tick%39/39;q.fan=tick%17/17;q.yaw=steer}
   if(t==="mixer"){q.drum=tick%480/480;q.fold=1}
   rig.update(q,lod);
 }
 g.userData.yard=sync;
 sync(c,0,0,initial);
}
export function worksMixer(group:T.Group){
 const rig=makeRig("mixer"),truck=rig.root;
 truck.name="works-moving-mixer";truck.visible=false;group.add(truck);
 return {truck,sync(time:number,stage:string,heading?:number){
   // T02's independent carrier travels through 180 degrees to stow. The
   // small truck-mounted joint stays inside the truck's own swept envelope.
   const discharge=/pour|arrived|deliver|receiver/i.test(stage);
   const stow=stage==="preparing"?unit(Math.abs(heading??0)/180):Number(!discharge);
   rig.update({drum:(time/8)%1,swing:1-stow,fold:stow});
 }};
}
