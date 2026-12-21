import {isBotPace,type BotPace} from "../bot-pace";
import {isToyboxRule,type ToyboxRule} from "../toybox/rules";
import {GpToybox} from "../toybox/gp";
import {propRule,RaceProps} from "../props/race";
import {Items,type Receipt,type ItemPolicy} from "../items/dispatch";
import {rules} from "../items/rules";
import {tools,duration,initial,toggle,rig,inspect,paddock,panel,routeNames,verdict} from "./pit";
import type {MachineConfig} from "../machines/spec";
import {point,rigs,type Survey,type Proof} from "./course";
import {orders,draw,depots} from "./orders";
import {dispatcher,cab,foot,install,fleet,at} from "../spine/boarding";
import {orderedLog} from "../spine/events";
import {roster} from "../spine/bots";
import {garage,walker} from "../garage";
import {chair} from "../chair";
import {digest} from "../spine/history";
import type {CrewState,Match,Pose} from "../spine/contract";

export const points=[8,6,5,4,3,2,1,0];
import {RaceWheel} from "./wheel";
export const enum Key { Gas=1,Brake=2,Inside=4,Wide=8,Order=16,Cab=32,H=64,X=128,O=256,Miss=512,Box=1024,One=2048,Two=4096,Three=8192,Leave=16384 }
// flag (EXPLOIT-HUNT, proposed room rule): ticks after the first crew takes the flag when the race closes.
// Crews still racing are classified by progress. Omitted = today: the race runs until every crew finishes.
// Opt in only when creating a new solo tape. A parked driver has fifteen
// seconds to move after the field finishes. Every heat has a ten-minute cap.
export const soloEnd="solo-end/1" as const;
const soloLimit=36000,parkLimit=900;
export type Config={wheel?:boolean;soloEnd?:typeof soloEnd;seed:number;human:boolean;pick:string;round:number;off?:boolean;grid?:number;stagger?:boolean;bell?:boolean;chief?:boolean;items?:boolean;cup?:boolean;bots?:BotPace;toys?:ToyboxRule;flag?:number;props?:typeof propRule};
export type Event=Receipt&{tick:number;i:number;kind:string;text:string;gate:number;order?:number;use?:string;proof?:Proof;proofs?:Proof[]};
export type Runner={
 parts:MachineConfig;receipts:Proof[][];receipt:string;queued:boolean;service:boolean;work:number;job?:{end:number;to:MachineConfig;index:number};
 track:Survey;startLane:number;start:number;priority:number; c:CrewState; i:number; entry:string; gate:number; route:number; mm:number; speed:number; pace:number; slot:number;bagged:boolean;pass:boolean;dust:number;
 penalty:number; finish:number; held:number; item:number; reveal:number; miss:number; retry:boolean;
 input:number; verified:number; stamp:string; swap:boolean; pit:boolean; deposits:number;used:number;
};

// Distances from each fork, mm. Reserve ahead of the stop line, and until
// the longest stowed body has passed. A held vehicle can wait indefinitely.
const approach=[113000,12000,12000], stop=[137000,26000,26000], exit=[207000,67000,67000];
export const warnTicks=(j:number,occupied:boolean)=>j===0&&occupied?960:j===1?570:300;
function distance(r:Runner){
 const gates=r.track.gates;
 let m=0;
 for(let g=0;g<r.gate;g++)m+=gates[g].routes[0].length;
 if(!complete(r)){
  const g=gates[r.gate],path=g.routes[r.route>=0?r.route:r.gate||!r.track.bell?0:r.startLane];
  m+=r.gate?r.mm*g.routes[0].length/path.length:r.mm+g.routes[0].length-path.length;
 }
 return m;
}
const lo=(n:number)=>Math.round(n*1000)/1000;
function rand(seed:number,i:number,g:number,salt=0){
 let h=(seed^Math.imul(i+71,0x9e3779b1)^Math.imul(g+13,0x6c8e9cf5)^salt)>>>0;
 h=Math.imul(h^(h>>>16),0x45d9f3b);h=Math.imul(h^(h>>>16),0x45d9f3b);
 return (h^(h>>>16))>>>0;
}
export const leg=(g:number,bell=false)=>g<3?1:g<(bell?5:7)?2:3;
export const complete=(r:Runner)=>r.finish>0;
export const elapsed=(r:Runner)=>r.finish+r.penalty;
export function progress(r:Runner){
 const gates=r.track.gates;
 if(complete(r))return gates.length;
 return r.gate?r.gate+r.mm/gates[r.gate].routes[Math.max(0,r.route)].length:distance(r)/gates[0].routes[0].length;
}
export function order(a:Runner,b:Runner){
 if(a.finish&&b.finish)return elapsed(a)-elapsed(b)||a.i-b.i;
 return (b.finish?1:0)-(a.finish?1:0)||progress(b)-progress(a)||a.slot-b.slot;
}
export function penalty(proof:Proof){
 return proof.state==="blocked"&&proof.contact&&proof.witness?180:0;
}
export class Race{
 readonly wheels=new Map<number,RaceWheel>();
 get wheel(){return this.wheels.get(0)}
 tick=0;events:Event[]=[];runners:Runner[]=[];done=false;
 private parked=0;
 get soloCountdown(){
  if(!this.config.soloEnd||this.done)return;
  const remaining=Math.min(soloLimit-this.tick,this.parked?parkLimit-this.parked:Infinity);
  if(remaining<=parkLimit)return {seconds:Math.ceil(remaining/60),hard:soloLimit-this.tick<=parkLimit};
 }
 items?:Items;
 toybox?:GpToybox;
 readonly props?:RaceProps;
 nextEntry=0;
 signals=orders.slice(0,3).map(()=>({due:-1,until:-1,ready:0,by:-1}));
 pitMatch:Match;ops:ReturnType<typeof dispatcher>;seen=0;
 readonly shop:ReturnType<typeof paddock>;
 constructor(readonly config:Config,readonly fit:Survey,readonly omit="",readonly itemPolicy:ItemPolicy="last-gate",private readonly seats:readonly number[]=[],shop?:ReturnType<typeof paddock>){
  if(config.soloEnd!==undefined&&(config.soloEnd!==soloEnd||!config.human||config.flag!==undefined||seats.length))
   throw Error("Incompatible solo end rule");
  if(config.bots!==undefined&&!isBotPace(config.bots))throw Error("Incompatible bot pace");
  if(config.toys!==undefined&&!isToyboxRule(config.toys))throw Error("Incompatible toys rule");
  this.shop=shop??paddock(fit);
  const {seed,human,pick}=config,gates=fit.gates;
  if(!rigs.some(d=>d.type===pick))throw Error("Unknown selection");
  const crews=roster();
  if(!config.stagger)this.nextEntry=fit.bell?1250:260;
  for(const [i,c] of crews.entries()){
   const entry=i===0&&human?pick:garage[(i+seed)%garage.length].type;
   const parts=initial(entry),base=this.shop[entry]?.base;
   c.def=base?rig(entry,parts):rigs.find(d=>d.type===entry)!;c.mast=c.def.mast?.loweredTop??0;
   const slot=(i+(human?0:Math.floor(seed/5))+(config.grid??(config.round-1)*3))%8;
   const startLane=fit.bell?(config.stagger?slot:slot%2):0;
   c.pose={...gates[0].routes[startLane].start};c.human=i===0&&human;
   // Grid routes every seat through bot(). Only unoccupied rigs draw Fast pace.
   const roll=rand(seed,i,19)%1651;
   const fast=config.bots==="fast";
   const pace=c.human||fast&&seats.includes(i)?1:
    fast ? .99+roll/1650*.04 : .835+roll/10000;
   this.runners.push({parts,receipts:base?.table??fit.table[entry],receipt:base?.id??"",queued:false,service:false,work:0,track:fit,startLane,start:config.stagger?slot*(config.wheel?4:77):0,priority:(slot+Math.floor(seed/40)+seed%8+config.round)%8,c,i,entry,gate:0,route:-1,mm:0,speed:0,pace,slot,pass:false,dust:0,bagged:false,penalty:0,finish:0,
    held:0,item:-1,reveal:0,miss:0,retry:false,input:0,verified:0,stamp:"",swap:false,pit:false,deposits:0,used:0});
  }
  const state={options:{map:"works",district:"exchange"}};
  this.pitMatch={crews,tick:0,log:orderedLog(state),state,modeState:{mode:"prix"}} as unknown as Match;
  install(this.pitMatch);
  this.ops=dispatcher(this.pitMatch,()=>this.fit.obstacles,()=>{});
  const r=this.runners[0];
  if(foot(r.c)){
   const rig={...r.c,id:"start-cab-0",def:garage[0],human:false};
   fleet(this.pitMatch)!.parked.push(rig);r.c.pose=cab(rig);r.pit=true;
  }
  if(config.wheel)for(const p of this.runners)if(!foot(p.c))this.wheels.set(p.i,new RaceWheel(p.c,fit.obstacles));
  if(config.items&&!config.cup)this.items=new Items(this,itemPolicy);
  if(config.toys==="toybox-1")this.toybox=new GpToybox(this);
  if(config.props!==undefined){
   if(config.props!==propRule||!this.toybox)throw Error("Incompatible prop rules");
   this.props=new RaceProps(this);
  }
 }
 standings(){return this.runners.slice().sort(order)}
 log(r:Runner,kind:string,text:string,extra:Partial<Event>={}){
  this.events.push({tick:this.tick,i:r.i,gate:r.gate,kind,text,...extra});
 }
 get pit(){return fleet(this.pitMatch)!}
 award(r:Runner){
  if(this.config.off||r.item>=0)return;
  const rank=this.standings(),place=rank.indexOf(r),gap=Math.max(0,Math.round((distance(rank[0])-distance(r))/1000));
  r.item=draw(place,rand(this.config.seed,r.i,r.gate,321),gap,r.bagged,r.gate,this.fit.bell);
  r.deposits++;this.log(r,"depot","P"+(place+1)+" · "+orders[r.item],{order:r.item});
 }
 reserved(j:number){
  return this.runners.some(r=>r.gate===this.fit.switches[j]&&r.route===0&&r.mm>=approach[j]&&r.mm<=exit[j]&&r.pass);
 }
 held(j:number){return this.tick<this.signals[j].until}
 shut(j:number){return this.tick>=this.signals[j].due&&this.held(j)&&!this.reserved(j)}
 press(r:Runner,j:number,work:boolean){
  const t=this.tick;
  if(j<0||j>3||complete(r)||foot(r.c)&&!r.pit||this.signals[j]?.ready>t)return;
  const use=work?r.i+"/"+r.gate+"/"+r.used:"cab/"+r.i+"/"+t+"/"+j;
  if(work){r.item=-1;r.used++}
  if(use===this.omit)return;
  const detail={order:j,use};
  if(j===3){r.reveal=t+720;this.log(r,"ping","Spotter · choices and signals 12 s",detail);return}
  const vulnerable=j===0&&this.runners.some(p=>{
   if(!foot(p.c))return false;
   const q=this.pose(p);return Math.abs(q.x+6000)<56000&&Math.abs(q.y-10000)<18000;
  });
  const delay=warnTicks(j,vulnerable);
  this.signals[j]={due:t+delay,until:t+delay+600,ready:t+delay+1500,by:r.i};
  this.log(r,"warning",orders[j]+" · "+delay/60+" s warning",detail);
 }
 service(r:Runner,key:number){
  const type=r.c.def.type,t=this.tick;
  if(r.job){
   if(t<r.job.end)return true;
   const before=panel(this.fit,r.receipts),parts=r.job.to;
   const fresh=this.omit?(this.shop[type].rows.find(row=>JSON.stringify(row.parts)===JSON.stringify(parts))??inspect(this.fit,type,parts,r.gate)):inspect(this.fit,type,parts,r.gate);
   const after=panel(this.fit,fresh.table);
   r.receipts=fresh.table;r.parts=parts;r.c.def=rig(type,parts);
   r.receipt=fresh.id;r.job=undefined;r.work++;
   this.log(r,"inspected","Referee · "+fresh.id.slice(0,8),{proofs:after});
   after.forEach((p,i)=>{
    if(p.state!==before[i].state)this.log(r,"flip",routeNames(this.fit)[i]+" · "+verdict(before[i])+" → "+verdict(p),{proof:p});
   });
   return true;
  }
  if(!r.service)return false;
  if(key&Key.Leave){r.service=false;this.log(r,"release","Pit released");return false}
  const index=[Key.One,Key.Two,Key.Three].findIndex(k=>k&key);
  if(index>=0&&tools[type]?.[index]){
   const id="pit/"+r.i+"/"+r.work;
   if(this.omit===id){r.work++;return true}
   const to=toggle(type,r.parts,index);
   r.job={to,end:t+duration,index};
   this.log(r,"adjust",tools[type][index]+" → "+to[tools[type][index]],{use:id});
  }
  return true;
 }
 // Estimate saved bypass seconds from the pre-race survey. No estimated
 // state is shown to drivers. Only completed live sweeps replace receipts.
 wantsPit(r:Runner){
  const type=r.c.def.type,option=this.shop[type]?.rows[1];
  if(!option||this.omit==="pit/"+r.i+"/0")return false;
  let saving=0;
  for(const i of this.fit.cuts){
   const [a,b]=this.fit.gates[i].routes;
   if(r.receipts[i][0].state!=="clear"&&option.table[i][0].state==="clear")
    saving+=(b.length/.87-a.length)/(8100*r.pace*(this.fit.bell?.705:1));
  }
  return saving>duration/60+.85+(this.held(2)?1.6:0);
 }
 bot(r:Runner){
  const key=this.strategy(r);
  return this.wheels.get(r.i)?.pilot(this,r,key)??key;
 }
 private strategy(r:Runner){
  if(r.service)return r.work?Key.Leave|Key.Gas:Key.One;
  if(this.toybox){
   if(this.toybox.botOrder(r))return Key.Gas|Key.Order;
   if(this.toybox.actionFor(r))return Key.Gas;
  }
  const j=r.item;
  if(j>=0&&j<3){
   const g=this.fit.switches[j];
   if(r.gate<g-1)return Key.Gas;
   if(r.gate===g-1&&this.fit.gates[r.gate].routes[Math.max(0,r.route)].length-r.mm>66000)return Key.Gas;
   if(j===0&&r.gate<g)return Key.Gas;
   if(j===0&&r.gate===g&&r.route<0)return Key.Gas;
  }
  return Key.Gas|(j>=0?Key.Order:0);
 }
 route(r:Runner,input:number){
  const fork=this.fit.gates[r.gate],choices=r.receipts[r.gate];
  const j=fork.switchId,closed=j!==undefined&&this.held(j);
  let lane=r.gate?0:r.startLane;
  if(fork.routes.length===2){
   if(j===0&&!r.c.human&&!this.shop[r.c.def.type]?.changes)lane=1;
   if(closed||r.retry||input&Key.Wide||(choices[0].state!=="clear"&&!(input&Key.Inside)))lane=1;
   if(this.omit==="line/"+r.i+"/"+r.gate&&!closed&&choices[1-lane].state==="clear")lane=1-lane;
   if(this.props?.closed(r.gate)&&!foot(r.c)){
    lane=1;this.log(r,"reroute","Scaffold down · take the bypass");
   }else if(closed)this.log(r,"reroute",["Bridge","Train","Bay"][j!]+" entry held · "+(j===0?"causeway":"outside lane"),{order:j});
  }
  const proof=choices[lane];
  if(proof.state!=="clear"){
   const add=penalty(proof);r.penalty+=add;r.speed=0;r.held=this.tick+35;r.retry=true;r.bagged=true;
   this.log(r,add?"contact":"hold",add?"Certified · "+proof.contact+"  +3 s":"Not proven · hold · no penalty",{proof});return;
  }
  r.route=lane;r.stamp=proof.id;
  if(fork.routes.length===2)this.log(r,lane?"outside":"shortcut",fork.name+(lane?" · bypass":" · inside"),{proof,...(!closed&&choices[1-lane].state==="clear"?{use:"line/"+r.i+"/"+r.gate}:{})});
 }
 exchange(r:Runner){
  if(!r.pit&&(r.gate!==3||r.mm!==0||r.swap))return;
  const c=r.c;
  if(!foot(c)){
   const id=this.pit.driver[c.id];c.pose={...this.fit.gates[3].routes[0].start};c.v=0;this.ops.use(c);
   if(!foot(c))return;
   // A pit lift stores the old machine and presents the next one on the same datum.
   const rig=this.pit.parked.find(k=>k.id===id)!;
   const d=garage.find(k=>k.type===(rig.def.type==="telehandler"?"flatbed":"telehandler"))!;
   rig.def=d;rig.mast=d.mast?.loweredTop??0;c.pose=cab(rig);r.pit=true;r.swap=true;
  }else this.ops.use(c);
 }
 step(input=0){
  if(this.done)return;
  const t=this.tick,gates=this.fit.gates;
  this.pitMatch.tick=t;
  // Keep the mechanism down and extend its timer until every pass clears.
  for(let j=0;j<3;j++){
   const s=this.signals[j];
   if(s.due>=0&&s.due<=t&&s.until>t&&this.reserved(j)){s.due++;s.until++;s.ready++}
  }
  const human=this.runners[0];
  if(human.pit){
   this.ops.advance();
   if(!foot(human.c)){if(this.config.wheel&&!this.wheels.has(human.i))this.wheels.set(human.i,new RaceWheel(human.c,this.fit.obstacles));human.pit=false;human.route=-1;human.speed=0;human.parts=initial(human.c.def.type);human.c.def=rig(human.c.def.type,human.parts);const fresh=inspect(this.fit,human.c.def.type,human.parts,human.gate);human.receipts=fresh.table;human.receipt=fresh.id}
  }
  this.items?.begin(input);
  this.toybox?.begin();
  this.props?.begin();
  for(const r of this.runners){
   if(complete(r)||t<r.start)continue;
   if(!r.deposits&&!this.config.off)this.award(r);
   const key=r.c.human?input:this.bot(r);r.input=key;
   if(key&Key.Box&&r.gate<(this.fit.bell?3:1))r.queued=!r.queued;
   if(key&Key.Cab&&!r.service)this.exchange(r);
   if(key&Key.Order){if(!this.toybox?.press(r))this.press(r,r.item,true)}
   for(let j=0;j<3;j++)if(key&(Key.H<<j))this.press(r,j,false);
   if(r.pit||r.held>t)continue;
   if(r.service&&this.service(r,key))continue;

   const manual=!foot(r.c)?this.wheels.get(r.i):undefined;
   if(r.route<0)this.route(r,manual?0:key);
   if(r.route<0)continue;
   const path=gates[r.gate].routes[r.route],def=r.c.def;
   const gas=key&Key.Gas?1:0;
   const sprint:Record<string,number>={flatbed:8130,tender:8110,broom:8240,reach:7990,telehandler:8060};
   const j=gates[r.gate].switchId;
   if(j!==undefined&&r.route===0&&r.mm>=approach[j]&&!this.held(j))r.pass=true;
   const hold=j!==undefined&&r.route===0&&this.held(j)&&!r.pass;
   const fast=this.config.bots==="fast",roll=rand(this.config.seed,r.i,leg(r.gate,this.fit.bell),910);
   const legPace=r.c.human||fast&&this.seats.includes(r.i)?1:
    fast ? .98+(roll%201)/10000 : .80+(roll%2001)/10000;
   const speed=(sprint[def.type]??def.maxSpeed)*r.pace*legPace;
   const cruise=speed*(r.gate===this.fit.fork?(r.route?1:this.fit.bell?.80:.76):(this.fit.bell?.705:1)*(r.gate&&r.route===1?.87:1));
   const limit=hold?Math.sqrt(Math.max(0,2*def.accel*(stop[j!]-r.mm))):Infinity;
   let target=r.miss?((key&Key.Brake)||!r.c.human?-3500:0):key&Key.Brake?0:Math.min(limit,gas*cruise);
   if(this.items)target=this.items.limit(r,target);
   const mod=this.toybox?.drive(r,target,cruise);
   if(mod)target=mod.target;
   const stopCap=Math.min(hold?stop[j!]:path.length,mod?.stopMm??Infinity);
   const accel=def.accel*(target<r.speed?rules.laser.braking:(mod?.accelMul??1))/60,old=r.mm;
   if(manual&&r.mm>=path.length)r.speed=r.c.v=0;
   else if(manual)manual.move(this,r,key,Math.min(hold?stop[j!]:Infinity,mod?.stopMm??Infinity),target,cruise);
   else {
   r.speed=lo(r.speed+Math.max(-accel,Math.min(accel,target-r.speed)));
   r.mm=Math.max(0,Math.min(stopCap,r.mm+r.speed/60));
   }
   this.items?.collect(r,old);
   this.props?.contact(r);
   if(((hold&&r.mm>=stop[j!])||(mod&&mod.stopMm<Infinity&&r.mm>=mod.stopMm))&&!this.items?.kits[r.i].tagged)r.speed=0;
   if(r.speed<=0&&(r.mm>0||!gas||key&Key.Brake))r.bagged=true;
   if(r.miss){
    if(r.mm<=path.length-5200){r.miss=0;r.speed=0;this.log(r,"return","Gate reset · accelerate")}
    continue;
   }
   if(r.mm<path.length)continue;
   if(!r.gate&&!this.config.stagger){
    if(t<this.nextEntry||this.runners.some(p=>!p.gate&&p.priority<r.priority&&p.route>=0&&p.mm>=gates[0].routes[p.route].length&&!p.miss)){if(manual)r.speed=r.c.v=0;continue;}
    this.nextEntry=t+54;
   }
   const miss=!manual&&(r.c.human?!!(key&Key.Miss):rand(this.config.seed,r.i,r.gate,86)%37===0);
   if(miss&&!r.retry){r.miss=1;r.bagged=true;r.retry=true;r.speed=0;this.log(r,"miss","Go back: gate "+(r.gate+1));continue}
   const proof=r.receipts[r.gate][r.route];
   if(proof.state!=="clear"||proof.id!==r.stamp||r.verified!==r.gate){
    r.speed=0;this.log(r,"hold","Not proven · missing path receipt");continue;
   }
   if(this.fit.bell&&(r.gate===2||r.gate===4)){
    const pad=this.fit.pads[def.type][r.gate===2?0:1];
    if(pad.state!=="clear"){r.speed=0;this.log(r,"hold","Turn pad · hold",{proof:pad});continue}
    r.speed=0;r.held=t+105;this.log(r,"pad","Dispatch turntable",{proof:pad});
   }
   if(manual)this.log(r,"gate","Gate "+(1+r.gate)+" · crossed");
   else this.log(r,"gate","Gate "+(1+r.gate)+" · verified",{proof});
   this.items?.crossGate(r);
   r.pass=false;r.verified++;r.gate++;r.mm=0;r.route=-1;r.retry=false;
   if(r.gate===gates.length){
    r.finish=t+1;r.speed=0;this.log(r,"finish","Flag · "+(elapsed(r)/60).toFixed(2)+" s");continue;
   }
   if(r.gate===3&&r.c.human){r.speed=0;r.held=t+105;this.log(r,"swap","Swap depot · E to leave or keep driving")}
   if(r.gate===(this.fit.bell?3:1)&&(r.c.human?r.queued&&this.omit!=="skip/"+r.i:this.wantsPit(r))){
    r.speed=0;r.service=true;r.queued=false;this.log(r,"service","Seated · drive interlock");
   }
   if(depots.includes(r.gate))this.award(r);
   r.bagged=false;
  }
  for(;this.seen<this.pitMatch.log.length;this.seen++){
   const line=this.pitMatch.log[this.seen];if(line.call)this.log(human,"cab",line.call.text);
  }
  if(this.config.soloEnd){
   const stopped=!human.finish&&!human.speed&&!input&&this.runners.every(r=>r===human||complete(r)&&r.finish<=t);
   this.parked=stopped?this.parked+1:0;
  }
  this.tick++;this.done=this.runners.every(complete)||this.flagged();
 }
 private flagged(){
  if(this.config.soloEnd)return this.parked>=parkLimit||this.tick>=soloLimit;
  // Archive and room flags depend only on recorded finishes.
  const f=this.config.flag;
  if(f===undefined)return false;
  let first=Infinity;for(const r of this.runners)if(r.finish>0&&r.finish<first)first=r.finish;
  return this.tick>=first+f;
 }
 pose(r:Runner):Pose{
  const gates=this.fit.gates;
  if(r.pit)return r.c.pose;
  if(complete(r))return gates.at(-1)!.routes[0].end;
  const path=gates[r.gate].routes[r.route>=0?r.route:r.gate?0:r.startLane];
  if(this.fit.bell&&(r.gate===3||r.gate===5)&&r.held>this.tick&&!r.swap){
   return {...path.start,h:(path.start.h+360-(r.held-this.tick)*180/105)%360};
  }
  if(this.wheels.has(r.i)&&!foot(r.c))return r.c.pose;
  return this.toybox?.pose(r)??this.items?.pose(r)??point(path,r.mm);
 }
 sync(){
  for(const r of this.runners){r.c.pose=this.pose(r);r.c.v=r.speed}
 }
 fingerprint(){
  return digest([...(this.config.soloEnd?[this.config.soloEnd,this.parked]:[]),...(this.props?[this.props.fingerprint()]:[]),...(this.items?[this.items.snapshot()]:[]),this.tick,this.signals,this.nextEntry,this.events.length,this.pit.boarding,this.pit.driver,this.runners.map(r=>[
   r.parts,r.receipt,r.service,r.work,r.job??null,r.queued,r.slot,r.pass,r.dust,r.bagged,r.gate,r.route,r.mm,r.speed,r.penalty,r.finish,r.item,r.reveal,r.held,r.miss,r.retry,r.verified,r.stamp,r.used,r.deposits,r.swap,r.pit,r.c.def.type,this.pose(r),...(this.wheels.has(r.i)?[r.c.steer,this.wheels.get(r.i)!.lastGate]:[])])]);
 }
}
