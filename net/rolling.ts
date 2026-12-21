import {Driven,Input} from "../royale/driven";
import {R} from "../royale/rules";
import {encode,decode} from "../spine/history";
import {wheelRolling,isRolling,pacedRollingVersion,toyboxRolling,validatePlan,type Frame,type Plan,type RollingPlan} from "./protocol";
import type {RoomGame} from "./game";

export const rollingLimit=R.end*R.driven.hz;
const orders=[Input.Left,Input.Right,Input.Cab,Input.Safe];
const valid=(k:number)=>Number.isInteger(k)&&k>=0&&k<=63;
type Choice={wave:number,pick:number,service:boolean};
type State={decisions?:[number,Choice][],tick:number,version:RollingPlan["version"],body:string,lanes:ReturnType<Driven["laneOrder"]>};

export class Rolling implements RoomGame{
 readonly plan:RollingPlan;
 readonly match:Driven;
 readonly heldMask:number;
 readonly validKey:(k:number)=>boolean;
 private readonly order:number[];
 constructor(plan:Plan){
  validatePlan(plan);
  if(!isRolling(plan)||plan.limit!==rollingLimit)throw Error("Incompatible Rolling plan");
  const wheel=plan.version===wheelRolling;
  this.heldMask=wheel?15:3;
  this.validKey=wheel?(k=>Number.isInteger(k)&&k>=0&&k<=255&&((k&192)!==192)):valid;
  const bots=wheel||plan.version===pacedRollingVersion||plan.version===toyboxRolling?plan.rules.bots:undefined;
  const toys=wheel||plan.version===toyboxRolling?plan.rules.toys:undefined;
  this.plan=plan;this.match=new Driven(plan.seed,plan.seats.slice(),true,bots,toys);
  if(wheel)this.match.enableWheel();
  this.order=plan.seats.map((_,j)=>j).sort((a,b)=>plan.seats[a]-plan.seats[b]);
 }
 get tick(){return this.match.frame}
 get done(){return this.match.finished}
 fingerprint(){return this.match.hash()}
 snapshot():State{
  // JSON alone would turn an unbanked crew's infinite last time into null.
  return {...(this.match.physical?{decisions:[...this.decisions]}:{}),version:this.plan.version,tick:this.tick,body:JSON.stringify(this.match,encode),lanes:this.match.laneOrder()};
 }
 restore(s:State){
  if(s.version!==this.plan.version)throw Error("Wrong snapshot mode");
  const state:Driven=JSON.parse(s.body,decode);
  if(state.seed!==this.plan.seed||state.frame!==s.tick||state.seats.join()!==this.plan.seats.join())
   throw Error("Wrong Rolling snapshot");
  this.decisions=new Map(s.decisions??[]);Object.assign(this.match,state);
  this.match.restoreLanes(s.lanes);
  if(this.plan.version===wheelRolling)this.match.enableWheel();
 }
 // Consult Driven.plan on a scratch crew with the native AI's perspective.
 // The real match keeps its original seats, reaction times and collision rules.
 private decisions=new Map<number,Choice>();
 private bot(i:number){
  const m=this.match,c=m.crews[i];
  if(c.ko)return 0;
  const car=m.wheelFor(i);
  if(c.job||c.done)return car?car.pilot(c):Input.Gas;
  let target=this.decisions.get(i);
  if(!target||target.wave!==m.wave){
   const planner:Driven=Object.create(m);
   planner.seats=[];planner.coast=m.coast.slice();
   const copy={...c,depot:-1,detour:false};
   planner.plan(copy);
   target={wave:m.wave,pick:copy.pick,service:copy.detour||copy.renew};
   this.decisions.set(i,target);
  }
  let key=car?car.pilot(c):Input.Gas;
  if(c.pick!==target.pick&&c.offers.length){
   key|=c.pick<c.offers.length&&(c.pick+c.offers.length-1)%c.offers.length===target.pick?(m.physical?64:Input.Left):(m.physical?128:Input.Right);
  }
  if(target.service!==(c.detour||c.renew)&&(m.eligible(c)||m.t<R.driven.stockWindow&&!c.checked))key|=Input.Cab;
  return key;
 }
 // Count accepted orders including Cab toy actions. The log is already
 // part of snapshots, so catch-up needs no independent counter.
 private allowed(i:number){
  const cap="rules" in this.plan?this.plan.rules.orders:undefined;
  if(cap===undefined)return true;
  const m=this.match;
  let used=0;
  for(let k=m.log.length-1;k>=0;k--){
   const row=m.log[k];
   if(row.wave===m.wave+1&&row.i===i&&
      (row.action==="order"||row.action==="reposition"||row.action==="toy")&&++used>=cap)return false;
  }
  return true;
 }
 play(frame:Frame){return this.record(frame,0)}
 record(frame:Frame,mask:number){
  if(frame.seq*3!==this.tick||frame.keys.length!==this.plan.seats.length||
    !frame.keys.every(k=>k.length===3&&k.every(this.validKey)))throw Error("Invalid Rolling frame");
  return [0,1,2].map(n=>this.playTick(frame,n,mask));
 }
 // Diagnostic replay and live rooms must consume identical steering and order bits.
 playTick(frame:Frame,n:number,mask=0){
   if(frame.seq*3+n!==this.tick||n<0||n>2||!Number.isInteger(n))throw Error("Invalid Rolling tick");
   for(const j of this.order){
    const i=this.plan.seats[j];
    if(mask&(1<<i))frame.keys[j][n]=this.bot(i);
    else this.decisions.delete(i);
    for(const bit of orders)if(frame.keys[j][n]&(this.match.physical&&bit<16?bit<<4:bit)&&this.allowed(i))this.match.order(i,bit);
   }
   this.match.tick(frame.keys.map(keys=>keys[n]&this.heldMask));
   return this.fingerprint();
 }
}
