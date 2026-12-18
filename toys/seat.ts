import {locks,second} from "./second";
import {ids,routes,bound,type Job,type Toy,type Plan,type Frame} from "./plant";
import type {Match} from "../spine/contract";
import {digest,modelSha} from "../spine/history";
export const names=["The Forge Bell","The Last Truck Across","The Last Freight","Chute Out","Step Up to Dispatch","Dirt Never Lies"];
export const warning:Record<Toy,number>={T01:8,T04:25,T05:9.5,T02:8,T06:5,T03:8,T07:5,T08:5,T09:5,T10:5,T11:5,T12:0};
export const fallback:Record<Toy,string>={T01:"Forge gate · wait outside tape",T04:"South Causeway  ↓",T05:"Ring road  ↑  via Rail gate",T02:"Keep clear · Forge apron",T06:"Dispatch · yard kiosk",T03:"West Ring  ←  via north bridge",T07:"Spotter hold · R after rear clears · West open",T08:"Exterior return · no entry",T09:"Batch bypass · no crossing",T10:"Use ground cradle",T11:"Static gauge · Channel open",T12:"Cam organ · ambient only"};
export type Order=Job&{n:number,at:number,due:number,who:string,epoch:number};
export type Decision={tick:number}&(
 |{kind:"call",order:Order}|{kind:"ready"|"release",n:number,witness:string}
 |{kind:"cancel",n:number,reason:string}|{kind:"control",key:string}|{kind:"dispatch",wait:boolean});
export function sample(a:number[],x:number){if(a.length>=1024)a.splice(0,256);a.push(x)}
type Ready=Order&{plan:Plan};
type World={epoch:number,hash:string,frame?:Frame,model:Match["model"],terrain:Match["state"]["worksTrench"],network:ReturnType<typeof routes>,actors:Frame["actors"],rider:Frame["rider"]};
export const trip=(net:World["network"])=>net.trips.find(t=>t.from==="zone-forge"&&t.to==="zone-dig")!;
export function valid(plan:Plan){
 const f=plan.frames,z=f.at(-1);
 if(!z||f.length!==plan.poses.length||f.some((a,i)=>a.at<1||(i>0&&f[i-1].at>=a.at)))return false;
 const {job,hash,next,witness,receipt}=plan;
 if(receipt!==digest({job,hash,next,witness,steps:f.length,duration:z.at}))return false;
 const checked=plan.logs.some(a=>a.basis==="certified");
 switch(plan.job.id){
  case "T07":return checked&&z.panel?.value===-65&&z.panel.receipt?.startsWith("d15/")&&plan.evidence.length===1;
  case "T11":return z.panel?.value===0&&(z.panel.receipt?z.panel.receipt===digest(plan.evidence[0]):plan.evidence.length===0);
  case "T08":case "T09":case "T10":case "T12":return !plan.evidence.length&&f.every(x=>x.panel?.id===job.id&&!x.network&&!x.panel.receipt);
  case "T01":return checked&&f.some(a=>a.tilt===105)&&z.tilt===0&&z.travel===(plan.job.far?20000:10000)&&plan.evidence.length===1;
  case "T04":return checked&&f.some(a=>a.bridge===90)&&z.bridge===0&&z.network?.bridgeDown;
  case "T05":return checked&&z.phase==="idle"&&["crossing.down","train.depart","train.clear","crossing.up"].every(t=>plan.logs.some(a=>a.text.includes(t)));
  case "T02":return checked&&f.some(a=>a.load===8)&&z.stage==="delivered"&&!!plan.evidence[0];
  case "T06":return checked&&f.some(a=>a.rider.z===3200&&a.gates[1])&&f.every(a=>a.rider.z===a.lift&&(!a.gates.some(Boolean)||a.lift===3200))&&z.lift===0;
  case "T03":return !!(z.model&&z.terrain&&z.network&&z.network.pairs===21&&!z.network.disconnected&&modelSha(z.model)===plan.next);
 }
}
export class Seat{
 tick=0;seq=0;release=0;pending:Order[]=[];ready?:Ready;active?:Ready;cursor=0;elapsed=0;
 power=true;brake=false;reserved=false;held=0;stale=0;peak=0;publishes=0;high=0;
 spotter=false;heldLocks=new Map<string,number>();receipts:Partial<Record<Toy,string>>={};
 available(o:Order){return locks(o.id).every(k=>!this.heldLocks.has(k)||this.heldLocks.get(k)===o.n)}
 acquire(o:Order){if(!this.available(o))return false;for(const k of locks(o.id))this.heldLocks.set(k,o.n);return true}
 free(n:number){for(const [k,v] of this.heldLocks)if(n===v)this.heldLocks.delete(k)}
 enabled=new Set<Toy>([...ids,...second]);done:Job[]=[];events:unknown[][]=[];world:World;last="Select a call";decision="";points=0;
 cooldown=0;cutAt=0;start=0;swap:number[]=[];ticks:number[]=[];trace:number[]=[];private chain=2166136261;
 private cast:{id:string,def:Match["crews"][number]["def"],pose:Frame["rider"],mast:number}[];
 timeline:Decision[]=[];
 constructor(public m:Match,private traceAll=false){
  this.world={epoch:0,hash:modelSha(m.model),model:m.model,terrain:m.state.worksTrench,network:routes(true,false),
   actors:m.state.worksYard.actors,rider:{...m.crews[1].pose}};
  this.cast=m.crews.map(({id,pose,def,mast})=>({id,pose:{...pose},def,mast}));
 }
 log(...event:unknown[]){this.events.push([this.tick,...event]);this.mix(JSON.stringify(event))}
 private mix(s:string){for(let i=0;i<s.length;i++)this.chain=Math.imul(this.chain^s.charCodeAt(i),16777619)>>>0}
 request(id:Toy,far=false,floor=0){
  if(!this.enabled.has(id)||this.active?.id===id||this.pending.some(a=>a.id===id)||this.pending.length>=4||
   this.done.filter(j=>j.id===id).length>=(id==="T03"?3:1))return false;
  const o={id,n:++this.seq,at:this.tick,due:Math.max(this.tick+60*warning[id],floor,(id==="T02"||id==="T01")?this.cooldown:0),
   epoch:this.world.epoch+(this.active?1:0)+this.pending.length,far,who:this.m.crews[id==="T03"||id==="T06"?1:0].id};
  this.timeline.push({tick:this.tick,kind:"call",order:{...o}});this.pending.push(o);this.peak=Math.max(this.peak,this.pending.length);this.log("call",{...o});this.last="Preparing · "+id;return true;
 }
 withdraw(n:number,reason="withdrawn"){
  const i=this.pending.findIndex(o=>o.n===n);if(i<0)return false;
  this.timeline.push({tick:this.tick,kind:"cancel",n,reason});
  this.free(n);if(this.pending[i].id==="T07")this.spotter=false;this.pending.splice(i,1);for(const o of this.pending.slice(i))o.epoch--;
  if(!i)this.ready=undefined;
  if(this.decision==="HOLD"&&!this.pending.some(o=>o.id==="T03")&&this.active?.id!=="T03")this.decision="";
  this.log(reason,n);this.last=reason;return true;
 }
 receive(n:number,p:Plan){
  const o=this.pending[0],hash=this.active?.plan.next??this.world.hash;
  if(!o||o.n!==n||this.ready||p.hash!==hash||p.job.id!==o.id||!!p.job.far!==o.far||!valid(p)||second.some(t=>o.id===t)&&p.job.binding!==bound(this.m,o).binding||!this.acquire(o)){
   this.stale++;this.log("rejected",n);return false;
  }
  if(o.id==="T07")this.spotter=true;
  this.timeline.push({tick:this.tick,kind:"ready",n,witness:p.witness});this.ready={...o,plan:p};this.log("ready",n,p.witness);return true;
 }
 control(k:string){
  this.timeline.push({tick:this.tick,kind:"control",key:k});
  if(k==="power"){this.power=!this.power;this.brake=true}
  if(k==="brake"&&this.power)this.brake=!this.brake;
  if(k==="reserve"){if(this.spotter)this.spotter=false;else this.reserved=!this.reserved}
  this.log(k,this.power,this.brake,this.reserved);
 }
 decide(wait:boolean){
  if(!this.cutAt||this.world.terrain.stage==="open"||this.decision)return;
  if(wait){if(!this.request("T03")){this.last="Queue full · X to withdraw, then retry Hold";return false}this.decision="HOLD"}
  else{this.decision="DETOUR";this.points=1}
  this.timeline.push({tick:this.tick,kind:"dispatch",wait});this.log("dispatch",this.decision,trip(this.world.network),this.points);
 }
 // The dispatcher never drives. Any different actor, shape, pose, or missing body
 // invalidates the stationary cast used for the worker's native motion checks.
 occupied(){
  return this.m.crews.length!==this.cast.length||this.m.crews.some((c,i)=>{
   const a=this.cast[i],p=i===1?this.world.rider:a.pose,q=c.pose;
   return a.id!==c.id||c.def!==a.def||c.mast!==a.mast||c.v!==0||p.x!==q.x||p.y!==q.y||p.z!==q.z||p.h!==q.h||p.level!==q.level;
  });
 }
 private advance(){
  if(!this.active&&!this.pending.length)return;
  if(!this.power||this.brake||this.reserved||this.occupied()){this.held++;return}
  if(!this.active){
   const r=this.ready;
   if(!r||this.spotter||!this.available(r)||this.tick<r.due||((r.id==="T01"||r.id==="T02")&&this.tick<this.cooldown))return;
   if(r.epoch!==this.world.epoch||r.plan.hash!==this.world.hash||this.pending[0]?.n!==r.n){
    this.stale++;this.last="Stale · cancel and recheck";return;
   }
   this.start=this.tick;this.active=r;this.ready=undefined;this.pending.shift();this.cursor=this.elapsed=0;this.log("arm",r.n,r.epoch);
  }
  const a=this.active,p=a.plan,f=p.frames[this.cursor];
  if(a.id==="T07"&&(this.m.state.worksWindMps!==6||this.m.model!==this.world.model)){this.held++;this.last="Conditions changed · hold";return}
  this.elapsed++;
  if(this.elapsed<f.at)return;
  const t=performance.now(),w=this.world,last=++this.cursor===p.frames.length;
  const world={epoch:w.epoch+Number(last),model:f.model??w.model,hash:last?p.next:w.hash,actors:p.poses[this.cursor-1],
   terrain:f.terrain??w.terrain,network:f.network??w.network,rider:f.rider,frame:f};
  this.world=world;this.m.model=world.model;this.m.state.worksTrench=world.terrain;this.m.state.worksYard.actors=world.actors;this.release++;this.publishes++;
  this.m.crews[1].pose={...f.rider};
  this.mix([this.release,a.n,f.at].join("/"));
  if(last){
   this.free(a.n);if(f.panel?.receipt)this.receipts[a.id]=f.panel.receipt;
   this.done.push({id:a.id,far:a.far});this.active=undefined;
   this.last=a.id+" · "+f.label;
   if(a.id==="T01"||a.id==="T02")this.cooldown=this.tick+Math.max(this.tick-this.start,60*(warning[a.id]+5));
   if(a.id==="T03"){
    if(world.terrain.stage==="cut")this.cutAt=this.tick;
    if(world.terrain.stage==="open"&&this.decision==="HOLD"){this.points=2;this.decision="SHORT LINE"}
   }
   this.timeline.push({tick:this.tick,kind:"release",n:a.n,witness:p.witness});this.log("release",a.n,this.release,p.witness,world.terrain.stage,trip(world.network).lengthM,this.points);
  }
  sample(this.swap,performance.now()-t);
 }
 get stamp(){return this.chain}
 step(){
  const t=performance.now();this.tick++;this.publishes=0;this.advance();
  this.high=Math.max(this.high,this.publishes);if(this.traceAll)this.trace.push(this.chain);sample(this.ticks,performance.now()-t);
 }
}
