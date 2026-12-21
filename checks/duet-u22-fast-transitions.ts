// checks/duet-u22-fast-transitions.ts · U22: mute/unmute, failed loads and slow decodes across 20
// fast transitions. Nothing from a cancelled session may start, show, time out into the next one
// or make a network request after it was cancelled.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u22-fast-transitions   (no browser, no audio device)
// Fake fetch and decode held, rejected or released by hand (duet-harness). Each round starts a
// session whose tag clip is in some state (slow decode, first codec failing slowly, decode
// rejected, both codecs 404, manifest held), then one transition (mute, unmute, quit, new race,
// pack switch, Captions off, Voices off, garage), then the old work settles. Counted per round:
// requests made after the transition for the old session, old sources started, old captions on
// screen, live sources, pending timers, held work and the music level.
// Writes checks/out/duet-u22-fast-transitions.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,player,flush,reset,race,tag,net,release,pendingTimers,captions,browser,speech} from "./duet-harness";

const r=reporter("duet-u22-fast-transitions");
const names=["Amber","Teal","Crew 3","Crew 4"];
const clip="caster.tag.laser.engineer.01.amber-teal";
const ogg="mem:"+clip+".ogg",m4a="mem:"+clip+".m4a";
const states=["slow decode","first codec fails slowly","decode rejected","both codecs 404","slow decode, Opus"] as const;
const moves=["mute","unmute","quit","new race","pack switch","captions off","voices off","garage"] as const;
const rows:Record<string,unknown>[]=[];

async function main(){
 reset();
 const {voice,ctx}=await player();
 const v=voice as any;
 const rc0=race();voice.prix(rc0,0,names);await flush();      // manifest loaded once
 let sound=true;
 for(let n=0;n<20;n++){
  const state=states[n%states.length]!,move=moves[n%moves.length]!;
  // Fresh session, settings back to defaults, clip cache cleared so the tag clip is requested now.
  v.cache.clear();net.url.clear();net.decode.clear();
  if(!sound){voice.setSound(true);sound=true}
  voice.captions(true);voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
  browser.ogg=state==="first codec fails slowly"||state==="slow decode, Opus";
  if(state==="slow decode"||state==="slow decode, Opus")net.decode.set(clip,"hold");
  if(state==="first codec fails slowly")net.url.set(ogg,"hold");
  if(state==="decode rejected")net.decode.set(clip,"reject");
  if(state==="both codecs 404"){net.url.set(ogg,"404");net.url.set(m4a,"404")}
  if(n===3)voice.setSound(false),sound=false;                 // one round starts muted, then unmutes
  const old=race();voice.prix(old,0,names);await flush();
  old.events.push(tag(4000,0,1));old.tick=4000;voice.prix(old,0,names);await flush();
  const madeBefore=new Set(captions().map(c=>c.line+"|"+c.text));
  const oldShown=[...(v.display.children??[])];
  const startedBefore=ctx.sources.filter((s:any)=>s.started).length;
  const fetchedAt=net.fetched.length;
  const oldSources=ctx.sources.slice(),oldTimers=new Set(pendingTimers());
  // Transition.
  let next:any;
  if(move==="mute"){voice.setSound(false);sound=false}
  if(move==="unmute"){voice.setSound(!sound);sound=!sound;if(!sound){voice.setSound(true);sound=true}}
  if(move==="quit")voice.stop();
  if(move==="new race"){next=race();voice.prix(next,0,names)}
  if(move==="pack switch")voice.configure({voices:true,voicePack:"chump",cleanFilter:true});
  if(move==="captions off")voice.captions(false);
  if(move==="voices off")voice.configure({voices:false,voicePack:"engineer",cleanFilter:true});
  if(move==="garage")voice.garage();
  await flush();
  // The old work settles: held fetches and decodes resolve (slow ones), the rest already failed.
  for(const k of [...net.held.keys()])if(k.includes(clip))release(k,state!=="first codec fails slowly");
  await flush();await flush();
  const after=net.fetched.slice(fetchedAt);
  const oldRequests=after.filter(u=>u.includes(clip));
  const oldStarts=ctx.sources.slice(startedBefore).filter((s:any)=>s.started&&s.clip===clip).length;
  const oldCaptionsOnScreen=oldShown.filter((el:any)=>el.parent).length;
  const tagCaptions=captions().filter(c=>c.line.startsWith("caster.tag.laser.")).length;
  // Old = made before the transition. The next session's own lines (match start, garage) may play.
  const live=oldSources.filter((s:any)=>s.started&&!s.stopped&&!s.ended).length;
  const timers=pendingTimers().filter(t=>oldTimers.has(t)).length;
  const newLive=ctx.sources.filter((s:any)=>!oldSources.includes(s)&&s.started&&!s.stopped).map((s:any)=>s.clip);
  const held=net.held.size;
  const music=v.music.level(ctx.currentTime);
  // A caption that was already on screen when audio was absent (caption-only) belongs to the old
  // session; every transition here ends that session or its output, except Captions off (audio
  // continues, words go) and unmute-from-muted (stop() on a Sound change).
  const row={n,state,move,requestsAfterCancel:oldRequests,oldStarts,oldCaptionsOnScreen,tagCaptionsNow:tagCaptions,oldLiveSources:live,oldPendingTimers:timers,nextSessionPlaying:newLive,held,music:+music.toFixed(3)};
  rows.push(row);
  const where=`#${n} ${state} → ${move}`;
  r.check(oldRequests.length===0,`${where}: no request for the cancelled session after the transition, got ${JSON.stringify(oldRequests)}`);
  // Captions off ends only the words: a slow decode still plays when it lands, with no caption.
  const plays=move==="captions off"&&(state==="slow decode"||state==="slow decode, Opus")?1:0;
  r.check(oldStarts===plays,`${where}: old clip starts after the transition ${oldStarts}, want ${plays}`);
  r.check(oldCaptionsOnScreen===0&&(move!=="captions off"||tagCaptions===0),`${where}: no old caption left on screen, got ${oldCaptionsOnScreen} (tag captions now ${tagCaptions})`);
  r.check(held===0,`${where}: no held work left, got ${held}`);
  const keeps=move==="captions off";  // audio is allowed to continue when only the words are turned off
  if(!keeps)r.check(live===0,`${where}: nothing from the old session left playing, got ${live}`);
  r.check(timers===0,`${where}: no pending timer from the old session, got ${timers}`);
  void madeBefore;void next;
 }
 // Pause panel (U19 lead): hush() silences the line on air and its pending decode; on resume the
 // session carries on (rotation kept, no backlog). prix/screen.ts must call it: proposed patch.
 {
  v.cache.clear();net.url.clear();net.decode.clear();browser.ogg=false;
  voice.setSound(true);voice.captions(true);voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
  const rc=race();voice.prix(rc,0,names);await flush();
  rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
  const first=captions().find(c=>c.line.startsWith("caster.tag.laser."))?.line;
  const hushed=typeof v.hush==="function";
  ctx.currentTime=100;
  if(hushed)v.hush();
  const playing=ctx.sources.filter((s:any)=>s.started&&!s.stopped&&!s.ended).length;
  const shown=captions().length;
  const music=v.music.level(101);
  ctx.currentTime=130;                                          // resume much later
  for(let f=0;f<5;f++){rc.tick=4001+f;voice.prix(rc,0,names)}await flush();
  const replayed=captions().length;
  rc.events.push(tag(9000,0,1));rc.tick=9000;voice.prix(rc,0,names);await flush();
  const second=captions().find(c=>c.line.startsWith("caster.tag.laser."))?.line;
  rows.push({case:"pause panel during a line, then resume",hushAvailable:hushed,playingAfterPause:playing,captionsAfterPause:shown,musicAfterPause:+music.toFixed(3),replayedOnResume:replayed,firstTag:first,nextTag:second});
  r.check(hushed&&playing===0&&shown===0,`pause: the line on air stops and its caption goes, got hush ${hushed}, ${playing} playing, ${shown} captions`);
  r.check(music>=.999,`pause: music back to full a second after the pause, got ${music.toFixed(3)}`);
  r.check(replayed===0,`resume: nothing replays, got ${replayed} caption(s)`);
  r.check(!!second&&second!==first,`resume: the session carries on (rotation kept), first ${first}, next ${second}`);
 }
 // After all 20: one clean session still works (no stuck state).
 {
  v.cache.clear();net.url.clear();net.decode.clear();browser.ogg=false;
  voice.setSound(true);voice.captions(true);voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
  const rc=race();voice.prix(rc,0,names);await flush();
  rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
  const ok=ctx.sources.some((s:any)=>s.started&&!s.stopped&&s.clip===clip)&&captions().some(c=>c.clip===clip);
  rows.push({case:"clean session after 20 transitions",tagPlaysWithCaption:ok});
  r.check(ok,"after 20 transitions a clean session plays the tag with its caption");
 }
 r.check(speech.length===0,`device speech touched ${speech.length} time(s)`);
 for(const x of rows)console.log(JSON.stringify(x));
 const out=r.done({rows});
 mkdirSync("checks/out",{recursive:true});writeFileSync("checks/out/duet-u22-fast-transitions.json",JSON.stringify(out,null,1));
 process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
