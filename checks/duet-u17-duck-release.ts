// checks/duet-u17-duck-release.ts · U17: a line that stops early must hand back its music duck,
// and must never cancel a newer duck.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u17-duck-release   (no browser, no audio device)
// Fake AudioContext with a settable clock (duet-harness). The music bus's GainNode gets a
// recording AudioParam that evaluates setValueAtTime / linearRampToValueAtTime /
// cancelScheduledValues the way Web Audio does, so every assertion reads the scheduled gain
// itself, and separately checks that the bus's own level() model agrees with it.
// Every fake decode lasts 6 s. "Started" = fake source.start(); nothing is heard here.
// Cases: quit 1 s into a 6 s line; an overlapping second session; a newer line on another voice
// when the older one is cut (and the reverse); pause (suspended clock) with and without a quit;
// the release fade and a restart inside it; a natural end (unchanged); 20 fast quit/restart cycles.
// Writes checks/out/duet-u17-duck-release.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,playerModule,audioContext,flush,reset,race,tag,net,release} from "./duet-harness";

const r=reporter("duet-u17-duck-release");
const names=["Amber","Teal"];
const FLOOR=10**(-8/20);
type Ev={type:"set"|"ramp";t:number;v:number};
/** A recording AudioParam with Web Audio's automation semantics (no setTarget needed here). */
function recParam(){
 const events:Ev[]=[];let initial=1;
 const p={
  events,
  get value(){return initial},set value(v:number){initial=v},
  cancelScheduledValues(t:number){for(let k=events.length;k--;)if(events[k]!.t>=t-1e-9)events.splice(k,1)},
  setValueAtTime(v:number,t:number){events.push({type:"set",t,v});events.sort((a,b)=>a.t-b.t)},
  linearRampToValueAtTime(v:number,t:number){events.push({type:"ramp",t,v});events.sort((a,b)=>a.t-b.t)},
  setTargetAtTime(){throw Error("setTargetAtTime not modelled")},
  at(t:number){
   let v=initial,vt=-Infinity;
   for(const e of events){
    if(e.t<=t){v=e.v;vt=e.t;continue}
    if(e.type==="ramp"){const from=v,t0=vt===-Infinity?t:vt;return from+(e.v-from)*(t-t0)/(e.t-t0)}
    break;
   }
   return v;
  },
 };
 return p;
}
async function setup(){
 reset();
 const {VoicePlayer}=await playerModule();
 const voice=new VoicePlayer();
 voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
 const ctx=audioContext();
 const make=ctx.createGain.bind(ctx);let n=0;let param:ReturnType<typeof recParam>|undefined;
 ctx.createGain=()=>{const g=make();if(n++===1){param=recParam();g.gain=param}return g};
 voice.connect(ctx);
 const bus=()=>(voice as any).music as {level(t:number):number;node:{gain:unknown}};
 const g=(t:number)=>param!.at(t);
 /** Run an action at clock time t and return how far it moved the gain at t (a step is a click).
  * The value is read before the action, because cancelScheduledValues rewrites the past schedule. */
 const step=async(t:number,act:()=>unknown)=>{ctx.currentTime=t;const before=param!.at(t);await act();await flush();return Math.abs(param!.at(t)-before)};
 /** Bus model and scheduled param agree over [a,b] (a = the last change; the model only describes
  * the schedule from its last change on). */
 const agree=(a:number,b:number)=>{let worst=0;for(let t=a;t<=b;t+=.05)worst=Math.max(worst,Math.abs(bus().level(t)-g(t)));return worst};
 const live=()=>ctx.sources.filter((s:any)=>s.started&&!s.stopped&&!s.ended).length;
 return {voice,ctx,bus,g,step,agree,live,param:()=>param!};
}
const near=(a:number,b:number,e=.01)=>Math.abs(a-b)<=e;
/** Start a laser tag line at clock time t in race `rc` (seat 0 hears its own tag). */
async function tagLine(voice:any,ctx:any,rc:any,t:number,tick:number){
 ctx.currentTime=t;rc.events.push(tag(tick,0,1));rc.tick=tick;voice.prix(rc,0,names);await flush();
}
const rows:Record<string,unknown>[]=[];

async function main(){
 // 1. Quit one second into a six-second line.
 {
  const {voice,ctx,g,step,agree,bus}=await setup();
  const rc=race();ctx.currentTime=59;voice.prix(rc,0,names);await flush();
  await tagLine(voice,ctx,rc,60,4000);
  const during=g(61);
  const s61=await step(61,()=>voice.stop());
  const row={case:"quit 1 s into a 6 s line",gainDuring:+during.toFixed(3),gainAt61:+g(61).toFixed(3),gainAt61_35:+g(61.35).toFixed(3),gainAt61_7:+g(61.7).toFixed(3),gainAt62_5:+g(62.5).toFixed(3),modelVsParam:+agree(61,63).toFixed(4)};
  rows.push(row);
  r.check(near(during,FLOOR),`quit: the line should hold the music at the floor before the quit, got ${during.toFixed(3)}`);
  r.check(s61<1e-6,`quit: no step in the music gain at the quit (a click), got ${s61.toFixed(3)}`);
  r.check(g(61.35)>FLOOR+.05&&g(61.35)<.99,`quit: the music should fade back, not jump, got ${g(61.35).toFixed(3)} halfway`);
  r.check(g(61.7)>=.999&&g(62.5)>=.999,`quit: music back to full within 0.7 s of quitting, got ${g(61.7).toFixed(3)} at +0.7 s and ${g(62.5).toFixed(3)} at +1.5 s`);
  r.check(agree(61,63)<1e-6,`quit: the bus's level model should match the scheduled gain, worst gap ${agree(61,63).toFixed(4)}`);
  r.check(bus().level(62.5)>=.999,`quit: bus model back to full 1.5 s after quitting, got ${bus().level(62.5).toFixed(3)}`);
 }
 // 1b. Quit inside the attack right after the audio clock starts (t = 0.05 s): nothing is left on air,
 // so the music fades straight back from where the attack had got to, with no extra hold.
 {
  const {voice,ctx,g,step,agree}=await setup();
  const rc=race();ctx.currentTime=0;voice.prix(rc,0,names);await flush();   // match.start line at 0 s
  const s=await step(.05,()=>voice.stop());
  const lvl=g(.05);
  rows.push({case:"quit inside the attack at clock start",gainAtQuit:+lvl.toFixed(3),stepAtQuit:+s.toFixed(4),gainAt_3:+g(.3).toFixed(3),gainAt_8:+g(.8).toFixed(3),modelVsParam:+agree(.05,1.5).toFixed(4)});
  r.check(s<1e-6,`attack quit: no step at the quit, got ${s.toFixed(4)}`);
  r.check(g(.3)>lvl,`attack quit: no extra hold, the music should already be rising at 0.3 s, got ${g(.3).toFixed(3)} after ${lvl.toFixed(3)}`);
  r.check(g(.8)>=.999,`attack quit: back to full by 0.8 s, got ${g(.8).toFixed(3)}`);
  r.check(agree(.05,1.5)<1e-6,`attack quit: model and scheduled gain agree, worst gap ${agree(.05,1.5).toFixed(4)}`);
 }
 // 2. Overlapping second session: the new race's line must keep its own duck; the old session's
 // late decode must not start or re-duck.
 {
  const {voice,ctx,g,live}=await setup();
  const a=race();ctx.currentTime=59;voice.prix(a,0,names);await flush();
  await tagLine(voice,ctx,a,60,4000);                  // A on air, ends at 66
  net.decode.set("caster.tag.laser.engineer.02.amber-teal","hold");
  net.decode.set("caster.tag.laser.engineer.03.amber-teal","hold");
  await tagLine(voice,ctx,a,60.5,9000);                // A's second tag, 83 s of race later: decode held
  const held=[...net.held.keys()];
  net.decode.clear();
  const b=race();ctx.currentTime=61;voice.prix(b,0,names);await flush();   // new session: A stops
  await tagLine(voice,ctx,b,61.2,4000);                // B on air, ends at 67.2
  for(const k of held)release(k);await flush();        // A's stale decode lands now
  const row={case:"overlapping second session",heldOldDecodes:held.length,liveSources:live(),gainAt64:+g(64).toFixed(3),gainAt67_3:+g(67.3).toFixed(3),gainAt68_2:+g(68.2).toFixed(3)};
  rows.push(row);
  r.check(held.length>=1,`second session: A's second tag should be stuck in decode when B starts, got ${held.length} held`);
  r.check(live()===1,`second session: only B's line should be on air, got ${live()}`);
  r.check(near(g(64),FLOOR),`second session: B's newer duck must hold the music at the floor at 64 s, got ${g(64).toFixed(3)}`);
  r.check(near(g(67.3),FLOOR),`second session: B's duck must hold until its line ends plus the 0.2 s tail (67.4 s), got ${g(67.3).toFixed(3)} at 67.3 s`);
  r.check(g(68.2)>=.999,`second session: music back to full after B, got ${g(68.2).toFixed(3)} at 68.2 s`);
 }
 // 3. Two voices. (a) The older line is cut: the newer one's duck stays whole.
 // (b) The newer line is cut: the hold shortens to the older line's end, not to now.
 for(const order of ["older cut","newer cut"] as const){
  const {voice,ctx,g,agree,step}=await setup();
  const rc=race();ctx.currentTime=59;voice.prix(rc,0,names);await flush();
  // Narrator (tutorial) and caster are separate voices, so both can be on air.
  if(order==="older cut"){ctx.currentTime=60;await voice.tutorial(0);await flush();await tagLine(voice,ctx,rc,62,4000)}
  else{await tagLine(voice,ctx,rc,60,4000);ctx.currentTime=62;await voice.tutorial(0);await flush()}
  const onAir=ctx.sources.filter((s:any)=>s.started&&!s.stopped).length;
  const s63=await step(63,()=>voice.tutorial(-1));            // closing the tutorial cuts the narrator
  // older cut: caster (newer) ends at 68 -> floor until 68.2. newer cut: caster (older) ends at 66 -> floor until 66.2.
  const keep=order==="older cut"?68.2:66.2;
  const row={case:"two voices, "+order,onAirBeforeCut:onAir,gainAt63:+g(63).toFixed(3),gainJustBeforeKeep:+g(keep-.05).toFixed(3),gainAfterKeepPlusRelease:+g(keep+.75).toFixed(3),stepAtCut:+s63.toFixed(4),modelVsParam:+agree(63,70).toFixed(4)};
  rows.push(row);
  r.check(onAir===2,`${order}: both voices should be on air before the cut, got ${onAir}`);
  r.check(near(g(keep-.05),FLOOR),`${order}: the line still playing must keep the music at the floor until ${keep} s, got ${g(keep-.05).toFixed(3)} at ${(keep-.05).toFixed(2)} s`);
  r.check(g(keep+.75)>=.999,`${order}: music back to full by ${(keep+.75).toFixed(2)} s, got ${g(keep+.75).toFixed(3)}`);
  r.check(s63<1e-6,`${order}: no step in the gain at the cut, got ${s63.toFixed(4)}`);
  r.check(agree(63,70)<1e-6,`${order}: model and scheduled gain agree, worst gap ${agree(63,70).toFixed(4)}`);
 }
 // 4. Pause: the clock stops (AudioContext suspended). A pause alone keeps the duck; a quit during
 // the pause releases it, and the fade runs when the clock resumes, with no step.
 for(const quit of [false,true]){
  const {voice,ctx,g,step}=await setup();
  const rc=race();ctx.currentTime=59;voice.prix(rc,0,names);await flush();
  await tagLine(voice,ctx,rc,60,4000);
  ctx.currentTime=61;ctx.state="suspended";            // paused at 61 s on the audio clock
  const s61=await step(61,()=>{if(quit)voice.stop()});
  ctx.state="running";                                 // resume: the clock continues from 61 s
  const row={case:quit?"pause, quit while paused, resume":"pause and resume, no quit",gainAt61:+g(61).toFixed(3),gainAt63:+g(63).toFixed(3)};
  rows.push(row);
  r.check(s61<1e-6,`pause${quit?" + quit":""}: no step in the gain at the pause, got ${s61.toFixed(3)}`);
  if(quit)r.check(g(63)>=.999,`pause + quit: music back to full once the clock runs again, got ${g(63).toFixed(3)} at 63 s`);
  else r.check(near(g(63),FLOOR),`pause, no quit: the line is still on, so the music stays ducked, got ${g(63).toFixed(3)} at 63 s`);
 }
 // 5. Fade and restart: a restart inside the 0.7 s release fade ducks from where the fade is,
 // with no jump up to full first.
 {
  const {voice,ctx,g,step,agree}=await setup();
  const rc=race();ctx.currentTime=59;voice.prix(rc,0,names);await flush();
  await tagLine(voice,ctx,rc,60,4000);
  ctx.currentTime=61;voice.stop();                     // fade 61.0 -> 61.7
  const mid=g(61.35);
  const next=race();
  const s=await step(61.35,async()=>{voice.prix(next,0,names);await flush();await tagLine(voice,ctx,next,61.35,4000)});  // new session ducks at 61.35
  const row={case:"restart inside the release fade",gainAtRestart:+mid.toFixed(3),stepAtRestart:+s.toFixed(4),gainAt61_6:+g(61.6).toFixed(3),gainAt65:+g(65).toFixed(3),modelVsParam:+agree(61.35,69).toFixed(4)};
  rows.push(row);
  r.check(mid>FLOOR+.05&&mid<.99,`restart: the fade should be part way at 61.35 s, got ${mid.toFixed(3)}`);
  r.check(s<1e-6,`restart: the new duck starts from the fade's level, no jump, got a step of ${s.toFixed(4)}`);
  r.check(g(61.6)<=mid+1e-9,`restart: the music goes down from the fade's level, got ${g(61.6).toFixed(3)} after ${mid.toFixed(3)}`);
  r.check(near(g(65),FLOOR),`restart: the new line holds the floor, got ${g(65).toFixed(3)} at 65 s`);
  r.check(agree(61.35,69)<1e-6,`restart: model and scheduled gain agree, worst gap ${agree(61.35,69).toFixed(4)}`);
 }
 // 6. Natural end: the schedule is the plain duck (floor until end + 0.2 s, then 0.7 s up).
 {
  const {voice,ctx,g,param}=await setup();
  const rc=race();ctx.currentTime=59;voice.prix(rc,0,names);await flush();
  await tagLine(voice,ctx,rc,60,4000);
  const before=JSON.stringify(param().events);
  const src=ctx.sources.find((s:any)=>s.started)!;
  ctx.currentTime=66.01;src.ended=true;src.onended?.();await flush();
  const after=JSON.stringify(param().events);
  rows.push({case:"natural end",scheduleUnchanged:before===after,gainAt66_1:+g(66.1).toFixed(3),gainAt66_9:+g(66.9).toFixed(3)});
  r.check(before===after,"natural end: the end of a line must not touch the music schedule");
  r.check(near(g(66.1),FLOOR)&&g(66.9)>=.999,`natural end: floor to 66.2 s then full by 66.9 s, got ${g(66.1).toFixed(3)} / ${g(66.9).toFixed(3)}`);
 }
 // 7. Twenty fast quit/restart cycles, each quitting 0.3 s into a line.
 {
  const {voice,ctx,g,agree,live,step}=await setup();
  let t=100,worstStep=0;
  for(let n=0;n<20;n++){
   const rc=race();ctx.currentTime=t;voice.prix(rc,0,names);await flush();
   await tagLine(voice,ctx,rc,t+.1,4000);
   worstStep=Math.max(worstStep,await step(t+.4,()=>voice.stop()));
   t+=.5;
  }
  rows.push({case:"20 fast quit/restart cycles",liveSources:live(),gainAtEnd:+g(t+1).toFixed(3),worstStep:+worstStep.toFixed(4),modelVsParam:+agree(t-.1,t+1).toFixed(4)});
  r.check(live()===0,`20 cycles: nothing left on air, got ${live()}`);
  r.check(g(t+1)>=.999,`20 cycles: music back to full after the last quit, got ${g(t+1).toFixed(3)}`);
  r.check(worstStep<1e-6,`20 cycles: no step at any quit, worst ${worstStep.toFixed(4)}`);
  r.check(agree(t-.1,t+1)<1e-6,`20 cycles: model and scheduled gain agree after the last quit, worst gap ${agree(t-.1,t+1).toFixed(4)}`);
 }
 for(const row of rows)console.log(JSON.stringify(row));
 const out=r.done({rows});
 mkdirSync("checks/out",{recursive:true});writeFileSync("checks/out/duet-u17-duck-release.json",JSON.stringify(out,null,1));
 process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
