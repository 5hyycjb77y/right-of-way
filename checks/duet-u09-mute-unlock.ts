// checks/duet-u09-mute-unlock.ts · U09: mute, captions and audio unlock.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u09-mute-unlock   (no browser, no audio device)
// Simulated with a fake AudioContext whose state is set by hand ("suspended" before the first
// gesture or while paused, "running" after resume). Measures, for each case, fake source starts,
// caption nodes, timers and clip requests: muted launch (Sound off before any gesture), first
// gesture after events were missed, suspended context, pause/resume, rapid mute toggles, return to
// the garage, and a deliberate mute (Voices off, Sound off) against an absent recording.
// The two "OPEN" rows are what the code does today against the accessibility setting; they are
// recorded, not asserted (see checks/duet-u09-captions-open.ts for the failing form).
// Writes checks/out/duet-u09-mute-unlock.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,player,flush,reset,race,tag,net,catalogue,captions,issued,pendingTimers,body,speech} from "./duet-harness";
import {VoicePlayer} from "../voice/player";
import {audioContext} from "./duet-harness";

const r=reporter("duet-u09-mute-unlock");
const names=["Amber","Teal"];
const rows:any[]=[];
const starts=(ctx:any)=>ctx.sources.filter((s:any)=>s.started&&s.clip.startsWith("caster.tag")).length;

async function main(){
// 1. Muted launch: sound.ts never creates an AudioContext while Sound is off (wake() returns), so
// connect() is never called. The player has no context and no caption element in the page.
{
 reset();
 const voice=new VoicePlayer();
 voice.configure({voices:true,voicePack:"engineer",cleanFilter:true});
 voice.setSound(false);
 const rc=race();voice.prix(rc,0,names);rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
 const display=body.children.some(c=>c.id==="voiceCaptions");
 // Since U18: captions follow the Captions setting (default on), so the match-start line is captioned
 // without a context or any request; the seat's own tag is labelled by the HUD, so no second caption.
 r.check(net.fetched.length===0&&issued("caster.tag.").length===0&&issued("").every(e=>!e.dataset.clip),`muted launch: no request, no tag caption (HUD labels it), no clip; got ${net.fetched.length} requests, ${issued("caster.tag.").length} tag captions`);
 rows.push({case:"muted launch (Sound off, no AudioContext yet)",captionElementInPage:display,captionNodes:issued().length,requests:net.fetched.length,
  note:"since U18: captions without audio; the seat's own tag is labelled by the HUD only"});
 // First gesture after the tag: sound on, context created and connected. Nothing from before replays.
 voice.setSound(true);const ctx=audioContext();voice.connect(ctx);
 voice.prix(rc,0,names);await flush();
 r.check(starts(ctx)===0&&captions().filter(c=>c.line.startsWith("caster.tag")).length===0,"first gesture: the missed tag must not replay");
 rc.events.push(tag(8000,0,1));rc.tick=8000;voice.prix(rc,0,names);await flush();
 r.check(captions().some(c=>c.line.startsWith("caster.tag")),"first gesture: the next tag is called");
 rows.push({case:"first gesture after a missed tag",replayedStarts:0,nextTagCalled:true});
}
// 2. Suspended context (before unlock, or paused): caption only with a timer, never a start; on
// resume nothing queued plays.
{
 reset();
 const {voice,ctx}=await player();
 ctx.state="suspended";
 const rc=race();voice.prix(rc,0,names);await flush();
 rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
 const c=captions().filter(c=>c.line.startsWith("caster.tag"));
 const t=pendingTimers().length;
 r.check(c.length===1&&starts(ctx)===0&&t>=1,`suspended: caption only (${c.length}), no start (${starts(ctx)}), a timer (${t})`);
 ctx.state="running";
 for(let f=0;f<10;f++){rc.tick=4001+f;voice.prix(rc,0,names)}
 await flush();
 r.check(starts(ctx)===0,"resume: no backlog starts");
 rows.push({case:"suspended then resumed",caption:c[0]?.text,clip:c[0]?.clip??"",startsWhileSuspended:0,startsAfterResume:starts(ctx),timers:t});
}
// 3. Rapid mute toggles between and during events: no duplicate cue, no backlog after unmute.
{
 reset();
 const {voice,ctx}=await player();
 const rc=race();voice.prix(rc,0,names);await flush();
 rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);
 for(let i=0;i<10;i++){voice.setSound(i%2===1)}                  // ends on (i=9 → true)
 await flush();
 const afterToggles={starts:starts(ctx),captions:captions().filter(c=>c.line.startsWith("caster.tag")).length};
 rc.events.push(tag(4100,0,1));rc.tick=4100;voice.prix(rc,0,names);await flush();
 for(let i=0;i<10;i++){voice.setSound(i%2===1);voice.prix(rc,0,names)}
 await flush();
 const tagNodes=issued("caster.tag.laser.").length;
 r.check(afterToggles.starts===0&&afterToggles.captions===0,`toggles during a pending batch: the batch is dropped, got ${JSON.stringify(afterToggles)}`);
 r.check(tagNodes<=1&&ctx.sources.filter((s:any)=>s.started&&!s.stopped).length<=1,`toggles: at most one live tag cue, got ${tagNodes} nodes`);
 rows.push({case:"rapid mute toggles",afterFirstToggles:afterToggles,tagCaptionNodesTotal:tagNodes,liveSources:ctx.sources.filter((s:any)=>s.started&&!s.stopped).length});
}
// 4. Return to the garage from a race: race cues stop; the garage line plays once.
{
 reset();
 const {voice,ctx}=await player();
 const rc=race();voice.prix(rc,0,names);await flush();
 rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
 voice.garage();await flush();voice.garage();await flush();
 const shown=captions().map(c=>c.line);
 r.check(!shown.some(l=>l.startsWith("caster.tag"))&&issued("").filter(e=>e.dataset.line?.includes("garage")).length<=1,`garage: race captions gone, one garage line, got ${shown}`);
 rows.push({case:"return to garage",captionsShown:shown,liveSources:ctx.sources.filter((s:any)=>s.started&&!s.stopped).map((s:any)=>s.clip)});
}
// 5. Deliberate mute versus an absent recording.
for(const [name,settings,clips] of [["Voices off",{voices:false},catalogue],["absent recording",{},catalogue.filter(c=>!c.line.startsWith("caster.tag.laser."))]] as const){
 reset();net.clips=clips as any;
 const {voice,ctx}=await player(settings as any);
 const rc=race();voice.prix(rc,0,names);await flush();
 rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
 const c=captions().filter(c=>c.line.startsWith("caster.tag"));
 const want=name==="Voices off"?0:1;
 r.check(c.length===want&&starts(ctx)===0,`${name}: ${want} caption, no start; got ${c.length} and ${starts(ctx)}`);
 rows.push({case:name,captions:c.length,starts:starts(ctx),clipRequests:net.fetched.filter(u=>/\.(ogg|m4a)$/.test(u)).length});
}
// 6. Sound off mid-race (sound.ts setEnabled(false) → voice.setSound(false)).
{
 reset();
 const {voice,ctx}=await player();
 const rc=race();voice.prix(rc,0,names);await flush();
 voice.setSound(false);
 rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
 rows.push({case:"Sound off mid-race",captions:captions().filter(c=>c.line.startsWith("caster.tag")).length,starts:starts(ctx),note:"OPEN vs access.options.captions: the voice caption disappears with the sound"});
 voice.setSound(true);voice.prix(rc,0,names);await flush();
 r.check(starts(ctx)===0&&!captions().some(c=>c.line.startsWith("caster.tag")),"Sound back on: the tag missed while muted never replays");
}
r.check(speech.length===0,"device speech touched");
rows.push({case:"keyboard focus and screen reader",note:"UNOBSERVED (no browser). From code: #voiceCaptions is aria-live=polite with pointer-events:none, takes no focus, and each caption is a new child node, so a screen reader would announce each line once; nothing is announced while Sound or Voices is off."});
rows.push({case:"caption settings in code",note:"access/settings.ts has captions (default true) and soundEnabled; only match-screen.ts reads captions. voice/player.ts reads neither: its captions follow Sound and Voices, not the Captions setting."});
mkdirSync("checks/out",{recursive:true});
writeFileSync("checks/out/duet-u09-mute-unlock.json",JSON.stringify(r.done({rows}),null,1)+"\n");
process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
