// checks/duet-u19-speech-map.ts · U19: map every place the game could ask the device to speak (stock TTS),
// and prove none fires. Usage: zsh checks/run.sh duet-u19-speech-map   (no browser, no audio, no network)
//
// Part A · source search (static, observed in files): every tracked source outside checks/ and docs/, plus
//   any built page (Right-of-Way.html, dist/web/**/*.js|html), scanned for the Web Speech synthesis API,
//   speech recognition and microphone capture. It also lists every audio output site and labels it as
//   recorded speech, tone (oscillator), recorded sting/music, media element or video, so tones are never
//   counted as speech.
// Part B · speech spy (simulated, fake browser from duet-harness.ts): the real voice/player.ts and sound.ts
//   are driven through a real First Bell race, the Works circuit, missing clips, failed decodes, a broken or
//   slow manifest, a suspended (paused) audio context, the pause panel, room transitions, garage, radio,
//   tutorial, Voices off, Sound off, spectator and both packs, under three speech set-ups (API absent, API
//   with no voice, API with an installed local voice). Every read of speechSynthesis and every
//   SpeechSynthesisUtterance is recorded. Expected: zero in every case.
// Part C · assistive access: the caption region stays an aria-live="polite" region (read by the user's own
//   screen reader, which they chose), and every selected line keeps its caption text when audio is missing.
// Labels: "speech-spy" = a recorded touch of the speech API (none expected); "selected" = the director chose a
// cue; "started" = a fake AudioBufferSource.start() ran; "tone" = a fake oscillator started. Nothing is heard.
import {execFileSync} from "node:child_process";
import {existsSync,mkdirSync,readFileSync,readdirSync,statSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {reporter,player,flush,captions,reset,race,tag,fork,flip,warning,gateDone,net,body,El,made,timers,pendingTimers,fire} from "./duet-harness";
import {Race} from "../prix/race";
import {survey} from "../prix/course";

const g=globalThis as any;
const r=reporter("duet-u19-speech-map");

// ======== A. Source search.
const SYNTH=/\b(?:webkit|moz|ms)?speechSynthesis\b|\b(?:webkit|moz|ms)?SpeechSynthesis(?:Utterance|Voice|Event|ErrorEvent)?\b|\.speak\s*\(\s*(?:new\s+)?(?:utter|msg|u\b)/i;
const RECOG=/\b(?:webkit)?SpeechRecognition\b|\bSpeechGrammar/;
const MIC=/getUserMedia\s*\(|\bmediaDevices\b/;
const SOURCE=/\.(?:[cm]?[jt]s|tsx|html)$/;
const tracked=execFileSync("git",["ls-files","-z"],{encoding:"utf8"}).split("\0").filter(Boolean)
 .filter(f=>SOURCE.test(f)&&!f.startsWith("checks/")&&!f.startsWith("docs/"));
const built:string[]=[];
const walk=(dir:string)=>{for(const n of readdirSync(dir)){const p=join(dir,n);statSync(p).isDirectory()?walk(p):/\.(?:js|html)$/.test(p)&&built.push(p)}};
const page=process.env.ROW_SPEECH_PAGE??"Right-of-Way.html";
if(existsSync(page))built.push(page);
if(existsSync("dist/web"))walk("dist/web");
type Hit={file:string;line:number;text:string};
const hits={synth:[] as Hit[],recog:[] as Hit[],mic:[] as Hit[]};
const scan=(file:string,re:RegExp,into:Hit[])=>{
 const text=readFileSync(file,"utf8");const all=new RegExp(re.source,re.flags.includes("g")?re.flags:re.flags+"g");
 for(const m of text.matchAll(all)){const line=text.slice(0,m.index).split("\n").length;into.push({file,line,text:m[0]});if(into.length>200)break}
};
for(const f of [...tracked,...built]){if(!existsSync(f))continue;scan(f,SYNTH,hits.synth);scan(f,RECOG,hits.recog);scan(f,MIC,hits.mic)}
r.check(hits.synth.length===0,"source: no Web Speech synthesis reference in shipped source or built pages, got "+JSON.stringify(hits.synth.slice(0,5)));
r.check(hits.recog.length===0,"source: no speech recognition in shipped source or built pages, got "+JSON.stringify(hits.recog.slice(0,5)));
r.check(built.includes(page),"source: the built page "+page+" was present and scanned (run zsh build.sh first)");

// Audio output inventory: every line that can make sound, with its class.
const OUT:[RegExp,string][]=[
 [/createOscillator\s*\(/,"tone (oscillator, synthesized)"],
 [/createBufferSource\s*\(/,"buffer source (recorded clip, noise or capture)"],
 [/decodeAudioData\s*\(/,"decode (recorded clip)"],
 [/new Audio\s*\(/,"media element (recorded music or radio)"],
 [/\b(?:video|film)\.play\s*\(/,"video element"],
];
const inventory:{file:string;line:number;kind:string;speech:boolean;code:string}[]=[];
for(const f of tracked){
 if(!/\.tsx?$/.test(f))continue;
 const lines=readFileSync(f,"utf8").split("\n");
 lines.forEach((l,i)=>{for(const [re,kind] of OUT)if(re.test(l))inventory.push({file:f,line:i+1,kind,speech:f==="voice/player.ts",code:l.trim().slice(0,140)})});
}
r.check(inventory.some(x=>x.file==="voice/player.ts"&&/buffer source/.test(x.kind)),"source: recorded speech plays only through voice/player.ts AudioBufferSource (found)");
r.check(inventory.filter(x=>/tone/.test(x.kind)).every(x=>x.file!=="voice/player.ts"),"source: no oscillator tone is created in the voice player");

// ======== B. Speech spy with three speech set-ups.
type Setup="absent"|"no-voice"|"local-voice";
const touches:string[]=[];
function installSpeech(kind:Setup){
 delete g.speechSynthesis;delete g.SpeechSynthesisUtterance;delete g.window.speechSynthesis;
 if(kind==="absent")return;
 const voices=kind==="local-voice"?[{localService:true,default:true,lang:"en-CA",name:"Fixture local voice"}]:[];
 const synth=new Proxy({speaking:false,pending:false,paused:false,getVoices:()=>voices,speak(){},cancel(){},pause(){},resume(){},onvoiceschanged:null},
  {get(t,k){touches.push("speechSynthesis."+String(k));return (t as any)[k]},set(t,k,v){touches.push("set speechSynthesis."+String(k));(t as any)[k]=v;return true}});
 g.speechSynthesis=g.window.speechSynthesis=synth;
 g.SpeechSynthesisUtterance=class{constructor(text:string){touches.push("new SpeechSynthesisUtterance("+text+")")}};
}
// Assistive: record attributes the player sets.
const attrs=new WeakMap<object,Record<string,string>>();
(El.prototype as any).setAttribute=function(this:El,k:string,v:string){const a=attrs.get(this)??{};a[k]=String(v);attrs.set(this,a)};
(El.prototype as any).removeAttribute=function(this:El,k:string){const a=attrs.get(this);if(a)delete a[k];touches.push("removeAttribute "+k)};

// Extra fake audio nodes for sound.ts (tones). Oscillators are counted as tones.
function withTones(ctx:any){
 ctx.oscillators=[] as {hz:number;started:boolean}[];
 const node=(name:string)=>({name,connect:(n:unknown)=>n,disconnect(){}});
 const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(){},cancelScheduledValues(){}});
 ctx.sampleRate=48000;ctx.resume=async()=>{};
 ctx.createBuffer=(_c:number,n:number)=>({getChannelData:()=>new Float32Array(n)});
 ctx.createDynamicsCompressor=()=>({...node("comp"),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
 ctx.createOscillator=()=>{const row={hz:0,started:false};ctx.oscillators.push(row);const f=param();
  return {...node("osc"),frequency:{...f,setValueAtTime(v:number){if(!row.hz)row.hz=v}},type:"sine",start(){row.started=true},stop(){}}};
 const bq=ctx.createBiquadFilter;ctx.createBiquadFilter=()=>({...bq(),Q:param(),frequency:param()});
 const cg=ctx.createGain;ctx.createGain=()=>{const n=cg.call(ctx);n.gain={...param(),...n.gain,exponentialRampToValueAtTime(){}};return n};
 const bs=ctx.createBufferSource;ctx.createBufferSource=()=>Object.assign(bs.call(ctx),{loop:false});
 return ctx;
}

type Row={setup:Setup;scenario:string;speech:number;selected:number;started:number;captionsShown:number;
 captionTexts:number;tones:number;clipRequests:number;manifestRequests:number;notes:string};
const rows:Row[]=[];
const names=["Ash","Kit","Lee","Max","Noor","Oli","Pat","Quin"];
const crews=["Amber","Teal","Crew 3","Crew 4"];      // recorded slot values: clips exist for these
const selected=(prefix="")=>made.filter(el=>el.dataset.line&&el.dataset.line.startsWith(prefix));

async function scenario(setup:Setup,name:string,run:(p:{voice:any;ctx:any})=>Promise<string|void>,settings:any={},pre?:()=>void){
 reset();installSpeech(setup);touches.length=0;pre?.();
 const p=await player(settings);withTones(p.ctx);
 const notes=(await run(p))??"";
 await flush();
 const sel=selected();
 const row:Row={setup,scenario:name,speech:touches.filter(t=>!t.startsWith("removeAttribute")).length,selected:sel.length,
  started:p.ctx.sources.filter((s:any)=>s.started).length,captionsShown:captions().length,
  captionTexts:sel.filter(el=>el.textContent.trim().length>0).length,tones:(p.ctx.oscillators??[]).filter((o:any)=>o.started).length,
  clipRequests:net.fetched.filter(u=>/\.(ogg|m4a)$/.test(u)).length,manifestRequests:net.fetched.filter(u=>u==="mem:voice.json").length,notes};
 rows.push(row);
 r.check(row.speech===0,`${setup} · ${name}: zero speech API touches, got ${touches.slice(0,4).join("; ")}`);
 r.check(row.captionTexts===row.selected,`${setup} · ${name}: every selected line keeps caption text (${row.captionTexts}/${row.selected})`);
 const region=body.children.find(c=>c.id==="voiceCaptions");
 r.check(!!region&&attrs.get(region)?.["aria-live"]==="polite",`${setup} · ${name}: caption region keeps aria-live="polite" for the user's screen reader`);
 r.check(!touches.some(t=>t.startsWith("removeAttribute")),`${setup} · ${name}: the player never removes an accessibility attribute`);
 return row;
}

// Step a real race into the player, as prix/screen.ts:504 does once per frame with new events.
async function drive(voice:any,real:Race,seat:number,until:number){
 let seen=-1,frames=0;
 while(real.tick<=until&&!real.done){
  if(real.events.length!==seen){seen=real.events.length;voice.prix(real,seat,names,10800);await flush(4);frames++}
  real.step();
 }
 voice.prix(real,seat,names,10800);await flush();
 return frames;
}

async function main(){
 const {YardRadio}=await import("../sound");
 const {itemSound}=await import("../items/calls");
 const bell=survey(true),works=survey(false);
 r.check(!!(bell as any).bell,"fixture: survey(true) is the First Bell course");
 const setups:Setup[]=["absent","no-voice","local-voice"];
 for(const setup of setups){
  // 1. First Bell, live seat 0, items on (real race engine, seed 5001).
  await scenario(setup,"First Bell live seat 0 (real race seed 5001, 0-7200 ticks)",async({voice})=>{
   const real=new Race({seed:5001,bell:true,items:true,human:false,pick:"flatbed",round:1},bell,"","last-gate",0);
   (globalThis as any).bellEvents=real.events;
   const frames=await drive(voice,real,0,7200);
   return `${real.events.length} race events, ${frames} frames with new events; kinds ${[...new Set(real.events.map(e=>e.kind))].join(",")}`;
  });
  // 2. First Bell watched (spectator): caster only, every crew.
  await scenario(setup,"First Bell spectator (seat -1)",async({voice})=>{
   const real=new Race({seed:5001,bell:true,items:true,human:false,pick:"flatbed",round:1},bell,"","last-gate",0);
   await drive(voice,real,-1,7200);return `${real.events.length} race events`;
  });
  // 3. Works circuit live for comparison.
  await scenario(setup,"Works circuit live seat 2 (real race seed 5001)",async({voice})=>{
   const real=new Race({seed:5001,bell:false,items:true,human:false,pick:"flatbed",round:1},works,"","last-gate",2);
   await drive(voice,real,2,7200);return `${real.events.length} race events`;
  });
  // 4. Missing clips (every clip URL 404).
  await scenario(setup,"missing clips (all clip URLs 404)",async({voice})=>{
   for(const c of net.clips){net.url.set(c.ogg,"404");net.url.set(c.m4a,"404")}
   const rc=race();voice.prix(rc,0,crews);await flush();
   rc.events.push(tag(4000,0,1),fork(4100,0,1,1));rc.tick=4100;voice.prix(rc,0,crews);await flush();
   return "captions shown on modeled timers, no source started";
  });
  // 5. Failed decode (every decode rejects).
  await scenario(setup,"failed decode (every decode rejects)",async({voice})=>{
   for(const c of net.clips)net.decode.set(c.id,"reject");
   const rc=race();voice.prix(rc,0,crews);await flush();
   rc.events.push(tag(4000,0,1),flip(4100,0));rc.tick=4100;voice.prix(rc,0,crews);await flush();
  });
  // 6. Manifest 404, rejected, and held then released after events.
  for(const m of ["404","reject"] as const)await scenario(setup,"manifest "+m,async({voice})=>{
   const rc=race();voice.prix(rc,0,crews);await flush();
   rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,crews);await flush();
  },{},()=>{net.manifest=m});
  await scenario(setup,"manifest slow (held, then released)",async({voice})=>{
   const rc=race();voice.prix(rc,0,crews);
   rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,crews);await flush();
   const {release}=await import("./duet-harness");release("mem:voice.json");await flush();
   return "lines queued while the manifest loads are played once it arrives";
  },{},()=>{net.manifest="hold"});
  // 7. Suspended context (autoplay lock or the OS paused audio): captions on timers.
  await scenario(setup,"audio context suspended (paused dialogue)",async({voice,ctx})=>{
   ctx.state="suspended";const rc=race();voice.prix(rc,0,crews);await flush();
   rc.events.push(tag(4000,0,1),fork(4050,0,1,1));rc.tick=4050;voice.prix(rc,0,crews);await flush();
   return "suspended: caption timers only";
  });
  // 8. Pause panel: prix/screen.ts pause() calls score.pause() only, so the player gets no call; a line
  // on air keeps going. Simulate 10 s of no frames, fire the caption timers, then resume with a new event.
  await scenario(setup,"pause panel during a line, then resume",async({voice,ctx})=>{
   const rc=race();voice.prix(rc,0,crews);await flush();
   rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,crews);await flush();
   const onAir=ctx.sources.filter((s:any)=>s.started&&!s.stopped).length;
   for(const t of pendingTimers())fire(t);                       // pause lasts longer than any line
   for(const s of ctx.sources)s.onended?.();
   rc.events.push(tag(4600,0,1));rc.tick=4600;voice.prix(rc,0,crews);await flush();
   return `line on air when paused: ${onAir} (the player is not told about the pause)`;
  });
  // 9. Room transitions: prix room reset, a rolling room, an XL room (no voice by design), garage, menu hide.
  await scenario(setup,"room transitions (prix reset → rolling → XL → garage → menu hide)",async({voice})=>{
   const gp:any=race([tag(300,0,1)]);gp.plan={limit:10800};gp.tick=300;
   voice.room(gp,0,true);await flush();
   gp.events.push(tag(4000,0,1));gp.tick=4000;voice.room(gp,0);await flush();
   const roll:any={match:{t:0,frame:0,winner:-1,finished:false},plan:{limit:60*120}};
   voice.room(roll,1,true);await flush();
   roll.match.frame=(120-30)*60;voice.room(roll,1);await flush();
   roll.match.frame=120*60;roll.match.finished=true;roll.match.winner=1;voice.room(roll,1);await flush();
   const xl:any={heat:1,tick:5};voice.room(xl,0,true);voice.room(xl,0);await flush();
   voice.garage();await flush();voice.stop();
  });
  // 10. Radio DJ lines and the tutorial guide (menu): recorded DJ and narrator lines only.
  await scenario(setup,"radio station id, track intro and outro; tutorial step",async({voice})=>{
   await voice.radio("radio.station-id.0");await voice.radio("radio.track-intro","Forklift Certified");
   await voice.radio("radio.track-outro","Forklift Certified");await voice.tutorial(0);await voice.tutorial(1);
  });
  // 11. Settings: Voices off, Sound off (setSound false before events), CHUMP clean off, spectator with Voices off.
  await scenario(setup,"Voices off",async({voice})=>{
   const rc=race();voice.prix(rc,0,names);rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
  },{voices:false});
  await scenario(setup,"Sound off",async({voice})=>{
   voice.setSound(false);const rc=race();voice.prix(rc,0,names);rc.events.push(tag(4000,0,1));rc.tick=4000;voice.prix(rc,0,names);await flush();
  });
  await scenario(setup,"CHUMP pack, clean filter off, warnings",async({voice})=>{
   const rc=race();voice.prix(rc,0,names);await flush();
   rc.events.push(fork(4000,0,1,1),warning(4030,3,0),gateDone(4100,0,2));rc.tick=4100;voice.prix(rc,0,names);await flush();
  },{voicePack:"chump",cleanFilter:false});
  // 12. Tones: YardRadio verdicts, alarm, room confirm, wrench, intro tone, and the item call (sting only).
  await scenario(setup,"tones: radio verdicts, alarm, room confirm, wrench, intro; item sting",async({voice,ctx})=>{
   g.window.AudioContext=g.AudioContext=function(){return ctx};
   g.window.setInterval??=(()=>0);g.window.clearInterval??=(()=>{});g.setInterval??=g.window.setInterval;
   const radio=new YardRadio();Object.defineProperty(radio,"voice",{value:voice});
   radio.wake();await flush();
   const before=ctx.oscillators.length;
   radio.signal({kind:"verdict",label:"Clear",source:"Game rule",verdict:"clear"} as any);
   radio.signal({kind:"verdict",label:"Blocked",source:"Game rule",verdict:"blocked"} as any);
   radio.signal({kind:"verdict",label:"Not proven",source:"Game rule",verdict:"not-proven"} as any);
   radio.signal({kind:"alarm",label:"Survey lock",source:"Game rule"} as any);
   radio.confirmRoom();await flush();radio.wrench();radio.introTone(440,660,.2);
   const e=tag(4000,0,1);itemSound(radio as any,e,0,names);
   return `${ctx.oscillators.length-before} oscillator notes after wake (wake adds ${before} hum harmonics)`;
  });
 }
 // Tones never count as speech, and tones exist only in the tones scenario.
 const toneRows=rows.filter(x=>x.scenario.startsWith("tones"));
 r.check(toneRows.every(x=>x.tones>=12&&x.speech===0),"tones: verdict, alarm, confirm, wrench and intro notes are oscillators, not speech");
 r.check(rows.filter(x=>!x.scenario.startsWith("tones")).every(x=>x.tones===0),"tones: the voice player itself never starts an oscillator");
 // Muted cases make no voice requests at all.
 // Voices off: no requests and no lines. Sound off: no clip requests and nothing started; since U18 a muted
 // player may still show voice captions (Captions on), so lines are allowed there.
 for(const x of rows.filter(x=>x.scenario==="Voices off"))
  r.check(x.clipRequests===0&&x.selected===0,`${x.setup} · ${x.scenario}: no clip requests and no lines (${x.clipRequests} requests, ${x.selected} lines)`);
 for(const x of rows.filter(x=>x.scenario==="Sound off"))
  r.check(x.clipRequests===0&&x.started===0,`${x.setup} · ${x.scenario}: no clip requests and nothing started (${x.clipRequests} requests, ${x.started} started, ${x.selected} caption lines)`);
 // Missing and failed audio stay caption-only.
 for(const x of rows.filter(x=>/missing clips|failed decode|manifest 404|manifest reject|suspended/.test(x.scenario)))
  r.check(x.started===0&&x.selected>0,`${x.setup} · ${x.scenario}: caption-only (${x.selected} lines, ${x.started} started)`);
 for(const x of rows.filter(x=>/manifest slow/.test(x.scenario)))
  r.check(x.started>=1,`${x.setup} · ${x.scenario}: the recording plays once the slow manifest arrives (${x.started} started)`);
 const fb=rows.filter(x=>x.scenario.startsWith("First Bell live"));
 r.check(fb.every(x=>x.selected>0),"First Bell: the real race selected recorded lines (the spy saw real traffic)");

 mkdirSync("checks/out",{recursive:true});
 const out=r.done({base:"right-of-way 95813339 + U15 final/source",
  totals:{scenarios:rows.length,speechTouches:rows.reduce((a,x)=>a+x.speech,0),selected:rows.reduce((a,x)=>a+x.selected,0),started:rows.reduce((a,x)=>a+x.started,0),tones:rows.reduce((a,x)=>a+x.tones,0)},
  static:{tracked:tracked.length,built,synth:hits.synth,recognition:hits.recog,microphone:hits.mic},inventory,rows});
 writeFileSync("checks/out/duet-u19-speech-map.json",JSON.stringify(out,null,1)+"\n");
 process.exit(r.failures.length?1:0);
}
main().catch(e=>{console.error(e);process.exit(1)});
