import type {BotPace} from "../bot-pace";
import {isToyboxRule,type ToyboxRule} from "../toybox/rules";
import {createRollingToybox,pressRollingToy,rollingToyAnchored,rollingToyBlockedEdge,rollingToyBotAct,rollingToyEdgeScale,stepRollingToybox,type RollingToyboxState} from "../toybox/rolling";
import {digest} from "../spine/history";
import {R,final} from "./rules";
import {nodes,starts,edge,links,other,adj,path,radius,tree,posts,kiosk,depots,refuge,options,center,inward,duration,eta,type Offer} from "./roads";

type Trip={a:number,b:number,start:number,end:number,progress?:number};
type Job={kind:"board"|"depot"|"renew"|"scan",end:number};
export type RecordRow={t:number,i:number,wave:number,action:string,detail:string,points:number};
// Same rotating deal as Steady. Occupied seats always keep their original tier.
const fastTiers=[1,1,1,1,2,2,2,2];
function crew(i:number,seed:number,tiers=R.tiers){
 const role=(i+seed%8)%8;
 return {i,role,rig:role,skill:tiers[(i+Math.floor(seed/8))%8],at:starts[i],score:0,last:Infinity,
  trip:null as Trip|null,job:null as Job|null,arrive:0,box:0,out:0,total:0,ko:"",gone:-1,
  offers:[] as Offer[],pick:0,visited:[] as number[],release:0,credit:false,done:false,
  target:-1,depot:-1,detour:false,checked:false,renew:false,voucher:false,spent:false,extra:0,expires:0,
  estimate:0,entry:0,escape:false,queued:false};
}
export type Crew=ReturnType<typeof crew>&{axle?:{x:number;y:number;r:number;h:number;v:number;steer:number;backOut?:number}};
export function position(c:Crew,t:number){
 if(c.axle){const {x,y,r}=c.axle;return {x,y,r}}
 if(!c.trip)return {...nodes[c.at],r:radius[c.at]};
 const {a,b,start,end}=c.trip,f=c.trip.progress??Math.max(0,Math.min(1,(t-start)/(end-start))),len=links[edge(a,b)].len;
 return {x:nodes[a].x+(nodes[b].x-nodes[a].x)*f,y:nodes[a].y+(nodes[b].y-nodes[a].y)*f,r:Math.min(radius[a]+f*len,radius[b]+(1-f)*len)};
}
function rand(...keys:number[]){
 let h=2166136261;for(const k of keys){h=Math.imul(h^k,16777619);h^=h>>>13}
 h=Math.imul(h^(h>>>16),0x45d9f3b);return ((h^(h>>>16))>>>0)/4294967296;
}
export function runTrace(seed:number){
 const m=new Match(seed),trace=[m.hash()];
 while(!m.finished){m.step();trace.push(m.hash())}
 return trace;
}
export function rank(a:Crew,b:Crew){return b.score-a.score||a.total-b.total||(a.last===b.last?0:a.last-b.last)}
export class Match{
 t=-1;wave=-1;active=-1;finished=false;winner=-1;
 stock=R.stock.slice();crews:Crew[];log:RecordRow[]=[];
 bids:{i:number,lag:number}[]=[];claims:{i:number,id:number,time:number,entry:number}[]=[];
 toybox?:RollingToyboxState;
 constructor(public seed:number,public seats:number[]=[],public renewalWorks=true,defer=false,bots?:BotPace,toys?:ToyboxRule){
  if(toys!==undefined&&!isToyboxRule(toys))throw Error("Incompatible toys rule");
  this.crews=starts.map((_,i)=>crew(i,seed,bots==="fast"&&!seats.includes(i)?fastTiers:R.tiers));
  if(toys==="toybox-2")this.toybox=createRollingToybox(seed);
  if(!defer)this.step();
 }
 hash(){return digest(this)}
 get live(){return this.crews.filter(c=>!c.ko)}
 get deadline(){return this.wave===final?R.horn:R.phases[this.wave][1]}
 get limit(){return this.active<0?Infinity:R.phases[this.active][2]}
 grace(c:Crew){return (R.phases[this.active]?.[3]??0)+c.extra+(this.t<c.expires?R.recovery:0)}
 mark(c:Crew,action:string,detail="",points=0,t=this.t,wave=this.wave){
  c.score+=points;this.log.push({t,i:c.i,wave:wave+1,action,detail,points});
 }
 cured(u:number,v:number){
  return this.active>=0&&radius[u]>this.limit&&radius[v]>this.limit&&this.t>=R.phases[this.active][1]+R.cure;
 }
 can(u:number,v:number){
  if(this.toybox&&rollingToyBlockedEdge(this,u,v))return false;
  return !this.cured(u,v)&&!this.crews.some(({trip:p})=>p&&p.end>this.t&&
   ((p.a===v&&p.b===u)||(p.a===u&&p.b===v&&this.t-p.start<R.gap)));
 }
 move(c:Crew,to:number){
  if(this.toybox&&rollingToyAnchored(this,c))return;
  c.target=to;if(to===c.at)return;
  const a=c.at,b=path(a,to)[1],start=this.t;
  if(!this.can(a,b)){c.queued=true;return}
  let end=start+duration(a,b,c.rig,c.skill)*(this.toybox?rollingToyEdgeScale(this,c,a,b,true):1);
  if(2*R.widths[c.rig]+R.buffer>links[edge(a,b)].width)for(const {trip:p} of this.crews)
   if(p&&p.a===a&&p.b===b&&p.end>start)end=Math.max(end,p.end+R.tail);
  c.trip={a,b,start,end};
 }
 reaction(c:Crew,lag:number,ann:number){return ann+lag-(c.credit?R.aid:0)}
 releaseFor(c:Crew,early:number,ready:number){return early}
 ticketPoints(c:Crew,p:Offer){
  return p.points+(c.rig<2&&R.carryWaves.includes(this.wave)?R.bonus:0)+(c.credit&&R.creditWaves.includes(this.wave)?R.bonus:0);
 }
 plan(c:Crew){
  const k=this.wave,[ann,cut]=R.phases[k],last=k===final,human=this.seats.includes(c.i);
  const slow=c.rig<2,a=c.trip?.b??c.at,ready=Math.max(this.t,Math.ceil(c.trip?.end??0));
  const random=(key:number,id=0)=>rand(this.seed,c.i,k,key,id);
  c.credit=isFinite(c.last)&&Math.max(...this.live.map(x=>x.score))-c.score>=R.deficit;
  const [lo,hi]=(last?R.finalWaits:R.waits)[c.skill];
  const lag=(lo+random(1)*(hi-lo))*(last?R.finalLag*(slow?R.slowLag:1):R.lag);
  const early=Math.max(ready,ann+(slow?R.slowNotice:R.notice));
  c.release=human?ready:Math.max(ready,this.reaction(c,lag,ann));
  const opts=options(a,k,c.rig,c.skill,ready);
  if(slow||last){
   const late=options(a,k,c.rig,c.skill,c.release);
   if(late.length<(last?posts.length:1))c.release=this.releaseFor(c,early,ready);
  }
  c.done=false;c.pick=0;c.escape=false;c.renew=false;c.target=-1;
  if(last){
   c.offers=posts;
   if(!human){
    const power=random(2);
    const cost=(p:Offer)=>R.travelWeight*(eta(a,p.id,c.rig,c.skill,c.release)-c.release)+random(3,p.id)*R.variance+
     (p.id===posts[2].id?R.premium-R.risk*power:0);
    c.pick=posts.map((_,i)=>i).sort((i,j)=>cost(posts[i])-cost(posts[j]))[0];
    c.renew=this.eligible(c)&&c.pick===2&&random(4)<R.kioskChance;
   }
  }else{
   const want=(R.aim+R.spread*random(5))*(cut-ann),wing=(k+c.i+Math.floor(this.seed/64))%2?1:-1;
   const cost=(p:typeof opts[number])=>Math.abs(p.arrival-ready-want)+((nodes[p.id].x-nodes[center].x)*wing>=0?0:R.bank)+random(6,p.id)*R.jitter;
   const fresh=opts.filter(p=>!c.visited.includes(p.id));
   const best=(fresh.length?fresh:opts).slice().sort((x,y)=>cost(x)-cost(y))[0];
   c.offers=best?[best,...opts.filter(p=>p.id!==best.id).slice(0,2)]:[];
  }
  if(c.rig<2&&!c.checked&&this.t<R.depotUntil&&c.depot<0){
   const d=tree(a).dist;
   c.depot=depots.filter(n=>d[n]>=R.minimum).sort((u,v)=>d[u]-d[v])[0];
   c.detour=!human&&this.depotPossible(c);
  }
  this.estimate(c);
 }
 estimate(c:Crew){
  const p=c.offers[c.pick],a=c.trip?.b??c.at;
  // Measure the full scheduled leg once. Re-routing never erases elapsed wait.
  c.estimate=p?eta(a,p.id,c.rig,c.skill,c.release)-c.release:0;
 }
 eligible(c:Crew){return this.wave===final&&this.t+R.kioskStop<=R.renewUntil&&isFinite(c.last)&&!c.voucher&&!c.spent&&!c.done}
 depotPossible(c:Crew){
  return c.rig<2&&!c.checked&&c.depot>=0&&this.t<R.depotUntil&&eta(c.at,c.depot,c.rig,c.skill,this.t)+R.board<=R.depotLimit;
 }
 choose(i:number,button:number){
  const c=this.crews[i];
  if(!this.seats.includes(i)||c.ko||c.job||c.done||this.finished||this.t>=this.deadline)return false;
  if(button===3){
   if(this.toybox&&pressRollingToy(this,c))return true;
   if(this.eligible(c))c.renew=!c.renew;
   else if(this.depotPossible(c))c.detour=!c.detour;
   else return false;
  }else{
   if(button!==4&&!c.offers[button])return false;
   c.pick=button;c.detour=false;c.renew=false;c.release=this.t;this.estimate(c);
  }
  this.mark(c,"order",button===3?"kiosk / depot":c.offers[button]?.name??"refuge");return true;
 }
 settle(c:Crew){
  const t=this.t;
  if(c.trip&&c.trip.end<=t){c.at=c.trip.b;c.arrive=c.trip.end;c.trip=null}
  if(!c.job||c.job.end>t)return;
  const {kind,end}=c.job;c.job=null;c.arrive=end;
  if(kind==="board"){c.rig=R.stock[depots.indexOf(c.at)];this.mark(c,"board",R.roles[c.rig],0,end);return}
  if(kind==="depot"){c.expires=end+R.expires;this.mark(c,"depot grace","",0,end);return}
  if(kind==="renew"){c.voucher=true;this.mark(c,"renewal","",0,end);return}
  const k=this.wave,p=c.offers[c.pick];c.last=end;c.done=true;c.visited.push(p.id);
  const add=this.ticketPoints(c,p);
  this.mark(c,"receipt",p.name,add,end);
  if(k===final){
   this.claims.push({i:c.i,id:p.id,time:end,entry:c.entry});c.escape=p.id===posts[2].id;
  }else this.bids.push({i:c.i,lag:end-R.phases[k][0]-c.estimate-p.hold});
 }
 awards(){
  if(this.bids.length){
   const best=Math.min(...this.bids.map(b=>b.lag)),ties=this.bids.filter(b=>b.lag===best&&!this.crews[b.i].ko);
   if(ties.length===1)this.mark(this.crews[ties[0].i],"efficiency","",R.efficiency);
  }
  this.bids=[];
 }
 observe(c:Crew){
  const outside=position(c,this.t).r>this.limit+1e-8;
  if(!outside){c.out=c.box=c.extra=0;return}
  if(this.toybox&&rollingToyAnchored(this,c))return;
  c.out++;c.total++;
  const stuck=c.trip&&this.cured(c.trip.a,c.trip.b);
  c.box=!c.trip&&adj[c.at].every(e=>!this.can(c.at,other(e,c.at)))?c.box+1:0;
  if(!stuck&&c.box<R.box&&c.voucher&&c.out>=this.grace(c)){
   c.voucher=false;c.spent=true;if(this.renewalWorks)c.extra=R.recovery;
   this.mark(c,"redeemed","",0,this.t,this.active);
  }
  c.ko=stuck?"Concrete":c.box>=R.box?"Boxed in":c.out>=this.grace(c)?"Zone":"";
  if(c.ko){c.gone=this.t;this.mark(c,"knockout",c.ko,0,this.t,this.active)}
 }
 act(c:Crew){
  if(c.job||c.trip)return;
  if(this.toybox){
   rollingToyBotAct(this,c);
   if(rollingToyAnchored(this,c))return;
  }
  c.queued=false;const t=this.t;
  if(c.detour){
   if(!this.depotPossible(c))c.detour=false;
   else if(c.at!==c.depot)return this.move(c,c.depot);
   else{
    const id=depots.indexOf(c.at),available=this.stock[id]>=0;
    this.stock[id]=-1;c.checked=true;c.detour=false;c.job={kind:available?"board":"depot",end:t+R.board};return;
   }
  }
  if(t<c.release)return;
  if(c.renew){
   if(!this.eligible(c))c.renew=false;
   else if(c.at!==kiosk)return this.move(c,kiosk);
   else{c.renew=false;c.job={kind:"renew",end:t+R.kioskStop};return}
  }
  const p=c.offers[c.pick];
  if(c.escape&&c.at!==inward)return this.move(c,inward);
  if(c.pick===4)return this.move(c,refuge(c.at,this.wave));
  if(!c.done&&p&&t<this.deadline){
   if(c.at!==p.id)return this.move(c,p.id);
   const start=Math.max(p.open,c.arrive,c.release);
   if(start>t)return;
   if(start+p.hold<=this.deadline){c.entry=c.arrive;c.job={kind:"scan",end:start+p.hold};return}
  }
  if(c.out)return this.move(c,refuge(c.at,this.active));
 }
 pending=false;
 dispatch(){
  this.pending=false;
  const priority=(c:Crew)=>(c.i+this.t+this.seed)%8;
  for(const c of this.live.sort((a,b)=>priority(a)-priority(b)))this.act(c);
 }
 step(){
  if(this.finished)return;
  if(this.pending)this.dispatch();
  this.t++;
  if(this.toybox)stepRollingToybox(this);
  for(const c of this.live)this.settle(c);
  const next=R.phases.findIndex(p=>p[0]===this.t);
  if(next>=0){
   this.awards();this.wave=next;
   for(const c of this.live)this.plan(c);
  }
  if(R.phases[this.active+1]?.[1]===this.t)this.active++;
  if(this.t===R.horn)for(const p of posts){
   const claims=this.claims.filter(x=>x.id===p.id&&!this.crews[x.i].ko).sort((a,b)=>a.time-b.time||a.entry-b.entry);
   const [a,b]=claims;
   if(a&&(!b||a.time!==b.time||a.entry!==b.entry))this.mark(this.crews[a.i],"first",p.name,R.claim);
  }
  for(const c of this.live)this.observe(c);
  const alive=this.live;
  if(this.t>=R.end||alive.length<=1&&this.t>=R.lastStanding){
   this.finished=true;alive.sort(rank);
   if(alive.length&&(!alive[1]||rank(alive[0],alive[1])))this.winner=alive[0].i;
   return;
  }
  this.pending=next>=0&&this.live.some(c=>this.seats.includes(c.i));
  if(!this.pending)this.dispatch();
 }
}
