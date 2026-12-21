import type {BotPace} from "../bot-pace";
import type {ToyboxRule} from "../toybox/rules";
import {pressRollingToy,rollingToyAnchored,rollingToyBlockedEdge,rollingToyEdgeScale} from "../toybox/rolling";
import {Match,type Crew} from "./match";
import {R,final} from "./rules";
import {depots,tree,kiosk,options,inward,refuge,nodes,links,edge,path,duration,type Offer} from "./roads";
import {RoadWheel} from "./wheel";
const D=R.driven;
export const enum Input{Gas=1,Brake=2,Left=4,Right=8,Cab=16,Safe=32}
export class Driven extends Match{
 frame=0;
 #wheels=new Map<number,RoadWheel>();
 #physical=false;
 get physical(){return this.#physical}
 get wheel(){return this.wheelFor(this.seats[0])}
 wheelFor(i:number){return this.#wheels.get(i)}
 enableWheel(){
  this.#physical=true;this.#wheels.clear();
  for(const c of this.crews)if(c.rig>=2)this.#wheels.set(c.i,new RoadWheel(this,c.i));
 }
 private boardWheel(c:Crew){
  if(this.#physical&&c.rig>=2)this.#wheels.set(c.i,new RoadWheel(this,c.i));
 }
 reserveRoad(c:Crew,a:number,b:number){
  const group=this.occupants(a,b);if(!group.includes(c))group.push(c);
 }
 // Transient index. Insertion order is admission order, independent of seat order.
 #lanes=new Map<number,Crew[]>();
 // Network continuation only. Preserve admission order, including queued
 // references, without exposing the private index to hash() or game logic.
 laneOrder(){
  return Array.from(this.#lanes,([edge,crews])=>({edge,seats:crews.map(c=>c.i)}));
 }
 restoreLanes(rows:ReturnType<Driven["laneOrder"]>){
  this.#lanes=new Map(rows.map(r=>[r.edge,r.seats.map(i=>this.crews[i])]));
 }
 private occupants(a:number,b:number){
  const k=edge(a,b),q=(this.#lanes.get(k)??[]).filter(c=>!c.ko&&c.trip&&edge(c.trip.a,c.trip.b)===k);
  this.#lanes.set(k,q);return q;
 }
 override can(a:number,b:number){
  if(!this.seats.length)return super.can(a,b);
  if(this.toybox&&rollingToyBlockedEdge(this,a,b))return false;
  return !this.cured(a,b)&&!this.occupants(a,b).some(c=>{
   const p=c.trip!;return p.a!==a||this.frame/D.hz-p.start<R.gap;
  });
 }
 private fence(c:Crew){
  const p=c.trip!,q=this.occupants(p.a,p.b),road=links[edge(p.a,p.b)];
  let limit=1,eta=0;
  for(const lead of q){
   if(lead===c)break;
   if(R.widths[c.rig]+R.widths[lead.rig]+R.buffer<=road.width)continue;
   const l=lead.trip!,at=l.progress??Math.min(1,(this.frame/D.hz-l.start)/(l.end-l.start));
   limit=Math.min(limit,Math.max(0,at-R.tail/duration(l.a,l.b,lead.rig,lead.skill)));
   eta=Math.max(eta,l.end+R.tail);
  }
  return {limit,eta};
 }
 controls=Array(8).fill(0) as number[];
 throttle=Array(8).fill(0) as number[];
 headings=Array(8).fill(0) as number[];
 reserved=Array(8).fill(-1) as number[];
 coast=Array(8).fill(false) as boolean[];
 constructor(seed:number,seats:number[]=[],renewal=true,bots?:BotPace,toys?:ToyboxRule){
  super(seed,seats,renewal,true,bots,toys);this.step();
 }
 override reaction(c:Crew,lag:number,ann:number){return ann+lag*D.reaction[c.skill]-(c.credit?D.help:0)}
 override releaseFor(c:Crew,early:number,ready:number){
  // Keep a normal response delay when the best route can afford it.
  const opts=options(c.trip?.b??c.at,this.wave,c.rig,c.skill,ready);
  const best=this.wave===final?opts.at(-1):opts[0];
  return best?Math.max(early,Math.floor(ready+this.deadline-best.receipt-D.margin)):early;
 }
 override ticketPoints(c:Crew,p:Offer){
  return p.points+D.bonus*(Number(c.rig<2&&D.carry.includes(this.wave))+Number(c.credit&&D.trailing.includes(this.wave))
   +Number(D.dispatchRigs.includes(c.rig)&&this.wave===D.expressWave));
 }
 override plan(c:Crew){
  super.plan(c);this.coast[c.i]=false;
  if(this.seats.includes(c.i))c.detour=false;
  if(D.dispatchRigs.includes(c.rig)&&this.wave!==final)c.offers=c.offers.map(p=>({...p,hold:p.hold-D.express}));
 }
 order(i:number,input:Input){
  const c=this.crews[i];
  if(!this.seats.includes(i)||this.finished||c.ko||c.job)return;
  if(input===Input.Cab){
   if(this.toybox&&pressRollingToy(this,c))return;
   if(c.done&&this.wave===final)return;
   if(this.eligible(c)){c.renew=!c.renew;c.detour=false}
   else if(this.t<D.stockWindow&&!c.checked){
    const d=tree(c.trip?.b??c.at).dist;
    const free=depots.filter((n,k)=>this.stock[k]>=0&&this.stock[k]!==c.rig);
    c.depot=(free.length?free:depots).slice().sort((a,b)=>d[a]-d[b])[0];
    c.detour=!c.detour;
   }else return;
   this.mark(c,"order",c.renew?"Kiosk":c.detour?"Depot":"Direct");return;
  }
  if(c.done){
   if(this.wave===final||!c.offers.length)return;
   const n=c.offers.length;
   c.pick=input===Input.Safe?4:((c.pick>=n?0:c.pick)+n+(input===Input.Left?-1:1))%n;
   this.coast[i]=false;this.mark(c,"reposition",c.offers[c.pick]?.name??"Refuge");return;
  }
  if(input===Input.Safe||!c.offers.length){this.choose(i,4);return}
  const dir=input===Input.Left?-1:1,n=c.offers.length;
  this.choose(i,c.pick>=n?0:(c.pick+n+dir)%n);
 }
 destination(c:Crew){
  if(c.detour)return c.depot;
  if(c.renew)return kiosk;
  if(c.escape)return inward;
  const a=c.trip?.b??c.at;
  if(c.done&&this.coast[c.i])return a;
  if(c.pick===4||!c.offers[c.pick])return refuge(a,this.wave);
  return c.offers[c.pick].id;
 }
 override move(c:Crew,to:number){
  if(c.axle)return;
  const human=this.seats.includes(c.i);
  if(this.toybox&&rollingToyAnchored(this,c))return;
  if(human&&(!(this.controls[c.i]&Input.Gas)||this.controls[c.i]&Input.Brake))return;
  if(c.ko||Boolean(c.trip))return;
  super.move(c,to);
  if(c.trip){
   const p=c.trip,a=nodes[p.a],b=nodes[p.b];
   this.headings[c.i]=b.x>a.x?0:b.x<a.x?180:b.y>a.y?90:270;
   if(this.seats.length){
    const q=this.occupants(p.a,p.b);q.push(c);
    const scale=this.toybox?rollingToyEdgeScale(this,c,p.a,p.b):1;
    if(human){p.progress=0;p.start=this.frame/D.hz;p.end=Math.max(p.end,p.start+duration(p.a,p.b,c.rig,c.skill)*scale)}
    else if(q.some(other=>other!==c&&other.trip?.progress!==undefined&&
     R.widths[other.rig]+R.widths[c.rig]+R.buffer>links[edge(p.a,p.b)].width))p.progress=0;
    if(p.progress!==undefined)p.end=Math.max(p.end,this.fence(c).eta);
   }
  }
 }
 override settle(c:Crew){
  const job=c.job,now=job&&job.end<=this.t;
  if(now&&job.kind==="board"&&this.reserved[c.i]!==-1){
   c.rig=this.reserved[c.i];this.reserved[c.i]=-1;c.job=null;c.arrive=job.end;
   this.boardWheel(c);this.mark(c,"board",R.roles[c.rig],0,job.end);return;
  }
  super.settle(c);
  if(now&&job.kind==="board")this.boardWheel(c);
  if(now&&job.kind==="scan"&&this.seats.includes(c.i))this.coast[c.i]=true;
 }
 override act(c:Crew){
  if(c.axle&&Math.abs(this.wheelFor(c.i)!.c.v)>=350)return;
  if(!this.seats.includes(c.i)){
   const stock=this.stock[depots.indexOf(c.at)];
   super.act(c);
   if(c.job?.kind==="board"&&stock>=0&&this.reserved[c.i]<0)this.reserved[c.i]=stock;
   return;
  }
  if(c.job||c.trip||c.arrive>this.t)return;
  if(c.detour){
   if(this.t>=D.stockWindow)c.detour=false;
   else if(c.at!==c.depot)return this.move(c,c.depot);
   else{
    const index=depots.indexOf(c.at),rig=this.stock[index];
    c.detour=false;c.checked=true;
    if(rig<0){c.job={kind:"depot",end:this.t+R.board};return}
    this.stock[index]=c.rig<2?-1:c.rig;this.reserved[c.i]=rig;
    c.job={kind:"board",end:this.t+R.board};return;
   }
  }
  if(c.done&&!c.escape&&!this.coast[c.i])return this.move(c,this.destination(c));
  super.act(c);
 }
 // Drive at 60 Hz. Zone observations and edge allocations keep the one-second clock.
 // Distance is integrated on the reserved edge, including any time spent braking.
 tick(keys:number[]){
  if(this.finished)return;
  const active=this.#physical?this.crews.map(c=>c.i):this.seats;
  for(const i of active){
   const c=this.crews[i],j=this.seats.indexOf(i),w=this.wheelFor(i);
   if(j<0&&!w)continue;
   const key=this.controls[i]=j<0?w!.pilot(c):keys[j]??0;
   if(c.ko||c.job){this.throttle[i]=0;continue}
   if(w){
    if(this.toybox&&rollingToyAnchored(this,c)){w.c.v=0;c.axle!.v=0}
    else w.move(c,key);
    continue;
   }
   if(!c.trip&&key&Input.Gas&&!c.queued)this.act(c);
   const gas=!!(key&Input.Gas)&&!(key&Input.Brake);
   this.throttle[i]=c.trip||gas?Math.min(1,Math.max(0,this.throttle[i]+(gas?D.accel:-D.brake)/D.hz)):0;
  }
  for(const c of this.crews){
   const p=c.trip,i=c.i;
   if(c.axle||c.ko||!p||p.progress===undefined)continue;
   const {limit,eta}=this.fence(c);
   const span=duration(p.a,p.b,c.rig,c.skill)*(this.toybox?rollingToyEdgeScale(this,c,p.a,p.b):1);
   const left=1-p.progress,speed=this.seats.includes(i)?this.throttle[i]:1,delta=speed/(D.hz*span);
   p.progress=Math.min(limit,p.progress+delta);
   p.end=p.progress>=1?(this.frame+(delta?left/delta:0))/D.hz:
    (this.frame+1)/D.hz+(1-p.progress)*span/Math.max(.001,speed);
   p.end=Math.max(p.end,eta);
   if(p.progress>=1){c.at=p.b;c.arrive=p.end;c.trip=null}
  }
  this.frame++;
  if(this.frame%D.hz===0)this.step();
 }
 override step(){
  this.frame=(this.t+1)*D.hz;
  super.step();
  if(this.pending)this.dispatch();
 }
}
export function seat(seed:number,role:number){return (role+8-seed%8)%8}
// Repeatable human-input reel, using the same pedals and orders as live play.
export function replayInput(m:Driven){
 const i=m.seats[0];
 if(m.frame===R.phases[final][0]*D.hz){m.order(i,Input.Left);m.order(i,Input.Cab)}
 m.tick([Input.Gas]);
}
export function drivenTrace(seed:number){
 const m=new Driven(seed),trace=[m.hash()];
 while(!m.finished){m.step();trace.push(m.hash())}return trace;
}
