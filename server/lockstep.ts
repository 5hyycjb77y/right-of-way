import {HostHighlights} from "../highlights/host";
import type {RoomGame} from "../net/game";
import {createLiveGame} from "../net/live";
import {DemoGame} from "../modes/demo-day/game";
import {signature} from "../net/signature";
import {assistance,compare,validHashes,reportTicks,lead,maxLead,type Keys,type Member,type Plan,type Tape,type Resync,type Transfer,type AwayReason} from "../net/protocol";
import {Seats} from "./seats";

// The timer owns the deadline. A first valid packet wins its slot. Late and
// duplicate packets never shift anyone's inputs into a different window.
export class Lockstep{
 readonly tape:Tape & {referee:string,resyncs:Resync[],transfers:Transfer[]};
 readonly race:RoomGame;
 readonly highlights=new HostHighlights();
 readonly seats:Seats;
 private pending=new Map<number,Map<number,Keys>>();
 private windows=new Map<number,Map<Member,string[]>>();
 private checked=0;
 private suspect=false;
 constructor(plan:Plan,readonly drivers:Member[],log:Member[]){
  this.race=plan.version==="row-demo/1"?new DemoGame(plan):createLiveGame(plan);
  if(drivers.length!==plan.seats.length||drivers.some((m,j)=>m.seat!==plan.seats[j]))throw Error("Roster differs from plan");
  this.tape={plan,log,frames:[],hashes:[],referee:signature(),resyncs:[],transfers:[]};
  this.seats=new Seats(drivers,this.tape.transfers);
 }
 get seq(){return this.tape.frames.length}
 checkpoint(){
  return {highlights:this.highlights.snapshot(),seq:this.seq,checked:this.checked,suspect:this.suspect,seats:this.seats.checkpoint(),
   pending:Array.from(this.pending,([seq,row])=>({seq,keys:[...row]})),
   windows:Array.from(this.windows,([end,w])=>({end,reports:Array.from(w,([m,h])=>({id:m.id,h}))}))};
 }
 restore(tape:Tape,checkpoint:ReturnType<Lockstep["checkpoint"]>,snapshot:{tick:number},from:number){
  if(tape.referee!==this.tape.referee||checkpoint.seq!==tape.frames.length||from>checkpoint.seq||
     tape.hashes.length!==3*checkpoint.seq||tape.reason)throw Error("Incompatible checkpoint");
  this.race.restore(snapshot);
  if(from&&this.race.fingerprint()!==tape.hashes[from*3-1])throw Error("Snapshot differs");
  for(let i=from;i<tape.frames.length;i++){
   const f=tape.frames[i];
   if(f.seq!==i||this.race.play(f).some((h,j)=>h!==tape.hashes[i*3+j]))throw Error("Recovery differs");
  }
  const {transfers,resyncs,...rest}=tape;
  Object.assign(this.tape,rest);
  this.tape.transfers.push(...transfers??[]);this.tape.resyncs.push(...resyncs??[]);
  this.highlights.restore(checkpoint.highlights);
  this.seats.restore(checkpoint.seats,this.tape.resyncs);
  this.checked=checkpoint.checked;this.suspect=checkpoint.suspect;
  for(const {seq,keys} of checkpoint.pending)this.pending.set(seq,new Map(keys));
  for(const {end,reports} of checkpoint.windows)
   this.windows.set(end,new Map(reports.map(({id,h})=>[this.drivers.find(m=>m.id===id)!,h])));
 }
 get ended(){return this.tape.reason!==undefined}
 get draining(){return this.suspect||this.seq*3>=this.tape.plan.limit||this.race.done&&this.seq*3%reportTicks===0}
 input(m:Member,seq:number,keys:Keys,onLate?:()=>void){
  if(this.ended||!this.seats.canInput(m,seq)||!Number.isSafeInteger(seq)||seq<0||seq>=this.seq+maxLead||
     !Array.isArray(keys)||keys.length!==3||!keys.every(this.race.validKey))return false;
  if(seq<this.seq){
   if(this.late(m,seq))onLate?.();
   return false;
  }
  let row=this.pending.get(seq);
  if(!row)this.pending.set(seq,row=new Map());
  if(row.has(m.seat))return false;
  this.seats.heard(m,this.seq);row.set(m.seat,keys);return true;
 }
 // Also used to restore a validated late receipt after a Worker restart.
 late(m:Member,seq:number){
  return !!(this.tape.frames[seq].idle&(1<<m.seat))&&this.seats.heardLate(m,this.seq,seq);
 }
 away(m:Member,reason:AwayReason){
  if(this.ended)return;
  this.seats.leave(m,this.seq,reason);
  for(const row of this.pending.values())row.delete(m.seat);
  this.settle();
 }
 resume(id:number,seat:number,token:string,sig:string){
  if(this.ended||this.draining||this.seq+lead>this.tape.plan.limit/3)return;
  return this.seats.resume(this.seq,id,seat,token,sig);
 }
 advance(){
  if(this.ended||this.draining)return;
  const seq=this.seq,row=this.pending.get(seq);
  if(this.tape.plan.version!=="row-gp/1")this.seats.beforeFrame(seq);
  let idle=0,bots=0;
  const keys=this.drivers.map((m,j):Keys=>{
   if(this.seats.isAway(m)){bots|=1<<m.seat;return [0,0,0]}
   const k=row?.get(m.seat);
   if(k)return k;
   idle|=1<<m.seat;
   // Look back at most 200 ms, stopping at handback. Only a real input
   // can start a hold. Never repeat a bot decision, order or tool action.
   for(let i=seq-1;i>=0&&i>=seq-4&&this.seats.owes(m,3*i+3);i--){
    const prior=this.tape.frames[i];
    if(prior.idle&(1<<m.seat))continue;
    const drive=prior.keys[j][2]&this.race.heldMask&15;
    return [drive,drive,drive];
   }
   return [0,0,0];
  });
  this.pending.delete(seq);
  const frame={seq,keys,idle};
  this.tape.hashes.push(...this.race.record(frame,bots));
  this.tape.frames.push(frame);
  this.highlights.sample(this.race);
  this.settle();
  if(this.seq*3-this.checked>=3*reportTicks)this.stop("missing hash report");
  return frame;
 }
 confirm(m:Member,tick:number,hash:string){
  if(this.ended||!Number.isSafeInteger(tick)||tick<1||tick>this.seq*3)return false;
  if(!this.seats.confirm(m,this.seq,tick,hash===this.tape.hashes[tick-1]?"confirmed":"mismatch"))return false;
  this.settle();return true;
 }
 report(m:Member,end:number,hashes:string[]){
  if(this.ended||!this.seats.owes(m,end)||!Number.isInteger(end)||end%reportTicks||
     end<=this.checked||end>this.seq*3||!validHashes(hashes))return false;
  let window=this.windows.get(end);
  if(!window)this.windows.set(end,window=new Map());
  if(window.has(m))return false;
  window.set(m,hashes);
  if(compare(end-reportTicks,this.tape.hashes,window,this.tape.referee))this.suspect=true;
  this.settle();return true;
 }
 // An absent driver owes no vote. Preserve reports already received,
 // including any conflict, without ever manufacturing a bot hash report.
 private settle(){
  while(this.checked+reportTicks<=this.seq*3){
   const next=this.checked+reportTicks,w=this.windows.get(next)??new Map<Member,string[]>();
   if(this.drivers.some(m=>this.seats.owes(m,next)&&!w.has(m)))break;
   this.windows.delete(next);
   const split=compare(this.checked,this.tape.hashes,w,this.tape.referee);
   if(split){this.tape.split=split;this.stop("desync");return}
   for(const [peer,values] of w){
    const offset=values.findIndex((h,i)=>h!==this.tape.hashes[this.checked+i]);
    if(offset<0||this.seats.isAway(peer))continue;
    const rule:Resync={rule:"resync",id:peer.id,seat:peer.seat,tick:this.checked+offset+1,
     signature:peer.signature,referee:this.tape.referee,confirmTick:this.seq*3,
     snapshotTick:Math.min(this.race.tick,Math.floor(this.seq*3/reportTicks)*reportTicks)};
    if(this.seats.expect(peer,rule,this.seq))this.tape.resyncs.push(rule);
   }
   this.checked=next;
  }
  if(this.draining&&this.checked===this.seq*3&&!this.seats.waiting)this.stop("finish");
 }
 drainTimeout(){
  this.seats.expire(this.seq,true);
  // No more frames run during the final 2.5 s drain. A blackout too
  // late for beforeFrame must not strand the other finishers. Never
  // waive an observed conflict or a missing report from an older window.
  const end=this.seq*3;
  if(!this.suspect&&this.tape.plan.version!=="row-gp/1"&&this.checked+reportTicks===end){
   for(const m of this.drivers)if(this.seats.owes(m,end)&&!this.windows.get(end)?.has(m))
    this.seats.leave(m,this.seq,"silent");
  }
  this.settle();
  if(!this.ended)this.stop("missing hash report");
 }
 stop(reason:string){
  if(this.ended)return;
  if(this.suspect&&!this.tape.split){
   for(const end of [...this.windows.keys()].sort((a,b)=>a-b)){
    const reports=this.windows.get(end)!;
    const split=compare(end-reportTicks,this.tape.hashes,reports,this.tape.referee);
    if(split){
     this.tape.split=split;
     this.tape.unreported=this.drivers.filter(m=>this.seats.owes(m,end)&&!reports.has(m));
     reason="desync";break;
    }
   }
  }
  Object.assign(this.tape,assistance(this.tape.plan.seats,this.tape.transfers,this.seq*3));
  this.tape.reason=reason;
 }
}
