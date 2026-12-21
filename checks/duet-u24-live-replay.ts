// checks/duet-u24-live-replay.ts · U24: live vs replay, scrub back and jump ahead, with and without a
// reset. No stale line replays, and voice never changes the score, the timing or the replay.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u24-live-replay   (no browser, no audio device)
// Part A uses U10's tiny replay (tags at 2000, 6000, 10000, 14000 and a Clear at 8000) on fixture
// races. Part B replays the real Grand Prix fixture (checks/fixtures/prix.json.gz, 18158 ticks) with
// the voice player fed every tick, and compares every tick fingerprint, the event log and the final
// fingerprint with the pinned ones, then re-runs a shorter race with and without voice.
// Writes checks/out/duet-u24-live-replay.json.
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import assert from "node:assert/strict";
import {reporter,player,flush,reset,race,tag,fork,captions,speech} from "./duet-harness";
import {Race} from "../prix/race";
import {survey} from "../prix/course";

const r=reporter("duet-u24-live-replay");
const names=["Mika","Ro","Sol","Tam"];
const story=()=>[tag(2000,0,1),tag(6000,1,0),fork(8000,0,1,1),tag(10000,2,3),tag(14000,0,2)];
const rows:Record<string,unknown>[]=[];
function spy(voice:any){
 const cues:any[]=[];const play=voice.play.bind(voice);
 voice.play=(cue:any)=>{cues.push(cue);return play(cue)};
 return cues;
}
const key=(c:any)=>`${c.lineId}@${c.tick}#${c.crew??""}`;
const tagKeys=(cues:any[])=>cues.filter(c=>c.event==="tag.laser").map(key);
async function feed(voice:any,rc:any,seat:number,events:any[],from=0){
 for(const e of events.filter(x=>x.tick>from)){rc.events.push(e);rc.tick=e.tick;voice.prix(rc,seat,names);await flush()}
}

async function main(){
 // A1. Live vs replay: a fresh session fed the same events tick by tick selects the same cues.
 for(const seat of [0,-1]){
  reset();let p=await player();let cues=spy(p.voice);
  let rc=race();p.voice.prix(rc,seat,names);await flush();await feed(p.voice,rc,seat,story());
  const live=tagKeys(cues);
  reset();p=await player();cues=spy(p.voice);
  rc=race();p.voice.prix(rc,seat,names);await flush();await feed(p.voice,rc,seat,story());
  const replay=tagKeys(cues);
  rows.push({case:`live vs replay · ${seat<0?"spectator":"seat 0"}`,live,replay});
  r.check(JSON.stringify(live)===JSON.stringify(replay),`live vs replay (${seat}): ${live} vs ${replay}`);
  r.check(live.length===(seat<0?4:3),`live (${seat}): ${seat<0?"every":"own"} tag once, got ${live.length}`);
 }
 // A2. Scrub back to 6000 after reaching 14000, then play forward again: with a reset (the room
 // restore path, room(game, seat, true)) and without one (a plain prix() on the truncated log).
 const scrub:Record<string,any>={};
 for(const how of ["with reset","without reset"] as const)for(const seat of [0,-1]){
  reset();const {voice,ctx}=await player();const cues=spy(voice);
  const rc=race();voice.prix(rc,seat,names);await flush();await feed(voice,rc,seat,story());
  const atEnd=cues.length;
  // Seek: the log is cut back to what existed at 6000 (as net/race.ts restore does).
  rc.events=rc.events.filter((e:any)=>e.tick<=6000);rc.tick=6000;
  if(how==="with reset")voice.room(rc,seat,true);else voice.prix(rc,seat,names);
  await flush();
  const atSeek=cues.slice(atEnd).filter(c=>c.event!=="match.start").map(key);
  const playingAfterSeek=ctx.sources.filter((s:any)=>s.started&&!s.stopped&&!s.ended&&/tag\.laser/.test(s.clip)).length;
  const captionsAfterSeek=captions().filter(c=>c.line.startsWith("caster.tag.laser.")).length;
  const mark=cues.length;
  await feed(voice,rc,seat,story(),6000);
  const forward=tagKeys(cues.slice(mark));
  scrub[how+seat]=forward;
  rows.push({case:`scrub back to 6000 ${how} · ${seat<0?"spectator":"seat 0"}`,atSeek,playingAfterSeek,captionsAfterSeek,forwardTags:forward});
  r.check(atSeek.length===0,`scrub ${how} (${seat}): nothing voiced at the seek, got ${atSeek}`);
  r.check(playingAfterSeek===0&&captionsAfterSeek===0,`scrub ${how} (${seat}): the 14000 line must not keep playing after seeking back to 6000, got ${playingAfterSeek} playing, ${captionsAfterSeek} captions`);
  const want=seat<0?2:1;  // re-crossed: 10000 and 14000 for a spectator; 14000 for seat 0
  r.check(forward.length===want&&forward.every(k=>/@(10000|14000)#/.test(k)),`scrub ${how} (${seat}): playing forward voices each re-crossed tag once (${want}), got ${forward}`);
 }
 for(const seat of [0,-1])r.check(JSON.stringify(scrub["with reset"+seat])===JSON.stringify(scrub["without reset"+seat]),`scrub (${seat}): with and without a reset should voice the same tags, got ${scrub["with reset"+seat]} vs ${scrub["without reset"+seat]}`);
 // A3. Jump ahead 2000 → 14000. With a reset: the skipped tags stay history. Without one (a plain
 // prix() carrying all of them): OBSERVED and reported; see RETURN.md (caller contract).
 for(const how of ["with reset","without reset"] as const){
  reset();const {voice,ctx}=await player();const cues=spy(voice);
  const rc=race();voice.prix(rc,-1,names);await flush();
  rc.events.push(story()[0]);rc.tick=2000;voice.prix(rc,-1,names);await flush();
  const mark=cues.length,startMark=ctx.sources.length;
  rc.events.push(...story().slice(1));rc.tick=14000;
  if(how==="with reset")voice.room(rc,-1,true);else voice.prix(rc,-1,names);
  await flush();
  const selected=tagKeys(cues.slice(mark));
  const started=ctx.sources.slice(startMark).filter((s:any)=>s.started&&/tag\.laser/.test(s.clip)).length;
  const onAir=captions().filter(c=>c.line.startsWith("caster.tag.laser.")).map(c=>c.text);
  rows.push({case:`jump 2000 → 14000 ${how}`,selected,started,onAirCaption:onAir});
  if(how==="with reset")r.check(selected.length===0&&started===0,`jump with reset: skipped tags stay silent, got ${selected}`);
 }
 // B1. Real Grand Prix fixture: voice fed every tick never changes a tick fingerprint, an event or
 // the final fingerprint.
 {
  const load=(p:string)=>JSON.parse(gunzipSync(readFileSync("checks/fixtures/"+p+".json.gz")).toString());
  const file=load("prix"),hashes:string[]=load("prix-ticks");
  const sets=[survey(false),survey(true)];
  reset();const {voice,ctx}=await player();
  const gp=new Race(file.config,sets[+!!file.config.bell]);
  let mismatch=-1,n=0;
  for(const k of file.inputs){
   gp.step(k);gp.sync();voice.prix(gp,0,names);
   if(++n%600===0)await flush();
   if(mismatch<0&&gp.fingerprint()!==hashes[gp.tick-1])mismatch=gp.tick;
  }
  await flush();
  let eventsSame=true;try{assert.deepEqual(gp.events,file.events)}catch{eventsSame=false}
  const finalSame=gp.fingerprint()===file.final;
  const voiced=ctx.sources.filter((s:any)=>s.started).length;
  rows.push({case:"GP fixture replayed with voice every tick",ticks:gp.tick,firstFingerprintMismatch:mismatch,eventsSame,finalSame,cuesStarted:voiced});
  r.check(mismatch<0,`GP fixture with voice: first tick fingerprint mismatch at ${mismatch}`);
  r.check(eventsSame&&finalSame,`GP fixture with voice: events ${eventsSame}, final fingerprint ${finalSame}`);
  r.check(voiced>0,"GP fixture with voice: the player actually voiced cues (the run exercised it)");
 }
 // B2. The same seed run twice, once with the voice player (seat 0, then a spectator restart from
 // tick 0 halfway, as a replay viewer would) and once without: identical race.
 {
  const fit=survey(false);
  const cfg={seed:5001,bell:false,items:true,human:false,pick:"flatbed",round:1} as any;
  const plain=new Race(cfg,fit);while(!plain.done&&plain.tick<9000)plain.step();
  reset();const {voice}=await player();
  const voiced=new Race(cfg,fit);
  while(!voiced.done&&voiced.tick<9000){voiced.step();voice.prix(voiced,0,names);if(voiced.tick===4500){const again=new Race(cfg,fit);for(let t=0;t<100;t++){again.step();voice.prix(again,-1,names)}voice.prix(voiced,0,names)}}
  await flush();
  const same=plain.fingerprint()===voiced.fingerprint()&&JSON.stringify(plain.events)===JSON.stringify(voiced.events);
  rows.push({case:"seed 5001 to 9000 ticks, with and without voice (and a replay restart mid-way)",same,ticks:voiced.tick,events:voiced.events.length});
  r.check(same,"same seed with and without voice: fingerprints and events must match");
 }
 r.check(speech.length===0,`device speech touched ${speech.length} time(s)`);
 for(const x of rows)console.log(JSON.stringify(x));
 const out=r.done({rows});
 mkdirSync("checks/out",{recursive:true});writeFileSync("checks/out/duet-u24-live-replay.json",JSON.stringify(out,null,1));
 process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
