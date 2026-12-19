import {lead,reportTicks,interval,type Member,type Transfer,type Resync,type AwayReason} from "../net/protocol";

// A seat remains reserved for the race. A returning driver can prime the
// queue, but the bot owns every tick up to the announced handback.
export class Seats{
 private away=new Map<Member,AwayReason>();
 private handbacks=new Map<Member,number>();
 private liveSince=new Map<Member,number>();
 private lastHeard=new Map<Member,number>();
 private lastLate=new Map<Member,number>();
 private failures=new Map<Member,number[]>();
 private pending=new Map<Member,Resync>();
 private grants=new Map<Member,string>();
 constructor(readonly drivers:Member[],readonly changes:Transfer[]){
  for(const m of drivers)this.liveSince.set(m,0);
 }
 issue(m:Member){
  if(!this.liveSince.has(m))return;
  const token=crypto.randomUUID();this.grants.set(m,token);return token;
 }
 isAway(m:Member){return this.away.has(m)}
 // Only stored in the room's private checkpoint. Identity-keyed Maps must
 // rebind to the restored roster, including pending repair references.
 checkpoint(){
  return this.drivers.map(m=>({away:this.away.get(m),at:this.handbacks.get(m),
   live:this.liveSince.get(m),heard:this.lastHeard.get(m),late:this.lastLate.get(m),failures:this.failures.get(m),
   repair:this.pending.get(m)?.confirmTick,grant:this.grants.get(m)}));
 }
 restore(rows:ReturnType<Seats["checkpoint"]>,repairs:Resync[]){
  this.liveSince.clear();
  rows.forEach((r,i)=>{
   const m=this.drivers[i];
   if(r.away)this.away.set(m,r.away);
   if(r.at!==undefined)this.handbacks.set(m,r.at);
   if(r.live!==undefined)this.liveSince.set(m,r.live);
   if(r.heard!==undefined)this.lastHeard.set(m,r.heard);
   if(r.late!==undefined)this.lastLate.set(m,r.late);
   if(r.failures)this.failures.set(m,r.failures);
   if(r.grant)this.grants.set(m,r.grant);
   if(r.repair!==undefined){
    const rule=repairs.find(a=>a.id===m.id&&a.confirmTick===r.repair&&!a.outcome);
    if(!rule)throw Error("Missing repair");
    this.pending.set(m,rule);
   }
  });
 }
 watching(m:Member){return this.away.get(m)==="repair"}
 owes(m:Member,end:number){
  const from=this.liveSince.get(m);
  // The snapshot is aligned to the window. Its replayed suffix lets the
  // returning peer report even if it drove just the last bundle.
  return from!==undefined&&end>from;
 }
 canInput(m:Member,seq:number){
  return this.liveSince.has(m)||seq>=(this.handbacks.get(m)??Infinity);
 }
 heard(m:Member,seq:number){this.lastHeard.set(m,seq)}
 // Only fresh late targets from this turn at the wheel count as activity.
 // Repeating an old packet cannot keep a silent seat alive.
 heardLate(m:Member,seq:number,target:number){
  if(target*3<(this.liveSince.get(m)??Infinity)||target<=(this.lastLate.get(m)??-1))return false;
  this.lastLate.set(m,target);this.heard(m,seq);return true;
 }
 leave(m:Member,seq:number,reason:AwayReason){
  this.handbacks.delete(m);
  if(!this.liveSince.delete(m))return false;
  this.away.set(m,reason);
  const repair=this.pending.get(m);
  if(repair){repair.outcome="away";this.pending.delete(m)}
  if(reason==="repair")this.grants.delete(m);
  this.changes.push({rule:"takeover",tick:seq*3+1,id:m.id,seat:m.seat,reason});
  return true;
 }
 resume(seq:number,id:number,seat:number,token:string,signature:string){
  const m=this.drivers.find(p=>p.id===id&&p.seat===seat);
  if(!m||!this.isAway(m)||this.watching(m)||this.handbacks.has(m)||m.signature!==signature||
     typeof token!=="string"||this.grants.get(m)!==token)return;
  const at=seq+lead-1;
  this.handbacks.set(m,at);
  return {member:m,at};
 }
 expect(m:Member,rule:Resync,seq:number){
  const prior=this.pending.get(m);
  if(prior?.confirmTick===rule.confirmTick)return false;
  if(prior)this.confirm(m,seq,prior.confirmTick,"timeout");
  if(this.isAway(m))return false;
  this.pending.set(m,rule);return true;
 }
 get waiting(){return this.pending.size>0}
 confirm(m:Member,seq:number,tick:number,outcome:"confirmed"|"mismatch"|"timeout"){
  const repair=this.pending.get(m);
  if(!repair||repair.confirmTick!==tick)return false;
  this.pending.delete(m);repair.outcome=outcome;
  if(outcome!=="confirmed"){
   const recent=(this.failures.get(m)??[]).filter(f=>(seq-f)*interval<10000);
   recent.push(seq);this.failures.set(m,recent);
   if(recent.length>=3)this.leave(m,seq,"repair");
  }
  return true;
 }
 expire(seq:number,force=false){
  for(const [m,r] of this.pending)if(force||seq*3-r.confirmTick>=reportTicks)
   this.confirm(m,seq,r.confirmTick,"timeout");
 }
 beforeFrame(seq:number){
  this.expire(seq);
  for(const m of this.drivers){
   if(this.handbacks.get(m)===seq){
    this.handbacks.delete(m);this.away.delete(m);
    this.liveSince.set(m,seq*3);this.heard(m,seq);
    this.changes.push({rule:"handback",tick:seq*3+1,id:m.id,seat:m.seat});
   }else if(!this.isAway(m)&&(seq-(this.lastHeard.get(m)??0))*interval>=1500)
    this.leave(m,seq,"silent");
  }
 }
}
