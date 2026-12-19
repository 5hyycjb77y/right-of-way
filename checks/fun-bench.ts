/** Run with zsh heavy.sh zsh checks/run.sh fun-bench [2|4|8|solo].
 * Sample the actual room implementations at their three-tick wire boundary.
 * These are proxies for activity, never measurements of a rendered screen.
 */
import assert from "node:assert/strict";
import {roomPlan,xlPlan,type Frame} from "../net/protocol";
import {Grid} from "../net/race";
import {Rolling,rollingLimit} from "../net/rolling";
import {position,rank} from "../royale/match";
import {DemoGame,planFor} from "../modes/demo-day/game";
import {rivalPlan,progress,elapsed} from "../modes/demo-day/rivals";
import {rotation} from "../modes/demo-day/sites";
import {XLRoom} from "../works-xl/room";
import {observeXL} from "../works-xl/observations";
import type {Observation} from "../highlights/pick";
import {Race,soloEnd} from "../prix/race";
import {survey} from "../prix/course";

const seed=5308,selection=process.argv[2]??"all";
assert(["all","2","4","8","solo"].includes(selection));
const round=(x:number)=>Math.round(x*100)/100;
class Sample{
 previous:number[]=[];lead=0;passes=0;moments=0;tail=0;quiet=0;maxQuiet=0;still=0;
 first:number|null=null;
 private prior="";private changed=false;
 constructor(readonly mode:string,readonly seats:number){}
 sample(tick:number,order:number[],positions:number[],events:number[],input:boolean){
  if(input&&this.first===null)this.first=round(Math.max(0,tick-3)/60);
  const last=this.previous.at(-1);
  let changes=0;
  if(this.previous.length>1){
   if(order[0]!==this.previous[0])this.lead++;
   for(let i=0;i<order.length;i++)for(let j=i+1;j<order.length;j++)
    if(this.previous.indexOf(order[i])>this.previous.indexOf(order[j]))changes++;
   this.passes+=changes;
   if(last!==undefined&&(order.at(-1)!==last||events.includes(last)))this.tail++;
  }
  const now=positions.join(",");
  this.moments+=events.length;
  this.changed||=this.prior!==now||!!events.length||!!changes;
  if(tick%60===0){
   this.still=this.changed?0:this.still+1;
   if(!this.changed)this.quiet++;
   this.maxQuiet=Math.max(this.maxQuiet,this.still);this.changed=false;
  }
  this.previous=order;this.prior=now;
 }
 finish(tick:number,done:boolean,finish:number[]|null,extra:Record<string,unknown>={}){
  const times=finish?.filter(n=>n>0)??[],perMin=(n:number)=>round(n*3600/tick),ranked=this.previous.length>1;
  console.log(JSON.stringify({seed,mode:this.mode,seats:this.seats,ticks:tick,firstInputS:this.first,
   leadPerMin:ranked?perMin(this.lead):null,passesPerMin:ranked?perMin(this.passes):null,
   spreadS:times.length>1?round((Math.max(...times)-Math.min(...times))/60):null,
   quietS:this.quiet,maxQuietS:this.maxQuiet,momentsPerMin:perMin(this.moments),
   lastMoments:ranked?this.tail:null,stalls:Number(!done),dnfs:finish?finish.length-times.length:null,...extra}));
 }
}
const gpEvents=new Set(["flip","contact","swap","scatter","reroute","warning","finish","pad","shortcut"]);
function raceSample(m:Sample,g:Race,seen:number,active:boolean){
 const events=g.events.slice(seen).filter(e=>gpEvents.has(e.kind)).map(e=>e.i);
 m.sample(g.tick,g.standings().map(r=>r.i),g.runners.map(r=>r.mm),events,active);
 return g.events.length;
}
function sampleRooms(n:number){
 const seats=Array.from({length:n},(_,i)=>i);
 // Pace mix comes from the inputs. Alternate seats hesitate at release and
 // coast briefly every twelve seconds. The others use native takeover bots.
 const lag=(i:number,t:number)=>i%2===1&&(t<15*i||t%720<12*i);
 for(const [name,game] of [
  ...([["Grand Prix",36000],["Dock Dash",720],["Sprint",1800]] as const).map(([mode,limit])=>
   [mode,new Grid(roomPlan(false,{seed,seats,limit},"fast","toybox-1"))] as const),
  ["Last Crew Rolling",new Rolling(roomPlan(true,{seed,seats,limit:rollingLimit},"fast","toybox-2"))],
  ...rotation.map((site,i)=>["Rivals · "+site,new DemoGame(rivalPlan(seed,seats,i+1,site))] as const),
  ["Co-op",new DemoGame(planFor(seed,seats))],["Seven Yards",new XLRoom(xlPlan(seed,seats))]
 ] as const){
  const m=new Sample(name,n),xl:Observation[]=[],old:number[]=[];
  let seen=0;
  while(!game.done&&game.tick<game.plan.limit){
   const t=game.tick;
   const f:Frame={seq:t/3,idle:0,keys:seats.map(()=>[0,0,0])};
   let mask=0;
   for(const i of seats){
    if(lag(i,t))continue;
    if(game instanceof XLRoom){const k=t%156===0?17:1;f.keys[i]=[k,1,1]}
    else mask|=1<<i;
   }
   game.record(f,mask);
   assert(game.tick>t,"clock froze in "+name);
   const active=f.keys.some(row=>row.some(Boolean));
   if(game instanceof Grid)seen=raceSample(m,game,seen,active);
   else if(game instanceof Rolling){
    const g=game.match,events=g.log.slice(seen).filter(e=>e.points>0||["knockout","toy","reposition"].includes(e.action));
    const order=g.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||rank(a,b)).map(c=>c.i);
    m.sample(g.frame,order,g.crews.flatMap(c=>{const p=position(c,g.frame/60);return [p.x,p.y]}),events.map(e=>e.i),active);
    seen=g.log.length;
   }else if(game instanceof XLRoom){
    const h=game.heat,events=h.events.slice(seen).map(e=>Number(e[1]));seen=h.events.length;
    const start=xl.length;observeXL(game,xl,old);
    events.push(...xl.slice(start).filter(e=>e.kind!=="xl-flag").map(e=>e.seat));
    m.sample(h.tick,h.order().map(c=>c.i),h.drivers.map(c=>c.s),events,active);
   }else{
    const banks=game.pair??[game.state],events=banks.flatMap((b,i)=>b.calls.filter(e=>e.tick>t&&["collapse","drop","clear","cut","tip"].includes(e.kind)).map(()=>i));
    const order=banks.map((_,i)=>i).sort((a,b)=>progress(banks[b])-progress(banks[a])||m.previous.indexOf(a)-m.previous.indexOf(b));
    m.sample(game.tick,order,banks.flatMap(b=>[progress(b),...b.machines.flatMap(c=>[c.x,c.z]),...b.piles.flatMap(p=>p.tiers.flatMap(c=>[c.x,c.z]))]),events,active);
   }
  }
  const sprint=name==="Sprint"||name==="Dock Dash",done=game.done||sprint&&game.tick===game.plan.limit;
  if(game instanceof Rolling)m.finish(game.tick,done,null,{knockouts:game.match.crews.filter(c=>c.ko).length});
  else if(game instanceof XLRoom)m.finish(game.tick,done,game.heat.drivers.map(c=>c.finish));
  else if(game instanceof Grid)m.finish(game.tick,done,sprint?null:game.runners.map(c=>c.finish));
  else m.finish(game.tick,done,game.pair?.map(q=>q.finished?elapsed(q):0)??[game.state.finished]);
 }
}
for(const n of [2,4,8])if(selection==="all"||selection===String(n))sampleRooms(n);
if(selection==="all"||selection==="solo"){
 const fit=survey(false);
 for(const idle of [false,true]){
  const m=new Sample(idle?"Solo · idle":"Solo · drive",1);
  const g=new Race({seed,soloEnd,round:1,grid:0,human:true,pick:"flatbed",items:true,bots:"fast",toys:"toybox-1",props:"props-1"},fit);
  let seen=0;
  while(!g.done&&g.tick<36000){
   const key=idle?0:g.runners[0].miss?2:1;
   g.step(key);
   if(g.tick%3===0||g.done)seen=raceSample(m,g,seen,!!key);
  }
  m.finish(g.tick,g.done,g.runners.map(c=>c.finish),{driverFinish:g.runners[0].finish});
 }
}
