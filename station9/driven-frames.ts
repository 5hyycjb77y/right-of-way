// Units at this boundary are metres and degrees. The simulation provides
// actuator commands. Mutiny resolves every frame and every attached point.
import {tierPoseAt} from "../../../moves-answer/packages/bim-lint/src/geometry/tier-pave";
import {tierProblem,type TierBody,type TierDrive,type TierDriver,type TierFixture,type TierJoint,type TierRequirement} from "../../../moves-answer/packages/bim-lint/src/geometry/tier-pave-witness";
import {atan2} from "../spine/deterministic-math";
import type {Machine,Box} from "../works-xl/machine";

export type Shape=Parameters<Box>;
export type Vec=readonly [number,number,number];
type Pose=NonNullable<ReturnType<typeof tierPoseAt>>;
type Reader=(p:Pose)=>number;
type Range=readonly [number,number];
type Update=(shapes:Shape[],pose:Pose,tick:number)=>void;
export const zero:Vec=[0,0,0];
export const direct=(driver:number,factor=1):TierDrive=>({kind:"direct",driver,factor});
export const rad=Math.PI/180;

export class DrivenFrames {
 readonly skin:Shape[]=[];
 readonly drivers:TierDriver[]=[];
 readonly joints:TierJoint[]=[];
 readonly markers:TierBody[]=[];
 readonly limits:TierRequirement[]=[];
 private readonly commands:((tick:number)=>number)[]=[];
 private readonly updates:Update[]=[];
 private readonly axes=new Map<string,Reader>();
 constructor(readonly machine:Machine){
  // Capture the existing mesh order, dimensions and finishes once. No race
  // clock or animated race coordinates are sampled during driving or restore.
  machine.move!((...p)=>{this.skin.push(p)},0);
 }
 input(id:string,unit:TierDriver["unit"],range:Range,read:(tick:number)=>number){
  this.commands.push(read);return this.drivers.push({id,unit,range})-1;
 }
 joint(id:string,kind:TierJoint["kind"],axis:TierJoint["axis"],at:Vec,terms:TierDrive[],limits:Range,parent=-1,offset=0){
  const frame=this.joints.push({id,parent,at,kind,axis,terms,offset})-1;
  // Engineering travel limits include 0.1 micrometre / 1e-7 degree for
  // outward interval rounding. They are not contact tolerances.
  const measure={kind:"joint" as const,frame};
  this.limits.push({id:id+" low",measure,relation:">=",limit:limits[0]-1e-7},
   {id:id+" high",measure,relation:"<=",limit:limits[1]+1e-7});
  return frame;
 }
 mark(frame:number,center:Vec){
  // Measurement targets, not substitutes for the game contact solids.
  return this.markers.push({id:"mark-"+this.markers.length,frame,center,half:[.001,.001,.001]})-1;
 }
 angle(frame:number,plane:"xy"|"xz"|"yz"="xy"):Reader{
  const key=frame+plane,prior=this.axes.get(key);if(prior)return prior;
  const i=plane==="yz"?1:0,j=plane==="xy"?1:2;
  const mark=this.mark(frame,i?[0,1,0]:[1,0,0]);
  const read=(p:Pose)=>{
   const a=p.origins[frame],b=p.centres[mark];return atan2(b[j]-a[j],b[i]-a[i]);
  };
  this.axes.set(key,read);return read;
 }
 place(i:number,frame:number,point:Vec,yaw?:Reader,pitch?:Reader){
  if(!this.skin[i])throw Error(this.machine.id+" lost part "+i);
  const k=this.mark(frame,point);
  this.after((shapes,p)=>{
   const b=shapes[i],[x,y,z]=p.centres[k];
   b[0]=x;b[1]=y;b[2]=z;
   if(yaw)b[7]=yaw(p);
   if(pitch)b[8]=pitch(p);
  });
 }
 after(fn:Update){this.updates.push(fn)}
 finish(){
  const fixture:TierFixture={drivers:this.drivers,joints:this.joints,bodies:this.markers,requirements:this.limits,obstacles:[],maxDepth:8,maxLeaves:128};
  const problem=tierProblem(fixture);
  if(problem)throw Error(this.machine.id+" invalid motion fixture: "+problem);
  const inputs=(tick:number)=>this.commands.map(c=>c(tick));
  const sample=(tick:number,values=inputs(tick))=>{
   const p=tierPoseAt(fixture,values);
   if(!p)throw Error(this.machine.id+" refused actuator input at "+tick);
   const shapes=this.skin.map(b=>b.slice() as Shape);
   for(const update of this.updates)update(shapes,p,tick);
   return shapes;
  };
  return {fixture,inputs,sample};
 }
}
export type DrivenStation=ReturnType<DrivenFrames["finish"]>;
