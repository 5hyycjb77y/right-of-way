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
 private bed?:HTMLAudioElement;
 private voices=new Set<HTMLAudioElement>();
 private ramp=0;private restore=0;private gain=1;
 enabled=true;played:string[]=[];failed:string[]=[];
 set(on:boolean){this.enabled=on;for(const a of this.voices)a.muted=!on}
 stop(){for(const a of this.voices)a.pause();this.voices.clear();this.bed=undefined}
 play(id:string,startSeconds=0){
  if(!this.enabled||typeof Audio==="undefined")return;
  const f=files.find(row=>row.id===id);if(!f)throw Error("Missing master "+id);
  const music=f.kind==="cue",a=new Audio();
  if(music){if(this.bed){this.bed.pause();this.voices.delete(this.bed)}this.bed=a}
  this.voices.add(a);a.volume=music?.52*this.gain:.75;
  const capture=this.capture;
  const source=capture?.ctx.createMediaElementSource(a);
  if(capture)source!.connect(capture.bus);
  const finish=()=>{a.pause();source?.disconnect();this.voices.delete(a)};
  let fallback=!a.canPlayType('audio/ogg; codecs="opus"');
  const open=()=>{
   const file=fallback?f.m4a:f.ogg;
   a.src=capture?.data[file]?"data:audio/"+(fallback?"mp4":"ogg")+";base64,"+capture.data[file]:(assetUrl("audio/"+file)??new URL("audio/"+file,location.href).href);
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
  const volume=(v:number)=>{this.gain=v;if(this.bed)this.bed.volume=.52*v};
  this.ramp=window.setInterval(()=>{
   const k=Math.min(1,(performance.now()-at)/30);volume(from+(dip-from)*k);
   if(k===1)clearInterval(this.ramp);
  },5);
  this.restore=window.setTimeout(()=>{clearInterval(this.ramp);volume(1)},1500);
 }
}
