import type {Event} from "../prix/race";
import type {RecordRow} from "../royale/match";
import type {LogEntry} from "../spine/contract";
import {caption,type Cue,type XLCue,type Unit} from "./captions";
export type Observation={tick:number;seat:number;kind:XLCue|"carnage"|"collapse"|"late-pass"|"crew-group"|"last-place";value:number;rival?:number;bank?:number};
export type ReplayLog={mode:"gp"|"rolling"|"yard"|"xl";seed:number;endTick:number;rigs:readonly string[];completedDemo?:true;
 gp?:readonly Event[];rolling?:readonly RecordRow[];observations?:readonly Observation[];
 spine?:readonly LogEntry[];crewIds?:readonly string[]};
export type Source={stream:"gp"|"rolling"|"observations"|"spine";ordinal:number;row:unknown;field:string};
type Fact={basis:"certified"|"sampled"|"game-rule";value:number;unit:Unit;function:string;sources:Source[]};
type Pick={cue:Cue;tick:number;seat:number;fact:Fact;count:number;closeness:number};
export type Moment=Readonly<Pick&{startTick:number;endTick:number;caption:string;shareLine:string}>;
export type Options={recent?:readonly Cue[]};
const priorities:Record<Cue,number>={"certified-squeeze":0,"certified-block":0,"boxed-tagout":0,"photo-finish":1,
 "freight-stop":1,"bridge-beat":0,"gate-lead":1,"xl-flag":3,
 carnage:1,collapse:1,"rolling-knockout":1,comeback:1,"late-pass":2,foam:2,"crew-group":3};
const rec=(x:unknown):Record<string,unknown>=>x!==null&&typeof x==="object"?x as Record<string,unknown>:{};
const nonnegative=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
const round=(x:number)=>Math.round(x*100)/100;
const receipt=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const src=(stream:Source["stream"],ordinal:number,row:unknown,field:string):Source=>({stream,ordinal,row,field});
export function pick(log:ReplayLog,options:Options={}):Moment[]{
 // Only a completed demolition can borrow its entire short tape. A yard
 // drill, an interrupted shift or an unverified partial replay cannot.
 if(!Number.isSafeInteger(log.endTick)||log.endTick<3||
    log.endTick<600&&!(log.mode==="yard"&&log.completedDemo))return [];
 const all:Pick[]=[];
 const add=(cue:Cue,tick:number,seat:number,basis:Fact["basis"],value:number,unit:Unit,fn:string,sources:Source[],count=1,closeness=0)=>{
  if(log.endTick<600&&cue!=="collapse")return;
  if(Number.isSafeInteger(tick)&&tick>=0&&tick<=log.endTick&&Number.isSafeInteger(seat)&&seat>=0&&seat<log.rigs.length&&nonnegative(value))
   all.push({cue,tick,seat,count,closeness,fact:{basis,value,unit,function:fn,sources}});
 };
 const last=new Map<number,{o:Observation;s:Source}>();
 for(const [i,o] of (log.observations??[]).entries()){
  const s=src("observations",i,o,"value");
  if(log.mode==="xl"&&Number.isSafeInteger(o.value)&&o.value>=0){
   if(o.kind==="freight-stop"&&o.value<=250)
    add(o.kind,o.tick,o.seat,"sampled",o.value,"mm","T05 stop line less cab progress, rounded up",[s],1,1-o.value/250);
   if(o.kind==="bridge-beat"&&o.value<=90)
    add(o.kind,o.tick,o.seat,"sampled",round(o.value/60),"s","Sampled ticks from rear clearance to closure",[s],1,1-o.value/90);
   if(o.kind==="gate-lead"&&o.value<=12&&o.rival!==undefined&&o.rival!==o.seat&&log.rigs[o.rival])
    add(o.kind,o.tick,o.seat,"sampled",o.value,"m","Lead reversal at a Seven Yards arch",[s],2,1-o.value/12);
   if(o.kind==="xl-flag"&&o.value===o.tick)
    add(o.kind,o.tick,o.seat,"game-rule",round(o.value/60),"s","First Seven Yards finish tick",[s]);
  }
  // Rank drops by their actual points. The caption still reports time.
  if(o.kind==="collapse"&&Number.isFinite(o.value))add(o.kind,o.tick,o.seat,"game-rule",round(o.tick/60),"s","Demo Day collapse",[{...s,field:"tick"}],1,o.value/100);
  if(o.kind==="carnage"&&log.mode==="gp"&&Number.isSafeInteger(o.value)&&o.value>0)
   add(o.kind,o.tick,o.seat,"game-rule",o.value,"props","RaceProps.biggest",[s],o.value,o.value/6);
  if(o.kind==="last-place")last.set(o.seat,{o,s});
  if(o.kind==="late-pass"&&Number.isInteger(o.value)&&o.value>0&&o.value<=200&&o.rival!==undefined&&o.rival!==o.seat)
   add(o.kind,o.tick,o.seat,"sampled",o.value,"m","Race.standings + replay route distance",[s],2,1-o.value/200);
  if(o.kind==="crew-group"&&o.tick>=600&&Number.isInteger(o.value)&&o.value>=3&&o.value<=log.rigs.length)
   add(o.kind,o.tick,o.seat,"sampled",o.value,"crews","Race.pose / Match.position in replay",[s],o.value,o.value/8);
 }
 const finish:{e:Event;i:number;t:number}[]=[];
 for(const [i,e] of (log.gp??[]).entries()){
  const m=e.kind==="finish"&&/^Flag · (\d+\.\d{2}) s$/.exec(e.text);
  if(m&&nonnegative(Number(m[1])))finish.push({e,i,t:Number(m[1])});
  const w=rec(e.proof?.witness);
  if(e.kind==="contact"&&e.proof?.state==="blocked"&&receipt(e.proof.id)&&e.proof.contact&&w.obstacle===e.proof.contact&&w.grade==="exact"&&nonnegative(w.at))
   add("certified-block",e.tick,e.i,"certified",w.at,"mm","checkSweptPath.firstContact",[src("gp",i,e,"proof.witness.at")]);
 }
 finish.sort((a,b)=>a.t-b.t||a.e.i-b.e.i);
 const [a,b]=finish;
 if(a&&b&&a.e.i!==b.e.i&&round(b.t-a.t)<=.5){
  const gap=round(b.t-a.t);
  add("photo-finish",Math.max(a.e.tick,b.e.tick),a.e.i,"game-rule",gap,"s","difference between two Race.elapsed finish logs",
   [src("gp",a.i,a.e,"text"),src("gp",b.i,b.e,"text")],2,1-gap*2);
 }
 for(const [i,f] of finish.slice(0,3).entries()){
  const l=last.get(f.e.i);
  if(l&&l.o.tick<f.e.tick&&l.o.value===log.rigs.length)
   add("comeback",f.e.tick,f.e.i,"sampled",i+1,"place","Race.standings / Race.elapsed",
    [l.s,...finish.map(x=>src("gp",x.i,x.e,"text"))],2,(3-i)/3);
 }
 for(const [i,e] of (log.rolling??[]).entries()){
  if(e.action==="knockout"&&nonnegative(e.t))add("rolling-knockout",Math.round(e.t*60),e.i,"game-rule",e.t,"s","Match.mark(knockout)",[src("rolling",i,e,"t")]);
 }
 const spine=log.spine??[];
 for(const [i,e] of spine.entries()){
  const seat=log.crewIds?.indexOf(e.crew??"")??-1,c=e.call,d=rec(c?.detail);
  if(c?.basis==="certified"&&c.ref?.startsWith("geometry/swept-path.ts:")&&/^Clear\b/.test(c.text)&&nonnegative(d.lowerMm)&&d.lowerMm>0&&d.lowerMm<=1000)
   add("certified-squeeze",e.tick,seat,"certified",d.lowerMm,"mm",c.ref,[src("spine",i,e,"call.detail.lowerMm")],1,1-d.lowerMm/1000);
  if(c?.basis==="game-rule"&&/^Foam deployed\b/.test(c.text))
   add("foam",e.tick,seat,"game-rule",round(e.tick/60),"s","Spine match event",[src("spine",i,e,"tick")]);
  if(e.tagOut){
   const j=spine.findIndex(x=>x.tick===e.tick&&x.crew===e.tagOut!.victim&&x.call?.basis==="certified"&&
    x.call.ref?.startsWith("mech/boxedin.ts:")&&/^Proven boxed in\b/.test(x.call.text));
   if(j<0)continue;
   const row=spine[j]!,mm=rec(rec(row.call?.detail).proof).radiusMm;
   if(nonnegative(mm))add("boxed-tagout",e.tick,log.crewIds?.indexOf(e.tagOut.victim)??-1,"certified",mm,"mm",row.call!.ref!,
    [src("spine",j,row,"call.detail.proof.radiusMm"),src("spine",i,e,"tagOut")],2);
  }
 }
 const frequency=new Map<Cue,number>();
 all.forEach(p=>frequency.set(p.cue,(frequency.get(p.cue)??0)+1));
 const history=(options.recent??[]).slice(-6);
 const rank=(p:Pick)=>(3-priorities[p.cue])*4+p.closeness*3+2/(frequency.get(p.cue)??1)+p.count/3-
  history.reduce((n,c)=>n+5*Number(c===p.cue),0);
 all.sort((a,b)=>rank(b)-rank(a)||priorities[a.cue]-priorities[b.cue]||a.tick-b.tick||a.seat-b.seat||
  (a.cue<b.cue?-1:a.cue>b.cue?1:0));
 const out:Moment[]=[],length=Math.min(720,log.endTick);
 for(const p of all){
  if(out.some(q=>q.cue===p.cue))continue;
  const startTick=Math.max(0,Math.min(log.endTick-length,p.tick-480)),endTick=startTick+length;
  if(out.some(q=>q.startTick<endTick&&startTick<q.endTick))continue;
  const line=caption(p.cue,log.mode==="xl"?String(p.seat+1):log.rigs[p.seat]!,p.fact.value),mode=log.mode==="xl"?"Seven Yards · Works XL":log.mode==="gp"?"Grand Prix · The Works":log.mode==="rolling"?"Last Crew Rolling":"The Yard";
  out.push({...p,startTick,endTick,caption:line,shareLine:`Right of Way · ${mode} · ${line}`});
  if(out.length===3)break;
 }
 return out;
}
