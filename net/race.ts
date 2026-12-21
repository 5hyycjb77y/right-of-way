import {Race,type Runner} from "../prix/race";
import {survey,type Survey} from "../prix/course";
import {paddock,type Shop} from "../prix/pit";
import type {GpToyboxSnapshot} from "../toybox/gp";
import {wheelGP,isRolling,pacedVersion,toyboxVersion,propsVersion,validatePlan,validKey,type Frame,type Plan} from "./protocol";

let course:Survey|undefined;
// Reference preparation for replay and diagnostic clients.
export function prepareGrid(){paddock(course??=survey(false))}
// Race.step has one keyboard and calls bot(r) separately for each other rig.
// Use that per-rig seam for *every* seat so all have identical rule treatment.
// Fixed rigs for this event. No cab swaps, pit builds, items or cup writes.
export class Grid extends Race{
 readonly heldMask=15;
 readonly validKey=validKey;
 private controls=new Map<number,number>();
 private recording?:{frame:Frame,mask:number,index:number};
 constructor(readonly plan:Plan,fit:Survey=course??=survey(false),shop?:Shop){
  // row-gp/1 is these exact rules. Pass them explicitly so a later change to
  // a Race default can never replay an old room tape differently.
  validatePlan(plan);
  if(isRolling(plan)||plan.version==="row-xl/2")throw Error("Incompatible GP plan");
  const wheel=plan.version===wheelGP;
  const pack=wheel||plan.version===toyboxVersion||plan.version===propsVersion;
  const bots=plan.version===pacedVersion||pack?plan.rules.bots:undefined;
  const toys=pack?plan.rules.toys:undefined;
  const flag=plan.version===pacedVersion||pack?plan.rules.flag:undefined;
  const props=plan.version===propsVersion||wheel&&toys==="toybox-1"?"props-1":undefined;
  super({wheel,stagger:wheel,seed:plan.seed,human:false,pick:"flatbed",round:1,bots,toys,flag,props},fit,"",plan.version==="row-gp/1"?"last-gate":plan.rules.items,plan.seats,shop);
 }
 override wantsPit(){return false}
 override bot(r:Runner){
  const rec=this.recording;
  if(rec&&(rec.mask&(1<<r.i))){
   const key=super.bot(r);
   rec.frame.keys[this.plan.seats.indexOf(r.i)][rec.index]=key;
   return key;
  }
  return this.controls.get(r.i)??super.bot(r);
 }
 // Referee only. Capture the native bot's exact per-tick decisions in the
 // same keys as an ordinary driver. Clients and replays never rerun that bot.
 record(frame:Frame,mask:number){
  this.recording={frame,mask,index:0};
  try{return this.play(frame)}finally{this.recording=undefined}
 }
 driveLocal(keys:number[]){
  if(keys.length!==this.plan.seats.length||!keys.every(this.validKey))throw Error("Invalid local controls");
  this.plan.seats.forEach((s,j)=>this.controls.set(s,keys[j]));
  this.step();this.sync();
 }
 play(frame:Frame){
  if(frame.seq*3!==this.tick&&!this.done)throw Error("Gap in match tape");
  const hashes:string[]=[];
  for(let i=0;i<3;i++){
   if(this.recording)this.recording.index=i;
   this.driveLocal(frame.keys.map(k=>k[i]));hashes.push(this.fingerprint());
  }
  return hashes;
 }
 // The seeded survey, machines and proofs are immutable. Only event count
 // influences fingerprint(), and no race decisions read past events.
 snapshot(){
  const axles=this.wheels.size?this.runners.map(r=>({pose:{...r.c.pose},steer:r.c.steer,gate:this.wheels.get(r.i)!.lastGate})):undefined;
  return {...(axles?{axles}:{}),tick:this.tick,done:this.done,events:this.events.length,next:this.nextEntry,
   signals:this.signals.map(s=>({...s})),runners:this.runners.map(r=>
    Object.fromEntries(Object.entries(r).filter(([,v])=>typeof v!=="object"))),
   ...(this.props?{props:this.props.snapshot()}:{}),...(this.toybox?{toybox:this.toybox.snapshot()}:{})};
 }
 restore(s:ReturnType<Grid["snapshot"]>&{toybox?:GpToyboxSnapshot}){
  if(!("runners" in s))throw Error("Wrong GP snapshot");
  if(this.wheels.size?(!s.axles||s.axles.length!==this.runners.length):!!s.axles)throw Error("Wrong GP handling revision");
  if(!!this.props!==!!s.props)throw Error("Wrong GP prop revision");
  if(this.props&&s.props)this.props.restore(s.props);
  this.tick=s.tick;this.done=s.done;this.events.length=s.events;this.nextEntry=s.next;
  this.signals=s.signals.map(x=>({...x}));
  s.runners.forEach((r,i)=>Object.assign(this.runners[i],r));
  s.axles?.forEach((a,i)=>{
   const r=this.runners[i];r.c.pose={...a.pose};r.c.steer=a.steer;this.wheels.get(i)!.lastGate=a.gate;
  });
  if(this.toybox&&s.toybox)this.toybox.restore(s.toybox);
  this.sync();
 }
}
