import {StreamScore} from "./score-stream";
import {IntensityTimeline,type Pressure} from "./score-timeline";
import library from "../audio/audio.json";
import lines from "../voice-lines.json";
import {assetUrl} from "../web/assets";
import type {Event} from "./race";
export const takes={blocked:1,tag:1,lock:1,overtime:1,win:1,lose:1,knockout:1};
export type Sting=keyof typeof takes;
type Basis="certified"|"game-rule"|"not-proven"|"pending";
export const triggers:Record<string,Sting>={"travel.blocked":"blocked","tag.laser":"tag","tag.confinement":"lock","match.overtime":"overtime","match.end.win":"win","match.end.lose":"lose","call.boxed-in":"knockout"};
const game=new Set(["win","lose","overtime","tag"]);
export function sting(event:string,basis:Basis){
 const key=triggers[event];return key&&basis===(game.has(key)?"game-rule":"certified")?"sting."+key+".take"+takes[key]:undefined;
}
export function caption(e:Event){
 const p=e.proof;
 if(!p?.id&&e.kind!=="hold")return;
 const call=e.kind==="hold"||p?.state==="not proven"?["travel.not-proven","spotter.travel.not-proven.engineer.01","not-proven"]:
  p?.state==="blocked"&&p.witness&&p.contact?["travel.blocked","spotter.travel.blocked.engineer.03","certified"]:
  p?.state==="clear"&&e.kind==="gate"?["path-verified","spotter.path-verified.both.01","certified"]:
  p?.state==="clear"?["travel.clear","spotter.travel.clear.engineer.02","certified"]:undefined;
 if(!call)return;
 const [event,id,basis]=call,line=lines.lines.find(l=>l.id===id&&l.event===event);
 if(!line||line.requires==="certified"&&basis!=="certified")throw Error("Unbound call "+id);
 return {event,id,basis:basis as Basis,text:line.caption};
}
export const files=library.files;
export const dip=Math.pow(10,-16/20);
export class Score{
 capture?:{ctx:AudioContext,bus:GainNode,data:Record<string,string>};
 private ctx?:AudioContext;
 private stream?:StreamScore;
 private scene?:string;
 private timeline=new IntensityTimeline();
 private driveUntil=-1;
 private lastScoreTick=-1;
 private wanted?:{id:string;tick?:number};
 streamScene(scene:"garage"|"night"|"works"|"results",clock?:Pressure){
  const tick=clock?.tick??0;
  if(this.scene!==scene||tick<this.lastScoreTick){
   this.timeline=new IntensityTimeline();this.scene=scene;this.lastScoreTick=-1;
   if(scene==="works"&&this.cue?.id==="cue.drive-out")this.driveUntil=tick+Math.round(60*(files.find(f=>f.id==="cue.drive-out")?.durationS??0));
   else{this.driveUntil=-1;this.silence(true);this.cue=undefined}
  }
  this.lastScoreTick=tick;
  if(scene==="works"&&clock){
   this.timeline.step(clock);
   if(tick>=this.driveUntil)this.streamCue("cue.works-l"+this.timeline.level,tick);
   this.stream?.frame(tick);
  }else this.streamCue("cue."+scene);
 }
 private streamCue(id:string,tick?:number){
  const f=files.find(row=>row.id===id);if(!f)return;
  this.wanted={id,tick};
  if(!this.stream||!this.enabled||this.yielded)return;
  if(this.cue){this.silence(true);this.cue=undefined}
  this.stream.play(f,tick===undefined?0:tick/60,tick!==undefined,tick===undefined?0:Math.floor(tick*7/720));
 }
 wake(){
  this.stream?.resume();
  if(this.wanted)this.streamCue(this.wanted.id,this.wanted.tick);
 }
 private yielded=false;
 /** The yard radio is playing: the streamed score steps aside (stings, countdown and safety calls still play).
  * On release the wanted cue restarts at its bar position, so Works layers come back on the grid. */
 yieldMusic(on:boolean){
  if(on===this.yielded)return;
  this.yielded=on;
  if(on)this.stream?.fadeOut();
  else if(this.wanted)this.streamCue(this.wanted.id,this.wanted.tick);
 }
 fadeGarage(){
  if(this.scene==="garage"){this.scene=undefined;this.wanted=undefined;this.stream?.fadeOut()}
 }
 leaveScore(){
  this.scene=undefined;this.wanted=undefined;this.stream?.stop();
 }

 private live=new Set<{source:AudioBufferSourceNode;level:GainNode;music:boolean}>();
 private cache=new Map<string,Promise<{file:string;buffer:AudioBuffer}>>();
 private cue?:{id:string;offset:number;started?:number};
 private serial=0;
 private epoch=0;
 private bed?:HTMLAudioElement;
 private voices=new Set<HTMLAudioElement>();
 private ramp=0;private restore=0;private gain=1;
 enabled=true;played:string[]=[];failed:string[]=[];
 private musicOutput?:AudioNode;
 connect(ctx:AudioContext,output:AudioNode=ctx.destination){
  this.ctx=ctx;
  this.musicOutput=output;
  this.stream=new StreamScore(ctx,file=>this.played.push(file),file=>this.failed.push(file),output);
  if(this.cue&&this.enabled&&!this.bed)this.resume();
 }
 private localMasters(){
  if(location.protocol==="file:")return (window as Window & {reelMasters?:Record<string,string>}).reelMasters;
 }
 private load(f:typeof files[number]){
  const existing=this.cache.get(f.id);if(existing)return existing;
  const ctx=this.ctx!,data=this.capture?.data??this.localMasters();
  const decode=async(file:string)=>{
   let bytes:ArrayBuffer;
   if(data?.[file])bytes=Uint8Array.from(atob(data[file]),c=>c.charCodeAt(0)).buffer;
   else{
    const response=await fetch(assetUrl("audio/"+file)??"audio/"+file);
    if(!response.ok)throw Error(file);
    bytes=await response.arrayBuffer();
   }
   return {file,buffer:await ctx.decodeAudioData(bytes)};
  };
  const task=document.createElement("audio").canPlayType('audio/ogg; codecs="opus"')
    ?decode(f.ogg).catch(()=>decode(f.m4a)):decode(f.m4a);
  // Keep short stings warm but only one decoded music master on a phone.
  if(f.kind==="cue")for(const id of this.cache.keys())if(id.startsWith("cue."))this.cache.delete(id);
  this.cache.set(f.id,task);
  task.catch(()=>{if(this.cache.get(f.id)===task)this.cache.delete(f.id)});
  return task;
 }
 async prepareReel(){
  await Promise.all(["cue.reel-a","sting.win.take1","sting.lose.take1","sting.blocked.take1","sting.tag.take1"].map(id=>this.load(files.find(f=>f.id===id)!)));
 }
 private silence(musicOnly=false){
  this.serial++;
  if(!musicOnly)this.epoch++;
  for(const v of this.live)if(!musicOnly||v.music){
   v.source.stop();v.source.disconnect();v.level.disconnect();this.live.delete(v);
  }
  for(const a of this.voices)if(!musicOnly||a===this.bed){a.pause();this.voices.delete(a)}
  this.bed=undefined;
 }
 set(on:boolean){
  this.enabled=on;this.stream?.set(on);
  if(on)this.wake();else this.stream?.pause();
  for(const a of this.voices)a.muted=!on;
  for(const v of this.live)v.level.gain.value=on?(v.music?.52*this.gain:.75):0;
  if(on&&this.cue&&this.cue.started===undefined&&this.ctx)this.resume();
 }
 pause(){
  this.stream?.pause();
  if(this.cue?.started!==undefined&&this.ctx){
   this.cue.offset+=this.ctx.currentTime-this.cue.started;
   this.cue.started=undefined;
  }
  if(this.cue&&this.bed)this.cue.offset=this.bed.currentTime;
  this.silence();
 }
 resume(){this.wake();if(this.cue)this.play(this.cue.id,this.cue.offset)}
 fadeIntro(){
  if(this.cue?.id!=="cue.boot")return;
  const serial=++this.serial;
  for(const v of this.live)if(v.music&&this.ctx){
   const now=this.ctx.currentTime;
   v.level.gain.setValueAtTime(v.level.gain.value,now);
   v.level.gain.linearRampToValueAtTime(0,now+.15);
  }
  setTimeout(()=>{if(serial===this.serial){this.silence(true);this.cue=undefined}},155);
 }
 stop(){
  this.leaveScore();this.silence();this.cue=undefined;
  clearInterval(this.ramp);clearTimeout(this.restore);this.gain=1;
 }
 play(id:string,startSeconds=0){
  if(typeof Audio==="undefined")return;
  const f=files.find(row=>row.id===id);if(!f)throw Error("Missing master "+id);
  const music=f.kind==="cue";
  if(music){
   if(id==="cue.boot"){if(this.scene==="garage")this.fadeGarage();else if(this.scene)this.leaveScore()}
   else this.leaveScore();
   this.silence(true);this.cue={id,offset:startSeconds}
  }
  if(!this.enabled)return;
  const ctx=this.ctx,capture=this.capture;
  // Local files cannot fetch adjacent audio under file://. The offline
  // monitor uses media elements, exports always use embedded reel masters.
  if(!capture&&location.protocol==="file:"&&(!ctx||!this.localMasters()?.[f.m4a])){this.offline(f,startSeconds);return}
  if(!ctx)return; // connect() starts the pending bed on the first gesture.
  const serial=this.serial,epoch=this.epoch;
  const current=()=>epoch===this.epoch&&(!music||serial===this.serial)&&capture===this.capture;
  void this.load(f).then(({file,buffer})=>{
   if(!current()||!this.enabled)return;
   const source=ctx.createBufferSource(),level=ctx.createGain(),voice={source,level,music};
   source.buffer=buffer;source.loop=id==="cue.drive-out"||id==="cue.final-leg";
   level.gain.value=music?.52*this.gain:.75;
   source.connect(level).connect(capture?.bus??(music?this.musicOutput!:ctx.destination));
   source.onended=()=>{
    this.live.delete(voice);source.disconnect();level.disconnect();
    if(music&&current())this.cue=undefined;
   };
   source.start(0,source.loop?startSeconds%buffer.duration:startSeconds);
   if(music&&this.cue)this.cue.started=ctx.currentTime;
   this.live.add(voice);this.played.push(file);
  }).catch(()=>{if(current())this.failed.push(f.m4a)});
 }
 private offline(f:typeof files[number],startSeconds:number){
  const music=f.kind==="cue",a=new Audio();
  if(music){if(this.bed){this.bed.pause();this.voices.delete(this.bed)}this.bed=a}
  this.voices.add(a);a.volume=music?.52*this.gain:.75;
  const finish=()=>{a.pause();this.voices.delete(a)};
  let fallback=!a.canPlayType('audio/ogg; codecs="opus"');
  const open=()=>{
   const file=fallback?f.m4a:f.ogg;
   a.src=new URL("audio/"+file,location.href).href;
   if(startSeconds)a.currentTime=startSeconds;
   a.onplaying=()=>{this.played.push(file);window.setTimeout(finish,Math.ceil(1000*f.durationS))};
   a.onended=finish;
   a.onerror=()=>{if(!fallback){fallback=true;open()}else{this.failed.push(file);finish()}};
   void a.play().catch(err=>{if(err.name==="NotAllowedError"){this.failed.push(file);finish()}});
  };open();
 }
 fire(event:string,basis:Basis){const id=sting(event,basis);if(id)this.play(id)}
 safety(){
  clearInterval(this.ramp);clearTimeout(this.restore);
  const from=this.gain,at=performance.now();
  const volume=(v:number)=>{
   this.gain=v;this.stream?.duckTo(v);if(this.bed)this.bed.volume=.52*v;
   for(const voice of this.live)if(voice.music)voice.level.gain.value=this.enabled?.52*v:0;
  };
  this.ramp=window.setInterval(()=>{
   const k=Math.min(1,(performance.now()-at)/30);volume(from+(dip-from)*k);
   if(k===1)clearInterval(this.ramp);
  },5);
  this.restore=window.setTimeout(()=>{clearInterval(this.ramp);volume(1)},1500);
 }
}
