import type {BotPace} from "../bot-pace";
import {Race,type Config,type Event,type Runner,elapsed} from "../prix/race";
import {survey,rigs,type Survey} from "../prix/course";
import {Match,position,rank,type Crew,type RecordRow} from "../royale/match";
import {Driven,Input} from "../royale/driven";
import {R,final} from "../royale/rules";
import {nodes,links,edge} from "../royale/roads";
import {createGame} from "../net/game";
import {Grid} from "../net/race";
import type {Tape} from "../net/protocol";
import type {Actor,Basis,Frame,Mark,MarkKind,Recorded} from "./director";

const HZ=60;
let works:Survey|undefined,bell:Survey|undefined;
const layout=(isBell:boolean)=>isBell?(bell??=survey(true)):(works??=survey(false));
const isId=(id:unknown):id is string=>typeof id==="string"&&/^[a-f0-9]{64}$/.test(id);
export interface GpTape{
 format:"row/works-pit-1";config:Config;course:string;inputs:number[];events:Event[];final:string;itemRules?:1|2;
}
export interface ClassicTape{
 format:"row/director-classic/1";seed:number;seats:number[];bots?:BotPace;
 orders:{at:number;seat:number;order:number}[];hashes:string[];events:RecordRow[];final:string;
}
type RollWord={held:number[];orders:{seat:number;order:Input}[]};
export interface DrivenTape{
 format:"row/director-driven/1";seed:number;seats:number[];bots?:BotPace;controls:RollWord[];
 checkpoints:{tick:number;hash:string}[];events:RecordRow[];final:string;
}
export function recordClassic(seed:number,bots?:BotPace):ClassicTape{
 const m=new Match(seed,[],true,false,bots);
 const hashes=[m.hash()];
 while(!m.finished){m.step();hashes.push(m.hash())}
 return {format:"row/director-classic/1",seed,seats:[],bots,orders:[],hashes,events:m.log,final:m.hash()};
}
function applyDrive(m:Driven,word:RollWord){
 if(word.held.length!==m.seats.length||word.held.some(k=>!Number.isInteger(k)||k<0||k>3))throw Error("Wrong Driven input shape");
 for(const o of word.orders){
  if(!m.seats.includes(o.seat)||![Input.Left,Input.Right,Input.Cab,Input.Safe].includes(o.order))throw Error("Wrong Driven order");
  m.order(o.seat,o.order);
 }
 m.tick(word.held);
}
export function recordDriven(seed:number,seat:number,bots?:BotPace):DrivenTape{
 const m=new Driven(seed,[seat],true,bots),controls:RollWord[]=[],checkpoints=[{tick:m.frame,hash:m.hash()}];
 const held=[Input.Gas];
 while(!m.finished){
  const orders=m.frame===R.phases[final][0]*HZ?[{seat,order:Input.Left},{seat,order:Input.Cab}]:[];
  const word={held,orders};controls.push(word);applyDrive(m,word);
  if(m.frame%HZ===0)checkpoints.push({tick:m.frame,hash:m.hash()});
 }
 return {format:"row/director-driven/1",seed,seats:[seat],bots,controls,checkpoints,events:m.log,final:m.hash()};
}
const body=(race:Race,r:Runner):Actor=>{
 const {h,...p}=race.pose(r),at={x:p.x,y:p.y,z:p.z};
 return {seat:r.i,rig:r.c.def.type,at,headingDeg:h,layers:r.c.def.layers,speed:r.speed,active:!r.finish};
};
const distance=(a:Actor,b:Actor)=>Math.round(Math.hypot(a.at.x-b.at.x,a.at.y-b.at.y));
// Presentation proxy, not a travel certificate: same-route nearly parallel
// vehicles and the longest declared body layers, along the first heading.
function longitudinalGap(a:Actor,b:Actor){
 const d=((a.headingDeg-b.headingDeg+540)%360)-180;
 const h=a.headingDeg*Math.PI/180,c=Math.cos(h),s=Math.sin(h),
  x=b.at.x-a.at.x,y=b.at.y-a.at.y,area=x*c+y*s;
 if(Math.abs(d)>15||Math.abs(-x*s+y*c)>1800||Math.abs(a.at.z-b.at.z)>400)return undefined;
 const backward=(v:Actor)=>Math.min(...v.layers.map(l=>l.x[0]));
 const forward=(v:Actor)=>Math.max(...v.layers.map(l=>l.x[1]));
 return Math.round(Math.abs(area)+backward(area>=0?b:a)-forward(area>=0?a:b));
}
class Capture{
 frames:Frame[]=[];timeline:Mark[]=[];
 previousOrder:number[]=[];
 gateClose=new Map<string,number>();
 lastLead=-10000;
 n=0;
 constructor(readonly id:string,readonly mode:string){}
 mark(tick:number,seat:number,kind:MarkKind,basis:Basis,stream:string,ordinal:number,patch:Partial<Mark>={}){
  this.timeline.push({tick,seat,kind,basis,source:{stream,ordinal,basis},...patch});
 }
 raceFrame(race:Race,capturePose=true){
  const tick=race.tick,actors=race.runners.map(r=>body(race,r));
  if(capturePose)this.frames.push({tick,actors});
  const standings=race.standings(),order=standings.map(r=>r.i);
  const canMove=(i:number)=>{const r=race.runners[i];return !!r&&r.gate>0&&!r.finish&&r.speed>0};
  const former=this.previousOrder[0],leader=order[0];
  if(former!==undefined&&leader!==undefined&&leader!==former&&canMove(leader)&&canMove(former)&&tick-this.lastLead>=60){
   this.mark(tick,leader,"lead","game-rule","gp-standings",this.n++,{rival:former,gapMm:distance(actors[leader]!,actors[former]!)});
   this.lastLead=tick;
  }
  for(const [j,k] of order.entries()){
   if(!this.previousOrder.length||this.previousOrder.indexOf(k)<=j||!canMove(k))continue;
   const r=race.runners[k]!;
   for(const l of order.slice(j+1)){
    const b=race.runners[l]!;
    if(this.previousOrder.indexOf(l)>this.previousOrder.indexOf(k)||!canMove(l)||b.gate!==r.gate||b.route!==r.route)continue;
    const gap=distance(actors[k]!,actors[l]!);
    if(gap<=4500)this.near(tick,k,l,"overtake",gap,race.fit.gates[r.gate]?.name??"Track","game-rule","gp-standings");
   }
  }
  this.previousOrder=order;
  for(let i=0;i<race.runners.length;i++){
   const a=race.runners[i]!,gate=race.fit.gates[a.gate];
   if(!gate?.centre||a.finish||a.gate===0||a.route<0)continue;
   if(Math.hypot(actors[i]!.at.x-gate.centre.x,actors[i]!.at.y-gate.centre.y)>10000)continue;
   for(let j=i+1;j<race.runners.length;j++){
    const b=race.runners[j]!;
    if(b.gate!==a.gate||b.finish||b.route!==a.route||b.route<0||Math.max(a.speed,b.speed)<1000)continue;
    const gap=longitudinalGap(actors[i]!,actors[j]!);
    if(gap!==undefined&&gap>0&&gap<=1500)this.near(tick,i,j,"near-miss",gap,gate.name,"sampled","gp-presence");
   }
  }
 }
 private near(tick:number,seat:number,rival:number,kind:"near-miss"|"overtake",gapMm:number,choke:string,basis:Basis,stream:string){
  const key=`${kind}/${seat}/${rival}`;
  if(tick-(this.gateClose.get(key)??-10000)<240)return;
  this.mark(tick,seat,kind,basis,stream,this.n++,{rival,gapMm,choke});
  this.gateClose.set(key,tick);
 }
 raceEvents(race:Race){
  const ranked=race.standings();
  for(const [ordinal,e] of race.events.entries()){
   const proof=e.proof;
   const src=(basis:Basis)=>({stream:"gp-events",ordinal,basis,proofId:proof?.id,witnessId:proof?.contact});
   if(e.kind==="contact"&&proof?.state==="blocked"&&isId(proof.id)&&proof.contact&&proof.witness){
    this.mark(e.tick,e.i,"blocked","certified","gp-events",ordinal,{source:src("certified")});
   }else if(e.kind==="hold"||e.kind==="contact"){
    this.mark(e.tick,e.i,"refusal","not-proven","gp-events",ordinal,{source:src("not-proven")});
   }else if(e.kind==="gate"){
    const basis=proof?.state==="clear"&&isId(proof.id)?"certified":"game-rule";
    this.mark(e.tick,e.i,"gate-pass",basis,"gp-events",ordinal,{source:src(basis)});
   }else if(e.kind==="finish"){
    this.mark(e.tick,e.i,"finish","game-rule","gp-events",ordinal,{winner:race.done&&ranked[0]?.i===e.i});
   }else if(["service","adjust","release","swap"].includes(e.kind)){
    this.mark(e.tick,e.i,"pit","game-rule","gp-events",ordinal);
   }else if(e.kind==="wall"){
    this.mark(e.tick,e.i,"foam","game-rule","gp-events",ordinal);
   }else if(e.kind==="tag"){
    this.mark(e.tick,e.i,"survey-hold","game-rule","gp-events",ordinal);
   }else if(e.order!==undefined&&e.use&&["ping","warning","wash","sweep"].includes(e.kind)){
    this.mark(e.tick,e.i,"item","game-rule","gp-events",ordinal);
   }
  }
  for(let i=1;i<ranked.length;i++){
   const a=ranked[i-1]!,b=ranked[i]!;
   if(!a.finish||!b.finish)continue;
   const gap=Math.abs(elapsed(a)-elapsed(b));
   if(gap>30)continue;
   const ordinal=race.events.findIndex(e=>e.kind==="finish"&&e.i===b.i);
   const secondOrdinal=race.events.findIndex(e=>e.kind==="finish"&&e.i===a.i);
   if(ordinal>=0&&secondOrdinal>=0)this.mark(Math.max(a.finish,b.finish)-1,a.i,"photo-finish","game-rule","gp-events",ordinal,{rival:b.i,deltaTicks:gap});
  }
 }
 rollingFrame(m:Match,tick:number,headings:number[]){
  const actors=m.crews.map(c=>rollingActor(c,tick,headings));
  this.frames.push({tick,actors});
  const contenders=m.live.slice().sort((a,b)=>rank(a,b)||a.i-b.i);
  const order=contenders.map(c=>c.i),leader=order[0],former=this.previousOrder[0];
  if(leader!==undefined&&former!==undefined&&leader!==former&&tick-this.lastLead>=60&&rank(m.crews[leader]!,m.crews[former]!)<0){
   this.mark(tick,leader,"lead","game-rule","rolling-standings",this.n++,{rival:former});
   this.lastLead=tick;
  }
  this.previousOrder=order;
  for(let i=0;i<m.crews.length;i++){
   const a=m.crews[i]!;
   if(a.ko||!a.trip)continue;
   const e=edge(a.trip.a,a.trip.b);
   if(e===undefined)continue;
   for(let j=i+1;j<m.crews.length;j++){
    const b=m.crews[j]!;
    if(b.ko||!b.trip||edge(b.trip.a,b.trip.b)!==e||R.widths[a.rig]!+R.widths[b.rig]!+R.buffer<=links[e]!.width)continue;
    const gap=distance(actors[i]!,actors[j]!);
    if(gap>=100&&gap<=2800)this.near(tick,i,j,"near-miss",gap,"narrow road","sampled","rolling-presence");
   }
  }
 }
 rollingEvents(m:Match,end:number){
  for(const [ordinal,e] of m.log.entries()){
   const t=Math.max(0,Math.min(end,Math.round(e.t*HZ)));
   if(e.action==="receipt")this.mark(t,e.i,"receipt","game-rule","rolling-log",ordinal);
   else if(e.action==="board"||e.action==="renewal"||e.action==="redeemed")this.mark(t,e.i,"pit","game-rule","rolling-log",ordinal);
   else if(e.action==="knockout"&&e.detail==="Zone")this.mark(t,e.i,"zone-close","game-rule","rolling-log",ordinal);
  }
  if(m.winner>=0)this.mark(end,m.winner,"finish","game-rule","rolling-result",0,{winner:true});
 }
 output(final:string,endTick:number,obstacles:Survey["obstacles"]):Recorded{
  const timeline=this.timeline.filter(m=>m.tick>=0&&m.tick<=endTick)
   .sort((a,b)=>a.tick-b.tick||a.seat-b.seat||a.kind.localeCompare(b.kind)||a.source.ordinal-b.source.ordinal);
  return {id:this.id,mode:this.mode,nativeDigest:final,endTick,frames:this.frames,timeline,obstacles};
 }
}
function rollingActor(c:Crew,tick:number,headings:number[]):Actor{
 const p=position(c,tick/HZ);
 if(c.trip){
  const u=nodes[c.trip.a]!,v=nodes[c.trip.b]!;
  headings[c.i]=Math.atan2(v.y-u.y,v.x-u.x)*180/Math.PI;
 }
 const rig=R.roles[c.rig]!.toLowerCase();
 // Driven's renderer uses the same Flatbed layers as a stand-in for Mixer.
 const def=rig==="mixer"?rigs[0]:rigs.find(d=>d.type===rig);
 if(!def)throw Error("Missing authored rig layers");
 return {seat:c.i,rig,at:{x:p.x*1000,y:p.y*1000,z:0},headingDeg:headings[c.i]??0,layers:def.layers,speed:c.trip?1:0,active:!c.ko};
}
const jsonEqual=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function replayGp(tape:GpTape,trace?:readonly string[]):Recorded{
 const fit=layout(!!tape.config.bell),itemPolicy=tape.config.items&&tape.itemRules!==2?"archive-items1":"last-gate";
 if(tape.format!=="row/works-pit-1"||tape.course!==fit.id||!tape.inputs.length||(trace&&trace.length!==tape.inputs.length))throw Error("Unmatched GP tape shape or track");
 const r=new Race(tape.config,fit,"",itemPolicy),c=new Capture("gp-items","Grand Prix / items");
 c.raceFrame(r);
 for(const [i,k] of tape.inputs.entries()){
  if(r.done||!Number.isInteger(k)||k<0||k>(tape.config.items?262143:32767))throw Error("Unexpected GP input at "+i);
  r.step(k);r.sync();
  if(trace&&r.fingerprint()!==trace[i])throw Error("Unmatched GP tick "+r.tick);
  if(r.tick%2===0||r.done)c.raceFrame(r);
 }
 if(r.fingerprint()!==tape.final||!r.done||!jsonEqual(r.events,tape.events))throw Error("Unmatched GP finish or events");
 c.raceEvents(r);
 return c.output(r.fingerprint(),r.tick,fit.obstacles);
}
export function replayClassic(tape:ClassicTape):Recorded{
 if(tape.format!=="row/director-classic/1"||!tape.hashes.length)throw Error("Wrong Classic tape");
 const m=new Match(tape.seed,tape.seats,true,false,tape.bots),h:number[]=[],c=new Capture("rolling-classic","Last Crew Rolling / Classic");
 let i=0,j=0;
 for(;;){
  if(m.hash()!==tape.hashes[i++])throw Error("Unmatched Classic tick "+m.t);
  c.rollingFrame(m,m.t*HZ,h);
  if(m.finished)break;
  for(;tape.orders[j]?.at===m.t;j++){const o=tape.orders[j]!;if(!m.choose(o.seat,o.order))throw Error("Refused recorded Classic order")}
  // Classic's simulation steps in whole seconds; its native position()
  // interpolates the current trip at the in-between display samples.
  for(let d=2;d<HZ;d+=2)c.rollingFrame(m,m.t*HZ+d,h);
  m.step();
 }
 if(i!==tape.hashes.length||j!==tape.orders.length||m.hash()!==tape.final||!jsonEqual(m.log,tape.events))throw Error("Unmatched Classic finish or log");
 c.rollingEvents(m,m.t*HZ);
 return c.output(m.hash(),m.t*HZ,layout(false).obstacles);
}
export function replayDriven(tape:DrivenTape):Recorded{
 if(tape.format!=="row/director-driven/1"||!tape.controls.length)throw Error("Wrong Driven tape");
 const m=new Driven(tape.seed,tape.seats,true,tape.bots),h:number[]=[],c=new Capture("rolling-driven","Last Crew Rolling / Driven");
 let i=0;
 const check=()=>{if(tape.checkpoints[i]?.tick!==m.frame||tape.checkpoints[i++]?.hash!==m.hash())throw Error("Unmatched Driven checkpoint "+m.frame)};
 check();c.rollingFrame(m,m.frame,h);
 for(const w of tape.controls){
  if(m.finished)throw Error("Trailing Driven input");
  applyDrive(m,w);
  if(m.frame%HZ===0)check();
  if(m.frame%2===0||m.finished)c.rollingFrame(m,m.frame,h);
 }
 if(!m.finished||i!==tape.checkpoints.length||m.hash()!==tape.final||!jsonEqual(m.log,tape.events))throw Error("Unmatched Driven finish or log");
 c.rollingEvents(m,m.frame);
 return c.output(m.hash(),m.frame,layout(false).obstacles);
}
export function replayRoom(tape:Tape):Recorded{
 const g=createGame(tape.plan),h:number[]=[],c=new Capture("room-assisted","Room replay");
 if(tape.frames.length*3!==tape.hashes.length)throw Error("Incomplete room tape");
 if(g instanceof Grid)c.raceFrame(g);else c.rollingFrame(g.match,g.tick,h);
 for(const [i,frame] of tape.frames.entries()){
  if(frame.seq!==i)throw Error("Unordered room tape");
  const hashes=g.play(frame);
  if(hashes.length!==3||hashes.some((x,j)=>x!==tape.hashes[3*i+j]))throw Error("Unmatched room frame "+i);
  if(g instanceof Grid)c.raceFrame(g);else c.rollingFrame(g.match,g.tick,h);
 }
 if(g instanceof Grid)c.raceEvents(g);else c.rollingEvents(g.match,g.tick);
 for(const [i,t] of (tape.transfers??[]).entries()){
  if(!tape.plan.seats.includes(t.seat)||!Number.isSafeInteger(t.tick)||t.tick<1||t.tick>g.tick)throw Error("Invalid transfer");
  c.mark(t.tick,t.seat,t.rule==="takeover"?"away":"handback","game-rule","room-transfers",i);
 }
 return c.output(g.fingerprint(),g.tick,g instanceof Grid?g.fit.obstacles:layout(false).obstacles);
}
