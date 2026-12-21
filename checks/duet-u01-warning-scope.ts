// checks/duet-u01-warning-scope.ts · U01: a signal warning keeps a valid clearance on another route.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u01-warning-scope   (no browser, no audio device)
// A Grand Prix signal (Raise Bridge, Call Train, Close Bay) holds lane 0 of one switch gate for
// every crew (prix/race.ts press/route/step). The warning names its signal (order) and the survey
// names the switch gate; a fork choice names its gate and lane by kind (shortcut = lane 0,
// outside = lane 1). A flip, pad or gate receipt names its route only in text, so it is untrusted
// and retired by any warning, as is every clearance under a warning with no trustworthy scope.
// Part A: fixture races through the real web player with fake audio. Part B: the director alone.
// Part C: a real First Bell race (seed 5001), stepped tick by tick into the player.
// Writes checks/out/duet-u01-warning-scope.json with the before/after cue trace.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,player,flush,captions,reset,race,fork,flip,gateDone,warning,speech,lines,issued} from "./duet-harness";
import {liveDirector,type VoiceLine} from "../voice/director";
import {Race} from "../prix/race";
import {survey} from "../prix/course";

const r=reporter("duet-u01-warning-scope");
const crews=["Amber","Teal","Crew 3","Crew 4"];
type Row={case:string;cue:string;clip:string;voice:string;crew:string;route:string;tick:number;warning:string;disposition:string};
const trace:Row[]=[];

/** Wrap the private play() to see each cue the director selected and its Active entry. */
function spy(voice:any){
 const cues:{cue:any;a?:any}[]=[];
 const play=voice.play.bind(voice);
 voice.play=(cue:any)=>{const p=play(cue);cues.push({cue,a:voice.active.get(cue.voice)});return p};
 return cues;
}
const CLEAR=new Set(["travel.clear","path-verified"]);
const live=(voice:any,row:{cue:any;a?:any})=>row.a!==undefined&&voice.active.get(row.cue.voice)===row.a;

async function main(){
const mod=await import("../voice/player") as any;
// On the baseline neither signalRoute nor retire(route) exists: the control run reports "absent".
const signalRoute:(e:any,s?:readonly number[]|null)=>string|undefined=mod.signalRoute??(()=>"absent");

// ======== A. Fixture races, listener seat 0, Engineer + clean.
type Case={name:string;clear:any;warn:any;switches?:number[]|null;keep:boolean};
const cases:Case[]=[
 {name:"bypass clear (gate 1 lane 1), Raise Bridge (gate 1 lane 0)",clear:fork(4000,0,1,1),warn:warning(4030,3,0),keep:true},
 {name:"inside clear (gate 1 lane 0), Raise Bridge (gate 1 lane 0)",clear:fork(4000,0,1,0),warn:warning(4030,3,0),keep:false},
 {name:"inside clear (gate 1 lane 0), Call Train (gate 8 lane 0)",clear:fork(4000,0,1,0),warn:warning(4030,3,1),keep:true},
 {name:"inside clear (gate 4 lane 0), Close Bay (gate 4 lane 0)",clear:fork(4000,0,4,0),warn:warning(4030,3,2),keep:false},
 {name:"gate 0 receipt (path verified, gate 0 lane unknown), Raise Bridge (gate 1)",clear:gateDone(4000,0,0),warn:warning(4030,3,0),keep:true},
 {name:"gate 1 receipt (path verified, gate 1 lane unknown), Raise Bridge (gate 1)",clear:gateDone(4000,0,1),warn:warning(4030,3,0),keep:false},
 {name:"flip clear (route only in text), Raise Bridge",clear:flip(4000,0),warn:warning(4030,3,0),keep:false},
 {name:"bypass clear, warning with no survey (global)",clear:fork(4000,0,1,1),warn:warning(4030,3,0),switches:null,keep:false},
 {name:"bypass clear, warning with no signal order (global)",clear:fork(4000,0,1,1),warn:{...warning(4030,3,0),order:undefined},keep:false},
 {name:"bypass clear, ping order 3 (not a signal, global)",clear:fork(4000,0,1,1),warn:warning(4030,3,3),keep:false},
];
for(const c of cases){
 for(const sameFrame of [false,true]){
  reset();
  const {voice}=await player();
  const cues=spy(voice);
  const rc=race([],c.switches===undefined?[1,8,4]:c.switches);
  voice.prix(rc,0,crews);await flush();
  const clear={...c.clear,tick:sameFrame?9000:4000},warn={...c.warn,tick:sameFrame?9010:4030};
  if(!sameFrame){rc.events.push(clear);rc.tick=clear.tick;voice.prix(rc,0,crews);await flush()}
  const before=cues.filter(x=>CLEAR.has(x.cue.event));
  const verdict=c.clear.kind!=="gate";
  if(!sameFrame)r.check(before.length===(verdict?2:1),`${c.name}: expected ${verdict?"spotter and caster clearance":"the spotter's path-verified call"} before the warning, got ${before.length}`);
  if(sameFrame)rc.events.push(clear);
  rc.events.push(warn);rc.tick=warn.tick;voice.prix(rc,0,crews);await flush();
  const clears=cues.filter(x=>CLEAR.has(x.cue.event));
  const onAir=clears.filter(x=>live(voice,x));
  const where=`${c.name}${sameFrame?" · same frame":""}`;
  const want=c.keep?(verdict?2:1):0;
  r.check(onAir.length===want,`${where}: expected ${c.keep?want+" clearance cue(s) kept":"no clearance on air"}, got ${onAir.length} (${clears.map(x=>x.cue.lineId).join(", ")||"none selected"})`);
  r.check(captions().filter(x=>/\.(travel\.clear|path-verified)\./.test(x.line)).length===want,`${where}: on-screen clearance captions`);
  for(const x of sameFrame?clears:before)trace.push({case:where,cue:x.cue.lineId,clip:x.a?.caption?.dataset?.clip??"",voice:x.cue.voice,crew:x.cue.crew??"",route:x.cue.route??"none",
   tick:x.cue.tick,warning:warn.text+" @"+warn.tick+" scope "+(signalRoute(warn,c.switches===undefined?[1,8,4]:c.switches)??"global"),disposition:live(voice,x)?"kept on air":"cancelled"});
  if(sameFrame&&!c.keep)r.check(clears.length===0,`${where}: a same-frame clearance on the held route should never be selected for play, got ${clears.length}`);
  if(!verdict){r.check(speech.length===0,`${where}: device speech touched`);continue}
  // The next certified Clear for crew 0, 40 s later (past the 30 s rest after a 6 s fixture
  // clip, inside the 45 s reminder window): news after a retirement, a reminder otherwise.
  const again={...c.clear,tick:warn.tick+2400,proof:{id:"again",state:"clear"}};
  rc.events.push(again);rc.tick=again.tick;voice.prix(rc,0,crews);await flush();
  const spotter=cues.filter(x=>x.cue.event==="travel.clear"&&x.cue.voice==="spotter"&&x.cue.tick===again.tick).length;
  r.check(spotter===(c.keep?0:1),`${where}: the next Clear 40 s later should be ${c.keep?"held as a reminder (verdict still standing)":"called as a new verdict"}, got ${spotter} spotter cue(s)`);
  r.check(speech.length===0,`${where}: device speech touched`);
 }
}

// Two crews, one scoped warning: only the crew on the held route loses its clearance (caster).
{
 reset();
 const {voice}=await player();
 const cues=spy(voice);
 const rc=race();
 voice.prix(rc,-1,crews);await flush();                  // spectator: caster only, every crew
 rc.events.push(fork(4000,0,1,1));rc.tick=4000;voice.prix(rc,-1,crews);await flush();
 const amber=cues.at(-1)!;
 rc.events.push(fork(6000,1,1,0));rc.tick=6000;voice.prix(rc,-1,crews);await flush();
 const teal=cues.at(-1)!;
 r.check(amber.cue.crew==="0"&&teal.cue.crew==="1"&&teal.cue.route==="1/0"&&amber.cue.route==="1/1","two crews: fixture cues "+JSON.stringify(cues.map(x=>[x.cue.lineId,x.cue.crew,x.cue.route])));
 rc.events.push(warning(6010,3,0));rc.tick=6010;voice.prix(rc,-1,crews);await flush();
 r.check(!live(voice,teal),"two crews: Teal's inside clearance should stop under Raise Bridge");
 for(const x of [amber,teal])trace.push({case:"two crews, spectator",cue:x.cue.lineId,clip:x.a?.caption?.dataset?.clip??"",voice:x.cue.voice,crew:x.cue.crew,route:x.cue.route,tick:x.cue.tick,
  warning:"Raise Bridge @6010 scope 1/0",disposition:live(voice,x)?"kept on air":x===amber?"replaced earlier by Teal on the caster (one caster at a time)":"cancelled"});
}

// ======== B. Director alone: retire(route) retires only the matching or unknown routes.
{
 const pool=lines.filter(l=>l.event==="travel.clear"&&l.voice==="caster"&&l.pack==="engineer") as unknown as VoiceLine[];
 const d=liveDirector(pool,{pack:"engineer",filterExplicit:true});
 const ev=(tick:number,crew:string,route?:string)=>({event:"travel.clear",tick,basis:"certified" as const,crew,vars:{crew:"C"+crew},...(route?{route}:{})});
 d([ev(100,"0","1/1")]);d([ev(1000,"1","1/0")]);d([ev(1900,"2")]);
 const retired=(d.retire as any)("1/0")??["absent"];
 r.check(JSON.stringify(retired.sort())===JSON.stringify(["#1","#2"]),`director: retire("1/0") should retire Teal (1/0) and the unknown-route crew, got ${JSON.stringify(retired)}`);
 r.check(((d.retire as any)()??["absent"]).join()==="#0","director: a global retire then retires the remaining standing Clear");
 const e=liveDirector(pool,{pack:"engineer",filterExplicit:true});
 e([{...ev(100,"0","1/1")},{...ev(100,"0","1/0")}]);
 r.check(((e.retire as any)("8/0")??["absent"]).join()==="#0","director: two Clears for one crew on one tick with different routes keep no route, so any warning retires them");
}

// ======== C. A real First Bell race (Works course, seed 5001, items on), stepped into the player.
// Crew 2 takes the Causeway bypass at tick 315 (outside, gate 1 lane 1) and presses Raise Bridge
// (order 0, gate 1 lane 0) at tick 316. Listener: seat 2.
{
 reset();
 const fit=survey(false);
 const real=new Race({seed:5001,bell:false,items:true,human:false,pick:"flatbed",round:1},fit,"","last-gate",2);
 const {voice}=await player();
 const cues=spy(voice);
 const names=["Ash","Kit","Lee","Max","Noor","Oli","Pat","Quin"];
 let seen=-1;
 const raw:any[]=[];
 while(real.tick<=330){
  if(real.events.length!==seen){seen=real.events.length;voice.prix(real,2,names);await flush()}
  real.step();
 }
 for(const e of real.events)if(e.tick>=300&&e.tick<=320&&(e.kind==="warning"||e.kind==="outside"||e.kind==="shortcut"))
  raw.push({tick:e.tick,i:e.i,kind:e.kind,gate:e.gate,order:e.order,proof:e.proof?Object.keys(e.proof):undefined,text:e.text});
 const w=real.events.find(e=>e.kind==="warning"&&e.tick===316);
 const c=real.events.find(e=>e.kind==="outside"&&e.tick===315&&e.i===2);
 r.check(!!w&&w.i===2&&w.order===0&&!!c,"real race: seed 5001 should log crew 2's bypass at 315 and its Raise Bridge at 316, got "+JSON.stringify(raw));
 r.check(signalRoute(w!,fit.switches)==="1/0","real race: Raise Bridge scope should be gate 1 lane 0, got "+signalRoute(w!,fit.switches));
 // With 6 s fixture clips the spotter is still reading crew 2's gate 1 receipt (path verified for
 // gate index 0, tick 314) when the bypass Clear (315) arrives, so the receipt is the clearance on air.
 const mine=cues.filter(x=>CLEAR.has(x.cue.event)&&x.cue.crew==="2"&&x.cue.tick>=314&&x.cue.tick<=315);
 r.check(mine.length>=1&&mine.every(x=>x.cue.route==="0/*"||x.cue.route==="1/1"),"real race: crew 2's clearance should carry its route, got "+JSON.stringify(mine.map(x=>[x.cue.lineId,x.cue.route])));
 r.check(mine.length>=1&&mine.every(x=>live(voice,x)),"real race: crew 2's clearance on another route should stay on air through Raise Bridge (gate 1 lane 0)");
 for(const x of cues.filter(x=>CLEAR.has(x.cue.event)))trace.push({case:"real race seed 5001, seat 2",cue:x.cue.lineId,clip:x.a?.caption?.dataset?.clip??"",voice:x.cue.voice,crew:x.cue.crew??"",route:x.cue.route??"none",
  tick:x.cue.tick,warning:"Raise Bridge @316 by crew 2, scope 1/0",disposition:live(voice,x)?"kept on air":"cancelled or replaced"});
 (globalThis as any).raw=raw;
}

mkdirSync("checks/out",{recursive:true});
const out=r.done({trace,real:(globalThis as any).raw,issuedClearCaptions:issued("spotter.travel.clear.").length});
writeFileSync("checks/out/duet-u01-warning-scope.json",JSON.stringify(out,null,1)+"\n");
process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
