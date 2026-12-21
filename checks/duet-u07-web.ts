// checks/duet-u07-web.ts · U07 body (run through duet-u07-mode-switch.ts, which applies the web voice swap): clean mode and pack changes at every stage of a cue.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u07-mode-switch   (launcher; no browser, no audio device)
// The explicit take is CHUMP's 4th laser-tag line (caster.tag.laser.chump.04, rotation order),
// with the clean filter off. The switch (clean on, or pack to Engineer) lands at one stage:
//   queue     prix() called, batch not yet resumed (same frame)
//   decode    the director picked the take, its decode is held, then released after the switch
//   started   the take's fake source started
// After the switch nothing of the old selection may start or stay captioned, and the next tag
// follows the new selection, HUD label included (items/calls.ts caster via the player's take).
// Also: Engineer → CHUMP the same way, a missing clean recording (caption only, never the original
// clip), an explicit line with no clean copy (never selected), and a pack switch while the audio
// context is suspended (paused): no backlog on resume. Writes checks/out/duet-u07-mode-switch.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,flush,reset,race,tag,net,release,captions,issued,catalogue,lines,pendingTimers,audioContext} from "./duet-harness";
import {voice as singleton} from "../voice/runtime";
import type {VoicePlayer,VoiceSettings} from "../voice/player";
import {liveDirector,type VoiceLine} from "../voice/director";
import {caster} from "../items/calls";

const r=reporter("duet-u07-mode-switch");
const names=["Amber","Teal","Crew 3","Crew 4"];
const rows:any[]=[];
const explicitClip="caster.tag.laser.chump.04.amber-teal";

/** The page's own player (the one the HUD reads), reset to a clean state for each case. */
async function player(settings:Partial<VoiceSettings>){
 const voice=singleton as unknown as VoicePlayer,v=voice as any;
 v.cache.clear();v.clips.clear();v.ready=undefined;
 voice.configure({voices:true,voicePack:"engineer",cleanFilter:true,...settings});
 const ctx=audioContext();voice.connect(ctx);
 return {voice,ctx};
}
async function main(){
for(const change of ["clean on","pack to Engineer"] as const)for(const stage of ["queue","decode","started"] as const){
 reset();
 const {voice,ctx}=await player({voicePack:"chump",cleanFilter:false});
 const rc=race();voice.prix(rc,0,names);await flush();
 for(const t of [4000,8000,12000]){rc.events.push(tag(t,0,1));rc.tick=t;voice.prix(rc,0,names);await flush()}
 if(stage==="decode")net.decode.set(explicitClip,"hold");
 const e4=tag(16000,0,1);rc.events.push(e4);rc.tick=16000;voice.prix(rc,0,names);
 if(stage!=="queue")await flush();
 const picked=issued("caster.tag.laser.chump.04").length;
 const startedBefore=ctx.sources.filter((s:any)=>s.clip===explicitClip&&s.started).length;
 if(change==="clean on")voice.configure({voices:true,voicePack:"chump",cleanFilter:true});
 else voice.configure({voices:true,voicePack:"engineer",cleanFilter:false});
 const switchedAt=ctx.sources.length;
 if(stage==="decode"){net.decode.delete(explicitClip);for(const k of [...net.held.keys()])release(k)}
 await flush();
 const lateStarts=ctx.sources.slice(switchedAt).filter((s:any)=>s.clip===explicitClip&&s.started).length;
 const live=ctx.sources.filter((s:any)=>s.clip===explicitClip&&s.started&&!s.stopped).length;
 const shown=captions().filter(c=>c.line==="caster.tag.laser.chump.04"&&c.variant==="original").length;
 const hud=caster(e4,names);
 const where=`${change} · at ${stage}`;
 r.check(lateStarts===0&&live===0,`${where}: the explicit original take started or kept playing after the switch (late ${lateStarts}, live ${live})`);
 r.check(shown===0,`${where}: the explicit original caption is still on screen`);
 r.check(!/Damn/.test(hud),`${where}: HUD label still shows the explicit original: "${hud}"`);
 // Next tag follows the new selection (new director: rotation restarts at .01 for the new pack).
 const e5=tag(20000,0,1);rc.events.push(e5);rc.tick=20000;voice.prix(rc,0,names);await flush();
 const next=captions().find(c=>c.voice==="caster");
 const wantPack=change==="clean on"?"chump":"engineer";
 r.check(!!next&&next.line.startsWith("caster.tag.laser."+wantPack+".")&&caster(e5,names)===next.text,`${where}: next tag should use ${wantPack} and match the HUD, got ${JSON.stringify(next)} vs "${caster(e5,names)}"`);
 rows.push({case:where,explicitPicked:picked,startedBeforeSwitch:startedBefore,startedAfterSwitch:lateStarts,stillPlaying:live,originalCaptionShown:shown,hudAfterSwitch:hud,
  nextTag:next?{line:next.line,variant:next.variant,clip:next.clip,text:next.text}:null});
}
// Missing clean recording: caption in clean words, no clip, never the original recording.
{
 reset();
 net.clips=catalogue.filter(c=>!(c.line==="caster.tag.laser.chump.04"&&c.variant==="clean"));
 const {voice,ctx}=await player({voicePack:"chump",cleanFilter:true});
 const rc=race();voice.prix(rc,0,names);await flush();
 for(const t of [4000,8000,12000,16000]){rc.events.push(tag(t,0,1));rc.tick=t;voice.prix(rc,0,names);await flush()}
 const c=captions().find(c=>c.voice==="caster")!;
 const clean=lines.find(l=>l.id==="caster.tag.laser.chump.04")!.clean!.caption.replace("{by}","Amber").replace("{victim}","Teal");
 r.check(c.line==="caster.tag.laser.chump.04"&&c.variant==="clean"&&c.clip===""&&c.text===clean,`missing clean clip: want clean caption only, got ${JSON.stringify(c)}`);
 r.check(!ctx.sources.some((s:any)=>s.clip===explicitClip),"missing clean clip: the original explicit recording must never stand in");
 rows.push({case:"clean on, clean recording missing",caption:c});
}
// An explicit line without a clean copy is never selected under the filter (director alone).
{
 const fake=[{id:"x.caster.test.01",voice:"caster",event:"test",pack:"chump",priority:"info",cooldownS:0,text:"Rude.",caption:"Rude.",explicit:true}] as VoiceLine[];
 const d=liveDirector(fake,{pack:"chump",filterExplicit:true});
 const out=d([{event:"test",tick:100,basis:"game rule"}]);
 r.check(out.length===0,`explicit line with no clean copy: never selected, got ${out.map(c=>c.lineId)}`);
}
// Pack switch while paused (suspended context): caption-only cue, then switch, then resume.
{
 reset();
 const {voice,ctx}=await player({voicePack:"chump",cleanFilter:false});
 ctx.state="suspended";
 const rc=race();voice.prix(rc,0,names);await flush();
 rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
 const during=captions().filter(c=>c.voice==="caster").map(c=>c.line);
 const timersDuring=pendingTimers().length;
 voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
 ctx.state="running";
 voice.prix(rc,0,names);await flush();              // resume: no new events
 const after=captions().map(c=>c.line);
 r.check(during.length===1&&ctx.sources.filter((s:any)=>s.started).length===0,`paused: caption only while suspended, got ${during} and ${ctx.sources.length} sources`);
 r.check(after.length===0&&pendingTimers().length===0,`paused then pack switch: nothing replays on resume, got captions ${after} and ${pendingTimers().length} timers`);
 rows.push({case:"pack switch while suspended",captionsWhilePaused:during,timersWhilePaused:timersDuring,captionsAfterResume:after,startsAfterResume:ctx.sources.filter((s:any)=>s.started).length});
}
mkdirSync("checks/out",{recursive:true});
writeFileSync("checks/out/duet-u07-mode-switch.json",JSON.stringify(r.done({rows}),null,1)+"\n");
process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
