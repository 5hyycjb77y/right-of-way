import * as T from "three";
import {effect,registerSharedMaterials} from "./provenance";
import {MACHINE_SPECS,resolveParts,type MachineConfig} from "../machines/spec";
import {toMesh} from "../machines/mesh";
import {decode} from "../machines/yard/decode";
import {actions,joints,pose,requireRig,cuts,radii,type Kind,type Controls,type V} from "../machines/yard/motion";
import type {CrewState} from "../spine/contract";

type BankEntry=[Uint8Array|undefined,Uint8Array|undefined];
type Bank=Record<Kind,[Uint8Array,Uint8Array]>;
const bank:Partial<Record<Kind,BankEntry>>={};
// The UI supplies the binary imports. Replay workers never bundle a renderer asset.
export function installYard(data:Bank){
 for(const [k,pair] of Object.entries(data) as [Kind,[Uint8Array,Uint8Array]][])bank[k]=[pair[0],pair[1]];
}
export function installYardPartial(data:Partial<Bank>){
 for(const [k,pair] of Object.entries(data) as [Kind,[Uint8Array,Uint8Array]][]){
  const prev=bank[k]??[undefined,undefined];
  bank[k]=[pair[0]??prev[0],pair[1]??prev[1]];
 }
}
export function installYardLod(kind:Kind,lod:0|1,bytes:Uint8Array){
 const prev=bank[kind]??[undefined,undefined];
 prev[lod]=bytes;
 bank[kind]=prev;
}
export function hasYardLod(kind:Kind,lod:0|1):boolean{return Boolean(bank[kind]?.[lod])}
function read(t:Kind,lod:0|1){
 const bytes=bank[t]?.[lod];
 if(!bytes)throw Error(`Yard rig ${t} LOD${lod} is not installed`);
 const {nodes,png}=decode(bytes);
 const image=new Image(),map=new T.Texture(image);
 map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const url=URL.createObjectURL(new Blob([png.slice().buffer],{type:"image/png"}));
 image.src=url;
 let loaded=false;
 const ready=image.decode().then(()=>{loaded=true;map.needsUpdate=true}).finally(()=>URL.revokeObjectURL(url));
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
 return {parts,material,ready,isLoaded:()=>loaded};
}
const resources=new Map<string,ReturnType<typeof read>>();
type RigLink={mesh:T.Mesh;p:V;ops:ReturnType<typeof actions>};
type LevelEntry={group:T.Group;links:RigLink[];ready:Promise<void>;isLoaded:()=>boolean;populated:boolean};
export function makeRig(t:Kind){
 requireRig(t);
 const root=new T.Group();root.name="yard-"+t;
 const levels:[LevelEntry,LevelEntry]=[0,1].map(()=>{
   const group=new T.Group();group.visible=false;root.add(group);
   return {group,links:[] as RigLink[],ready:Promise.resolve(),isLoaded:()=>false,populated:false};
 }) as [LevelEntry,LevelEntry];
 function ensureLevel(lod:0|1):LevelEntry{
   const entry=levels[lod];
   if(entry.populated||!bank[t]?.[lod])return entry;
   const key=t+lod;
   if(!resources.has(key))resources.set(key,read(t,lod));
   const src=resources.get(key)!;
   for(const {id,p,ops,g} of src.parts){
     const mesh=effect(new T.Mesh(g,src.material),"machine-rig");
     mesh.name=id;mesh.matrixAutoUpdate=false;mesh.castShadow=mesh.receiveShadow=true;
     entry.group.add(mesh);
     entry.links.push({mesh,p,ops});
   }
   entry.ready=src.ready;
   entry.isLoaded=src.isLoaded;
   entry.populated=true;
   return entry;
 }
 ensureLevel(0);
 ensureLevel(1);
 if(!levels[0].populated&&!levels[1].populated)throw Error(`Yard rig ${t} has no installed LOD`);
 function update(q:Controls,lod=0){
   const want:0|1=lod?1:0;
   if(want===0&&!levels[0].populated&&bank[t]?.[0])ensureLevel(0);
   if(want===1&&!levels[1].populated&&bank[t]?.[1])ensureLevel(1);
   // Keep LOD1 visible while newly streamed LOD0 finishes PNG decode so there is zero untextured flash.
   const use:0|1=want===0
     ?(levels[0].populated&&(levels[0].isLoaded()||!levels[1].populated)?0:1)
     :(levels[1].populated?1:0);
   const active=levels[use];
   levels[0].group.visible=use===0&&levels[0].populated;
   levels[1].group.visible=use===1&&levels[1].populated;
   for(const {mesh,p,ops} of active.links){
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
function crewNumberFor(c:CrewState,seatNumber?:number|null){
 if(seatNumber===null)return undefined;
 if(seatNumber!==undefined)return seatNumber;
 const trailing=/(\d+)$/.exec(c.id);
 if(trailing)return Number(trailing[1]);
 return Number.isInteger(c.team)&&c.team>=0&&c.team<99?c.team+1:undefined;
}
export function mountYard(g:T.Group,c:CrewState,team:number,initial?:MachineConfig,seatNumber?:number|null){
 const t=c.def.type as Kind,spec=MACHINE_SPECS[t],rig=makeRig(t);
 g.add(rig.root);
 if(spec){
   const baseParts=resolveParts(spec,initial).filter(p=>/^(crew |beacon bar|ladder rack|cab guard)/.test(p.id));
   const parts=seatNumber===null?baseParts.filter(p=>!p.stencil&&!p.id.startsWith("crew ")):baseParts;
   if(parts.length){
     const crewNumber=parts.some(p=>p.stencil)?crewNumberFor(c,seatNumber):undefined;
     const extras=toMesh({...spec,parts,attachments:[]},{},{paint:team,trim:team,...(crewNumber!==undefined?{crewNumber}:{})});
     g.add(extras);
   }
 }
 // Read only already resolved state. Service work can contract inside the old
 // clearance. Larger attachments appear only when the drive config changes.
 let previous=-1,turns=0;
 function sync(crew:CrewState,tick:number,lod:number,parts?:MachineConfig,target?:MachineConfig,u=0,foam=false,own?:Controls){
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
   // In Free drive the driver works these. The brush, the blower and the drum are switches, and the stakes and the chute rest at the far end.
   if(own){
     for(const k in own)if(k in q||k in joints[t])q[k]=own[k];
     if(t==="broom"){q.spin=own.spin?tick%39/39:0;q.fan=own.fan?tick%17/17:0;q.yaw=own.yaw||0;q.lift=own.spin?0:1}
     if(t==="mixer"){q.drum=own.drum?tick%480/480:0;q.fold=1-(own.fold||0)}
     if(t==="flatbed")q.stake=1-(own.stake||0);
     if(t==="telehandler"){q.tilt=own.tilt||0;q.level=own.level||0}
     if(t==="reach"){q.slew=own.slew||0;q.lock=own.lock||0}
     if(t==="tender")for(const k of ["roofYaw","roofAim","bumperYaw","bumperAim"])q[k]=own[k]||0;
   }
   rig.update(q,lod);
 }
 g.userData.yard=sync;
 g.userData.yardReady=rig.ready;
 sync(c,0,0,initial);
}
export function worksMixer(group:T.Group){
 const truck=new T.Group();
 truck.name="works-moving-mixer";truck.visible=false;group.add(truck);
 let rig:ReturnType<typeof makeRig>|undefined;
 return {truck,sync(time:number,stage:string,heading?:number){
   if(!rig){
     if(!hasYardLod("mixer",1)&&!hasYardLod("mixer",0))return;
     rig=makeRig("mixer");
     truck.add(rig.root);
   }
   // T02's independent carrier travels through 180 degrees to stow. The
   // small truck-mounted joint stays inside the truck's own swept envelope.
   const discharge=/pour|arrived|deliver|receiver/i.test(stage);
   const stow=stage==="preparing"?unit(Math.abs(heading??0)/180):Number(!discharge);
   rig.update({drum:(time/8)%1,swing:1-stow,fold:stow});
 }};
}
