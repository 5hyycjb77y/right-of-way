import assert from "node:assert/strict";
import {readFileSync,readdirSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {gunzipSync} from "node:zlib";
import {measuredDurations,cueId,type Clip} from "../voice/clips";
import {liveDirector} from "../voice/director";
import {VOICE_HZ,clipKey,directVoice,lineCooldownBaseline,type Basis,type Cue,type Priority,type VoiceContext,type VoiceEvent,type VoiceLine} from "../voice/director";

const DEFAULT:VoiceContext={pack:"engineer",filterExplicit:true,listenerCrew:"a"};
const line=(id:string,event:string,priority:Priority="info",other:Partial<VoiceLine>={}):VoiceLine=>
  ({id,event,priority,voice:"caster",pack:"both",cooldownS:0,text:"A line.",caption:"A line.",...other});
const event=(id:string,tick:number,basis:Basis="game rule",other:Partial<VoiceEvent>={}):VoiceEvent=>({event:id,tick,basis,...other});
function invariant(schedule:readonly Cue[],lines:readonly VoiceLine[],stream:readonly VoiceEvent[],context:VoiceContext) {
  const byId=new Map(lines.map(l=>[l.id,l])), voice=new Map<string,number>();
  for(const c of schedule) {
    const l=byId.get(c.lineId);
    assert(l);
    assert.equal(l.event,c.event);
    assert(l.requires!=="certified"||c.basis==="certified","non-certified input admitted a certified line");
    assert(!l.explicit||context.pack==="chump","explicit line outside the chump pack");
    assert(!l.explicit||!context.filterExplicit||c.variant==="clean","filter leaked explicit audio");
    assert(c.clips.filter(x=>x.kind==="line").every(x=>x.variant===c.variant),"clip/caption branch mismatch");
    assert(stream.some(e=>e.event===c.event&&e.basis===c.basis&&e.tick===c.tick&&e.crew===c.crew),"line has no originating event");
    assert(c.tick>=(voice.get(c.voice)??0),"a voice overlapped itself");
    assert(c.endTick>c.tick);
    voice.set(c.voice,c.endTick);
  }
}
function selfTest() {
  const ordinary=line("ordinary","gate","call");
  const warn=line("warn","advisory.proximity","safety");
  const waiting=line("waiting","call.held-at-door","caution");
  const lines=[ordinary,warn,waiting];
  let s=directVoice(lines,[event("gate",0),event("call.held-at-door",20),event("advisory.proximity",30)],DEFAULT);
  assert.deepEqual(s.map(c=>[c.lineId,c.tick,c.endTick]),[["ordinary",0,30],["warn",30,96]],"only safety can cut short, no overlap");
  s=directVoice([...lines,line("guard","other","ambient")],[event("call.held-at-door",0),event("other",0),event("gate",0),event("advisory.proximity",0)],DEFAULT);
  assert.equal(s[0]?.lineId,"warn","safety priority");
  assert.equal(directVoice(lines,[event("call.held-at-door",0),event("gate",0)],DEFAULT)[0]?.lineId,"ordinary","call before caution");
  const clear=line("clear","travel.clear","call",{requires:"certified",text:"Clear.",caption:"Clear."});
  const clogged=Array.from({length:2800},(_,tick)=>event("travel.clear",tick,"certified",{crew:"a"}));
  assert.deepEqual(directVoice([clear],clogged,DEFAULT).map(c=>c.tick),[0,2700],"one certified reminder after 45 seconds");
  assert.equal(directVoice([clear],[event("travel.clear",0),event("travel.clear",1,"certified"),event("travel.blocked",1,"certified")],DEFAULT).length,0,"truth and contradictory same-tick verdicts");
  assert.equal(directVoice([clear],[event("travel.clear",0,"certified"),event("travel.blocked",900,"certified"),
    event("travel.clear",901,"certified")],DEFAULT).at(-1)?.tick,901,"actual verdict transition re-arms the line");
  const bad=line("tag-certified","tag.laser","info",{requires:"certified"});
  assert.equal(directVoice([bad],[event("tag.laser",0)],DEFAULT).length,0,"planted certified line on game-rule event");
  assert.equal(directVoice([line("buffer","call.buffer-hold")],[event("call.buffer-hold",0)],DEFAULT).length,0,"caption-only buffer");
  const dirty=line("dirty","match.start","info",{pack:"chump",explicit:true,text:"Damn, {crew}!",caption:"Damn, {crew}!",
    clean:{text:"Go, {crew}!",caption:"Go, {crew}!"}});
  const start=[event("match.start",0,"game rule",{vars:{crew:"Teal"}})];
  assert.equal(directVoice([dirty],start,DEFAULT).length,0,"no explicit line in engineer");
  const filtered={...DEFAULT,pack:"chump"} as const;
  assert.equal(directVoice([dirty],[event("match.start",0)],filtered).length,0,"never fills a missing variable");
  assert.equal(directVoice([{...dirty,clean:undefined}],start,filtered).length,0,"fail closed on absent clean alternate");
  s=directVoice([dirty],start,filtered,{[clipKey("dirty","clean")]:42});
  assert.equal(s[0]?.endTick,42,"measured clip table can replace the model");
  assert.deepEqual(s[0]?.clips,[{kind:"line",lineId:"dirty",variant:"clean",part:0},{kind:"value",slot:"crew",value:"Teal"},
    {kind:"line",lineId:"dirty",variant:"clean",part:1}]);
  assert.equal(s[0]?.caption,"Go, Teal!");
  assert.equal(cueId(s[0]!),"dirty.clean.teal");
  assert.equal(cueId({...s[0]!,clips:[{kind:"value",slot:"crew",value:"Ash"}]}),undefined);
  invariant(s,[dirty],start,filtered);
  assert.throws(()=>invariant([{...s[0]!,variant:"original"}],[dirty],start,filtered),/filter leaked/);
  const repeat=[line("slow","event","info",{cooldownS:10}),line("quick","event")];
  assert.deepEqual(directVoice(repeat,[0,300,599,600,1199,1200].map(t=>event("event",t)),DEFAULT)
    .map(c=>[c.lineId,c.tick]),[["quick",0],["slow",599],["quick",1199]],"a brief line does not defeat another variant's authored cooldown");
  const unfiltered={...filtered,filterExplicit:false};
  assert.equal(directVoice([dirty],start,unfiltered)[0]?.caption,"Damn, Teal!");
  const alt=[line("a","thing"),line("b","thing"),line("c","thing")], repeated=[0,500,1000,1500,2000,2500].map(t=>event("thing",t));
  assert.deepEqual(directVoice(alt,repeated,DEFAULT).map(c=>c.lineId),["a","b","c","a","b","c"]);
  assert.equal(directVoice(alt,[],DEFAULT).length,0,"silence never fabricates an event");
  assert.equal(JSON.stringify(directVoice(alt,repeated,DEFAULT)),JSON.stringify(directVoice(alt.slice().reverse(),repeated,DEFAULT)));
  assert.throws(()=>invariant([{...directVoice([bad],[event("tag.laser",0,"certified")],DEFAULT)[0]!,basis:"game rule"}],
    [bad],[event("tag.laser",0)],DEFAULT),/non-certified/);
  const foreign=[line("local","gate","call",{voice:"spotter"})];
  assert.equal(directVoice(foreign,[event("gate",0,"certified",{crew:"b"})],DEFAULT).length,0,"spotter listens to own crew only");
  assert.throws(()=>directVoice(alt,[event("thing",NaN)],DEFAULT));
  console.log("VOICE-PACE self-test passed: basis, explicit/clean, clip stitching, safety cutoff, priority, routing, duration override, clear transition, stable rotation, silence.");
}
type Hit={tick:number;event:string;basis:string;crew?:string;i?:number};
type Row={seed:number;options?:{map?:string;mode:string;variant?:string};ticks:number;over?:boolean;done?:boolean;hits?:Hit[];voiced?:Hit[]};
type Catalog={lines:VoiceLine[];events:Record<string,{vars:readonly string[]}>};
function read<T>(file:string):T {
  const b=readFileSync(file);
  return JSON.parse(file.endsWith(".gz")?gunzipSync(b).toString("utf8"):b.toString("utf8")) as T;
}
function summarize(schedule:readonly Cue[],ticks:number) {
  const window=schedule.filter(c=>c.tick<ticks);
  const caster=window.filter(c=>c.voice==="caster");
  let longest=0,prev=0;
  for(const c of caster){longest=Math.max(longest,c.tick-prev);prev=Math.min(ticks,c.endTick);}
  longest=Math.max(longest,ticks-prev);
  const total:Record<string,number>={};
  for(const c of window)total[c.voice]=(total[c.voice]??0)+Math.min(ticks,c.endTick)-c.tick;
  const share=Object.fromEntries(Object.entries(total).map(([voice,n])=>[voice,n/ticks]));
  return {share,talk:Math.max(0,...Object.values(total))/ticks,silenceS:longest/VOICE_HZ,lines:window.length,
    casterPerMinute:caster.length*3600/ticks};
}
function eventOf(h:Hit,catalog:Catalog,pacingFixture:boolean):VoiceEvent {
  assert(h.basis==="certified"||h.basis==="game rule","unmapped basis: "+h.basis);
  const crew=h.crew??(h.i===undefined?undefined:"p"+h.i);
  const vars:Record<string,string|number>={};
  // A known side can be read from a crew id. The other old census payloads were
  // dropped. Technical timing fixtures use an explicit neutral placeholder only;
  // those captions never leave the check and are not proposed voice content.
  if(crew?.startsWith("teal-"))vars.crew="Teal";
  if(crew?.startsWith("amber-"))vars.crew="Amber";
  if(pacingFixture)for(const v of catalog.events[h.event]?.vars??[])if(!Object.hasOwn(vars,v))vars[v]=v==="gate"?2:"Example";
  return {event:h.event,tick:h.tick,basis:h.basis,...(crew===undefined?{}:{crew}),vars};
}
function replay(input:string,output:string) {
  const catalog=read<Catalog>("voice-lines.json");
  const measured=measuredDurations(read<{clips:Clip[]}>("voice-clips/voice.json").clips);
  assert.equal(catalog.lines.length,188,"expected final script");
  const dirs=readdirSync(input).filter(x=>/^c2-.*\.json\.gz$/.test(x)).sort();
  assert.equal(dirs.length,3,"expected all three native input streams");
  const rows=[...dirs.flatMap(f=>read<{runs:Row[]}>(join(input,f)).runs),
    ...read<{runs:Row[]}>(join(input,"census-prix.json.gz")).runs];
  assert.equal(rows.length,57);
  const evidence=[];
  for(const r of rows) {
    assert(r.over||r.done,"Duet ledger includes unfinished match");
    const source=r.hits??r.voiced??[];
    const mode=r.options?(r.options.map??"crossdock")+"/"+r.options.mode+(r.options.variant&&r.options.variant!=="classic"?"/"+r.options.variant:""):"grand-prix";
    const raw=source.map(h=>eventOf(h,catalog,false)), mock=source.map(h=>eventOf(h,catalog,true));
    const listeners=mode==="grand-prix"?["p0"]:[...new Set(raw.flatMap(e=>e.crew?[e.crew]:[]))].sort();
    if(!listeners.length)listeners.push("");
    for(const listenerCrew of listeners)for(const [pack,filterExplicit] of [["engineer",true],["chump",true],["chump",false]] as const) {
      const ctx={pack,filterExplicit,listenerCrew};
      const stock=lineCooldownBaseline(catalog.lines,raw,ctx);
      const paced=directVoice(catalog.lines,raw,ctx);
      const recorded=directVoice(catalog.lines,raw,ctx,measured);
      invariant(recorded,catalog.lines,raw,ctx);
      const live=liveDirector(catalog.lines,ctx,measured);
      const batches:VoiceEvent[][]=[];
      for(const event of raw){
        if(batches.at(-1)?.[0]?.tick!==event.tick)batches.push([]);
        batches.at(-1)!.push(event);
      }
      assert.deepEqual(batches.flatMap(batch=>live(batch)),recorded,"streaming director drift");
      const stockMock=lineCooldownBaseline(catalog.lines,mock,ctx);
      const pacedMock=directVoice(catalog.lines,mock,ctx);
      invariant(paced,catalog.lines,raw,ctx);invariant(pacedMock,catalog.lines,mock,ctx);
      assert.equal(JSON.stringify(paced),JSON.stringify(directVoice(catalog.lines,raw,ctx)),"schedule drift between repeated runs");
      evidence.push({mode,seed:r.seed,ticks:r.ticks,listenerCrew,pack,filterExplicit,events:source.length,
        before:summarize(stock,r.ticks),after:summarize(paced,r.ticks),recorded:summarize(recorded,r.ticks),
        timingFixture:{before:summarize(stockMock,r.ticks),after:summarize(pacedMock,r.ticks)}});
    }
  }
  // Rolling has clock calls only. Its verified tape is separate from Dot's census.
  // As above, the result at the exclusive end tick is outside the live-time window.
  const rolling=[];
  if(process.argv[4]){
    const tape=read<{reason:string;hashes:string[];plan:{version:string;limit:number}}>(process.argv[4]);
    assert(tape.plan.version.startsWith("row-rolling/")&&tape.reason==="finish");
    const ticks=tape.hashes.length;
    assert.equal(ticks,tape.plan.limit);
    const clock=[event("match.start",0),event("match.final-30",ticks-1800)];
    for(const pack of ["engineer","chump"] as const){
      const ctx={...DEFAULT,pack};
      rolling.push({pack,ticks,after:summarize(directVoice(catalog.lines,clock,ctx),ticks),
        recorded:summarize(directVoice(catalog.lines,clock,ctx,measured),ticks)});
    }
  }
  writeFileSync(output,JSON.stringify({matches:rows.length,modes:new Set(evidence.map(m=>m.mode)).size,evidence,rolling})+"\n");
  console.log("VOICE-PACE replayed "+rows.length+" supplied census runs, "+new Set(evidence.map(m=>m.mode)).size+" mode/map rows, "+evidence.length+" listener/pack views; certified and explicit gates held.");
}
selfTest();
const [input,output="checks/out/voice-pace-ledger.json"]=process.argv.slice(2);
if(input)replay(input,output);
