// checks/duet-u04-stale-session.ts · U04: no ghost calls after leaving a race.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u04-stale-session   (no browser, no audio device)
// Loading and decoding are held by hand (fake fetch and fake decodeAudioData), then a transition
// happens before the old promise settles: quit (stop), restart (new race), room reset, garage,
// pack switch, Sound off, and a new race whose own cue starts first. Twenty transitions, cycling
// through resolve, reject and delay. After each it counts live sources, pending timers, caption
// nodes, held work and music ducks, before and after the old promise settles.
// Also: a failed voice manifest schedules a 30 s retry timer; when it fires in a later session it
// must not reset that session's director (pacing, rotation and reminder state).
// Writes checks/out/duet-u04-stale-session.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,player,flush,reset,race,tag,fork,net,release,timers,pendingTimers,fire,captions,speech,body} from "./duet-harness";

const r=reporter("duet-u04-stale-session");
const names=["Amber","Teal","Crew 3","Crew 4"];
const clip="caster.tag.laser.engineer.01.amber-teal";
type Count={sources:number;timers:number;captions:number;held:number;ducks:number};
const rows:any[]=[];

async function main(){
const {voice,ctx}=await player();
const live=():Count=>({
 sources:ctx.sources.filter((s:any)=>s.started&&!s.stopped&&!s.ended).length,
 timers:pendingTimers().length,
 captions:captions().length,
 held:net.held.size,
 ducks:ctx.ducks.length,
});
voice.prix(race(),0,names);await flush();             // load the manifest once
const transitions=["quit","restart","room reset","garage","pack switch","sound off","new race cue first"] as const;
const outcomes=["resolve","reject","delay"] as const;
for(let n=0;n<20;n++){
 const kind=transitions[n%transitions.length]!,outcome=outcomes[n%outcomes.length]!;
 // Fresh session with a held decode for the tag clip.
 (voice as any).cache.clear();voice.setSound(true);
 voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
 net.decode.set(clip,"hold");
 const old=race();voice.prix(old,0,names);await flush();
 old.events.push(tag(4000,0,1));old.tick=4000;voice.prix(old,0,names);await flush();
 const held=[...net.held.keys()].filter(k=>k.includes(clip));
 const before=live();
 r.check(held.length===1&&before.captions===0&&before.sources===0,`#${n} ${kind}: the old tag should be decoding with nothing on air, got held ${held.length}, ${JSON.stringify(before)}`);
 const ducks0=ctx.ducks.length;
 // Transition.
 let next:any;
 if(kind==="quit")voice.stop();
 if(kind==="restart"){next=race();voice.prix(next,0,names);await flush()}
 if(kind==="room reset"){next=race();(voice as any).begin(next,"0");}
 if(kind==="garage")voice.garage();
 if(kind==="pack switch")voice.configure({voices:true,voicePack:"chump",cleanFilter:true});
 if(kind==="sound off")voice.setSound(false);
 if(kind==="new race cue first"){next=race();voice.prix(next,0,names);await flush();next.events.push(fork(4000,0,1,1));next.tick=4000;voice.prix(next,0,names);await flush()}
 const mid=live();
 // The old promise settles now.
 net.decode.delete(clip);
 for(const k of held){
  if(outcome==="delay"){await flush();await flush()}
  release(k,outcome!=="reject");
 }
 await flush();
 const after=live();
 const oldCaption=captions().some(c=>c.line.startsWith("caster.tag.laser."));
 const oldSource=ctx.sources.some((s:any)=>s.clip===clip&&s.started);
 const where=`#${n} ${kind} · old decode ${outcome}`;
 r.check(!oldCaption,`${where}: the old tag's caption escaped into the next session`);
 r.check(!oldSource,`${where}: the old tag's clip started after the transition`);
 // Music ducks only at source.start, so no old start means no old duck; ramps after a transition
 // come from the next session's own cues (match.start and the like) and are listed per row.
 const newDucks=ctx.ducks.length-ducks0;
 r.check(after.held===0,`${where}: work still held after release: ${after.held}`);
 const extraTimers=pendingTimers().filter(t=>t.ms!==30000).length;
 r.check(after.timers===mid.timers||extraTimers<=mid.timers,`${where}: a timer appeared after the transition (${mid.timers} → ${after.timers})`);
 rows.push({n,transition:kind,oldDecode:outcome,musicRampsFromNextSession:newDucks,before,afterTransition:mid,afterSettle:after,oldCaption,oldClipStarted:oldSource,
  newSessionCaptions:captions().map(c=>c.line)});
 // Clean up this round's surviving caption timers so counts stay per round.
 voice.stop();for(const t of pendingTimers())t.cleared=true;body.children.find(c=>c.id==="voiceCaptions")!.children=[];
}
r.check(speech.length===0,"device speech touched");

// A late prix() from the old race's screen after the new race began: record what happens.
{
 voice.setSound(true);voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
 const a=race();voice.prix(a,0,names);await flush();
 for(const t of [4000,8000])a.events.push(tag(t,0,1));a.tick=8000;voice.prix(a,0,names);await flush();
 const b=race();voice.prix(b,0,names);await flush();
 const cuesBefore=(globalThis as any).__c=0;
 const v:any=voice,play=v.play.bind(v);let replayed:string[]=[];v.play=(c:any)=>{replayed.push(c.lineId+"@"+c.tick);return play(c)};
 voice.prix(a,0,names);await flush();
 v.play=play;
 rows.push({lateOldRacePrix:{replayed,note:"prix() with the old race switches the session back and re-reads its log from the start"}});
 void cuesBefore;
}

// The failed-manifest retry timer must not reset a later session's director.
{
 reset();
 net.manifest="404";
 const p=await player();
 const s1=race();p.voice.prix(s1,0,names);await flush();
 const retry=timers.filter(t=>t.ms===30000&&!t.cleared&&!t.fired);
 r.check(retry.length===1,`manifest 404: one 30 s retry timer expected, got ${retry.length}`);
 const s2=race();p.voice.prix(s2,0,names);await flush();
 s2.events.push(fork(4000,0,1,1));s2.tick=4000;p.voice.prix(s2,0,names);await flush();
 const director=(p.voice as any).direct;
 for(const t of retry)fire(t);
 const kept=(p.voice as any).direct===director;
 r.check(kept,"manifest retry: the timer from an earlier session reset the current session's director (pacing, rotation and Clear reminders start over)");
 // Consequence: the same certified Clear 20 s later should stay a reminder.
 const v:any=p.voice,play=v.play.bind(v);const again:string[]=[];v.play=(c:any)=>{again.push(c.lineId);return play(c)};
 s2.events.push(fork(6400,0,1,1,"again"));s2.tick=6400;p.voice.prix(s2,0,names);await flush();
 const repeated=again.filter(x=>x.includes(".travel.clear.")).length;
 r.check(repeated===0,`manifest retry: a standing Clear 40 s later was re-announced after the director reset (${again.join(", ")})`);
 rows.push({manifestRetry:{timers:retry.length,directorKept:kept,clearReannounced:repeated}});
}

mkdirSync("checks/out",{recursive:true});
writeFileSync("checks/out/duet-u04-stale-session.json",JSON.stringify(r.done({rows}),null,1)+"\n");
process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
