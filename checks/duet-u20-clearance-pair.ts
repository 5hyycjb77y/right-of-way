// checks/duet-u20-clearance-pair.ts · U20: two clearances on the same tick.
// Usage: zsh heavy.sh zsh checks/run.sh duet-u20-clearance-pair   (no browser, no audio device)
// Grand Prix fixtures (duet-harness): certified fork Clears (travel.clear) and certified gates
// (path-verified) for two or four crews on one tick, in both stream orders. Listeners: a solo seat,
// a spectator, a room seat (Crew N names), and four seats clearing together. For every cue the
// director selects, the check compares actor (crew), event and start across the selected cue, the
// caption node the player shows and the clip it starts. "Started" = fake source.start(); nothing
// is heard. Also: the listener's spotter take is readable for a HUD verdict tile; a held decode
// shows neither words nor sound until the clip starts; priorities are unchanged for a tag on the
// same tick. Writes checks/out/duet-u20-clearance-pair.json.
import {mkdirSync,writeFileSync} from "node:fs";
import {reporter,player,flush,reset,race,tag,fork,gateDone,net,release,captions,issued,line,speech} from "./duet-harness";
import {cueId} from "../voice/clips";

const r=reporter("duet-u20-clearance-pair");
const names=["Amber","Teal","Crew 3","Crew 4"];
const rows:Record<string,unknown>[]=[];
type Shown={voice:string;line:string;clip:string;text:string};
async function run(where:string,seat:number,given:string[]|undefined,events:any[],pre?:()=>void){
 reset();pre?.();
 const {voice,ctx}=await player();
 const v=voice as any;
 const picked:any[]=[];
 // Record what the director selected, without changing it: wrap the live director the player builds.
 const build=v.director.bind(v);
 v.director=()=>{const d=build();const w=Object.assign((s:any)=>{const c=d(s);picked.push(...c);return c},{retire:d.retire});return w};
 const rc=race();voice.prix(rc,seat,given);await flush();
 picked.length=0;
 rc.events.push(...events);rc.tick=events[0].tick;voice.prix(rc,seat,given);await flush();
 const shown:Shown[]=captions().filter(c=>/travel\.clear|path-verified/.test(c.line)).map(c=>({voice:c.voice,line:c.line,clip:c.clip,text:c.text}));
 const started=ctx.sources.filter((s:any)=>s.started&&/travel\.clear|path-verified/.test(s.clip)).map((s:any)=>s.clip);
 const cues=picked.filter(c=>c.event==="travel.clear"||c.event==="path-verified");
 return {voice,ctx,cues,shown,started,rc,where};
}
const crewName=(given:string[]|undefined,crew:string)=>given?.[+crew]??"Crew "+(+crew+1);
function agree(o:Awaited<ReturnType<typeof run>>,given:string[]|undefined){
 for(const c of o.cues){
  const cap=o.shown.find(s=>s.voice===c.voice);
  r.check(!!cap,`${o.where}: ${c.voice} selected ${c.lineId} for crew ${c.crew} but showed no caption`);
  if(!cap)continue;
  r.check(cap.line===c.lineId&&cap.text===c.caption,`${o.where}: ${c.voice} caption ${cap.line} "${cap.text}" vs selected ${c.lineId} "${c.caption}"`);
  if(/\{crew\}/.test(line(c.lineId).caption))r.check(cap.text.includes(crewName(given,c.crew)),`${o.where}: ${c.voice} caption "${cap.text}" should name crew ${crewName(given,c.crew)}`);
  const id=cueId(c);
  const has=id&&net.clips.some(x=>x.id===id);
  if(has)r.check(cap.clip===id&&o.started.includes(id),`${o.where}: ${c.voice} caption clip "${cap.clip}" and started ${JSON.stringify(o.started)} should both be ${id}`);
  else r.check(cap.clip===""&&!o.started.some(s=>s.startsWith(c.lineId)),`${o.where}: ${c.voice} has no recording for crew ${c.crew}: caption only, got clip "${cap.clip}"`);
 }
 r.check(o.shown.length===o.cues.length,`${o.where}: ${o.shown.length} clearance captions for ${o.cues.length} selected cues`);
}
const row=(o:Awaited<ReturnType<typeof run>>)=>({case:o.where,selected:o.cues.map(c=>({voice:c.voice,event:c.event,crew:c.crew,tick:c.tick,line:c.lineId})),captions:o.shown,started:o.started});

async function main(){
 const T=4000;
 // 1. Solo seat 0, two crews Clear on one tick, both stream orders: every voice names the listener.
 for(const order of ["other crew first","listener first"] as const){
  const pair=[fork(T,1,1,0),fork(T,0,1,1)];
  const events=order==="listener first"?[pair[1],pair[0]]:pair;
  const o=await run(`solo seat 0 · two Clears · ${order}`,0,names,events);
  rows.push(row(o));
  const caster=o.cues.find(c=>c.voice==="caster"),spotter=o.cues.find(c=>c.voice==="spotter");
  r.check(spotter?.crew==="0",`${o.where}: the spotter speaks for the listener's crew 0, got ${spotter?.crew}`);
  r.check(caster?.crew==="0",`${o.where}: the caster should name the listener's crew (Amber) when both Clear on one tick, got crew ${caster?.crew}`);
  agree(o,names);
  // The HUD verdict tile can draw the spotter's own take for the listener's event.
  const mine=events.find(e=>e.i===0);
  const t=o.voice.take(mine,"spotter");
  r.check(t?.lineId===spotter?.lineId,`${o.where}: take(event, spotter) should be ${spotter?.lineId}, got ${t?.lineId}`);
  r.check(o.voice.take(events.find(e=>e.i===1),"spotter")===undefined,`${o.where}: no spotter take for the other crew's Clear`);
  const words=o.voice.said?.(mine,"spotter");
  r.check(words===o.shown.find(x=>x.voice==="spotter")?.text,`${o.where}: said(event, spotter) "${words}" should equal the spotter caption`);
 }
 // 2. Spectator: no spotter; the caster keeps stream order (no listener crew to prefer).
 {
  const o=await run("spectator · two Clears",-1,names,[fork(T,1,1,0),fork(T,0,1,1)]);
  rows.push(row(o));
  r.check(o.cues.length===1&&o.cues[0]!.voice==="caster"&&o.cues[0]!.crew==="1",`${o.where}: one caster cue, stream order (crew 1), got ${JSON.stringify(o.cues.map(c=>[c.voice,c.crew]))}`);
  agree(o,names);
 }
 // 3. Room seat 1 (rooms pass no names: Crew N, no recording names them).
 {
  const o=await run("room seat 1 · two Clears",1,undefined,[fork(T,0,1,0),fork(T,1,1,1)]);
  rows.push(row(o));
  const caster=o.cues.find(c=>c.voice==="caster");
  r.check(caster?.crew==="1"&&o.cues.find(c=>c.voice==="spotter")?.crew==="1",`${o.where}: caster and spotter both for crew 1, got ${JSON.stringify(o.cues.map(c=>[c.voice,c.crew]))}`);
  agree(o,undefined);
 }
 // 4. Four seats Clear together, listener seat 2.
 {
  const o=await run("seat 2 · four Clears",2,names,[0,1,2,3].map(i=>fork(T,i,1,i%2 as 0|1)));
  rows.push(row(o));
  r.check(o.cues.every(c=>c.crew==="2")&&o.cues.length===2,`${o.where}: caster and spotter both for crew 2, got ${JSON.stringify(o.cues.map(c=>[c.voice,c.crew]))}`);
  agree(o,names);
 }
 // 5. The listener's gate (path-verified) and another crew's Clear on one tick.
 {
  const o=await run("solo seat 0 · other Clear + own gate",0,names,[fork(T,1,1,0),gateDone(T,0,2)]);
  rows.push(row(o));
  const caster=o.cues.find(c=>c.voice==="caster");
  // No caster line exists for path-verified; the listener's "gate" caster line is info and the other
  // crew's Clear is a call, so priority (unchanged) gives the caster the other crew's Clear.
  r.check(caster?.event==="travel.clear"&&caster.crew==="1",`${o.where}: priority unchanged: the caster calls crew 1's Clear (call outranks the gate's info line), got ${caster?.event} for crew ${caster?.crew}`);
  r.check(o.cues.find(c=>c.voice==="spotter")?.event==="path-verified",`${o.where}: the spotter calls the listener's gate`);
  agree(o,names);
 }
 // 6. Priorities unchanged: another crew's Clear and the listener's own tag on one tick.
 {
  reset();
  const {voice,ctx}=await player();
  const rc=race();voice.prix(rc,0,names);await flush();
  rc.events.push(fork(T,1,1,0),tag(T,0,1));rc.tick=T;voice.prix(rc,0,names);await flush();
  const caster=captions().filter(c=>c.voice==="caster").map(c=>c.line);
  rows.push({case:"other Clear + own tag on one tick",caster});
  r.check(caster.length===1&&/^caster\.travel\.clear\./.test(caster[0]!),`same tick, other crew's Clear and own tag: the existing order holds (the Clear, stream order), got ${caster}`);
 }
 // 7. Start: a held caster decode shows neither words nor sound until the clip starts; then both.
 {
  const id="caster.travel.clear.engineer.01.amber";
  // Hold before the session starts: the player warms (pre-decodes) Clear lines at race start.
  const o=await run("held caster decode",0,names,[fork(T,1,1,0),fork(T,0,1,1)],()=>{
   for(const c of net.clips)if(c.line.startsWith("caster.travel.clear."))net.decode.set(c.id,"hold");
  });
  const midCaption=o.shown.filter(s=>s.voice==="caster").length,midStart=o.started.filter(s=>s.startsWith("caster.")).length;
  for(const k of [...net.held.keys()])release(k);await flush();
  const after=captions().filter(c=>c.voice==="caster"),started=o.ctx.sources.filter((s:any)=>s.started&&s.clip.startsWith("caster.travel.clear.")).map((s:any)=>s.clip);
  rows.push({case:o.where,whileHeld:{captions:midCaption,starts:midStart},afterRelease:{captions:after.map(c=>c.clip),started}});
  r.check(midCaption===0&&midStart===0,`${o.where}: while decoding, no caster caption (${midCaption}) and no start (${midStart})`);
  r.check(after.length===1&&started.length===1&&after[0]!.clip===started[0]&&/\.amber$/.test(started[0]!),`${o.where}: after the decode, caption and clip together for Amber, got ${JSON.stringify(after.map(c=>c.clip))} / ${JSON.stringify(started)}`);
  void id;
 }
 r.check(speech.length===0,`device speech touched ${speech.length} time(s)`);
 r.check(issued("").every(el=>el.dataset.line!==undefined),"every caption node names its line");
 for(const x of rows)console.log(JSON.stringify(x));
 const out=r.done({rows});
 mkdirSync("checks/out",{recursive:true});writeFileSync("checks/out/duet-u20-clearance-pair.json",JSON.stringify(out,null,1));
 process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
