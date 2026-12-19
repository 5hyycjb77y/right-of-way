import {assetUrl} from "../web/assets";
import {fadeSeconds,barTicks} from "./score-timeline";
type Master={id:string;ogg:string;m4a:string;durationS:number};
type Lane={key:string; a:HTMLAudioElement; source:MediaElementAudioSourceNode; gain:GainNode; ready:boolean; dead:boolean; phase:boolean};
const barS=barTicks/60;
/** Only the current and incoming tracks. No fetch/AudioBuffer decode of a score master. */
export class StreamScore{
 private current?:Lane;
 private next?:Lane;
 private retire?:Lane;
 private timer=0;
 private observedBar=-1;
 private request?:{master:Master;seconds:number;phase:boolean;bar:number};
 private enabled=true;
 private bus:GainNode;
 constructor(private ctx:AudioContext,private played:(name:string)=>void,private failed:(name:string)=>void,output:AudioNode=ctx.destination){
  this.bus=ctx.createGain();this.bus.connect(output);
 }
 fadeOut(){
  this.free(this.next);this.next=undefined;this.request=undefined;
  const c=this.current;this.current=undefined;
  if(!c)return;
  clearTimeout(this.timer);this.free(this.retire);this.retire=c;
  const now=this.ctx.currentTime;c.gain.gain.cancelScheduledValues(now);
  c.gain.gain.setValueAtTime(c.gain.gain.value,now);c.gain.gain.linearRampToValueAtTime(0,now+.18);
  this.timer=window.setTimeout(()=>{if(this.retire===c){this.free(c);this.retire=undefined}},200);
 }
 get active(){return !!(this.current||this.next||this.request)}
 private free(l?:Lane){if(!l)return;l.dead=true;l.a.pause();l.a.removeAttribute("src");l.a.load();l.source.disconnect();l.gain.disconnect()}
 stop(){clearTimeout(this.timer);this.free(this.current);this.free(this.next);this.free(this.retire);this.current=this.next=this.retire=undefined;this.request=undefined;this.observedBar=-1}
 set(on:boolean){this.enabled=on;for(const l of [this.current,this.next,this.retire])if(l)l.a.muted=!on}
 pause(){for(const l of [this.current,this.next,this.retire])l?.a.pause()}
 resume(){for(const l of [this.current,this.next,this.retire])if(l)void l.a.play().catch(()=>{});if(this.request&&!this.next)this.open()}
 duckTo(gain:number){this.bus.gain.value=gain}
 play(master:Master,seconds=0,phase=false,bar=0){
  if(this.request?.master.id===master.id||!this.request&&this.current?.key===master.id)return;
  this.free(this.next);this.next=undefined;
  this.request={master,seconds,phase,bar};
  if(this.ctx.state==="running"&&this.enabled)this.open();
 }
 private open(){
  const r=this.request;
  if(!r||this.next||!this.enabled||this.ctx.state!=="running")return;
  // No third live element, even if readiness or a timer was throttled.
  clearTimeout(this.timer);this.free(this.retire);this.retire=undefined;
  const a=new Audio();a.preload="auto";a.loop=!r.phase;a.muted=!this.enabled;
  const gain=this.ctx.createGain();gain.gain.value=0;
  const source=this.ctx.createMediaElementSource(a);source.connect(gain).connect(this.bus);
  const l:Lane=this.next={key:r.master.id,a,source,gain,ready:false,dead:false,phase:r.phase};
  let aac:boolean=!a.canPlayType('audio/ogg; codecs="opus"');
  const phase=(s:number)=>{
   const cycle=Math.max(barS,Math.floor((r.master.durationS-.1)/barS)*barS);
   return s%cycle;
  };
  const start=()=>{
   if(l.dead)return;
   const file=aac?r.master.m4a:r.master.ogg;
   a.onloadedmetadata=()=>{if(r.phase)a.currentTime=phase(r.seconds)};
   a.onplaying=()=>{if(l.dead)return;this.played(file);l.ready=true;if(!l.phase||!this.current)this.promote(l)};
   a.onerror=()=>{if(l.dead)return;if(!aac){aac=true;start()}else{this.failed(file);this.free(l);if(this.next===l){this.next=undefined;this.request=undefined}}};
   a.src=assetUrl("audio/"+file)??"audio/"+file;
   void a.play().catch((e:DOMException)=>{if(!l.dead&&e.name!=="AbortError"&&e.name!=="NotAllowedError")a.onerror?.(new Event("error"))});
  };
  start();
 }
 frame(tick:number){
  const r=this.request,l=this.next,bar=Math.floor(tick*7/720);
  const boundary=bar!==this.observedBar;this.observedBar=bar;
  if(boundary&&l?.ready&&r&&bar>r.bar){
   const cycle=Math.max(barS,Math.floor((r.master.durationS-.1)/barS)*barS);
   const at=tick/60%cycle;
   if(Math.abs(l.a.currentTime-at)>.09)l.a.currentTime=at;
   this.promote(l);
  }
  const c=this.current;
  if(c?.phase){
   const end=Math.floor((c.a.duration-.1)/barS)*barS;
   if(end>0&&c.a.currentTime>=end)c.a.currentTime%=end;
  }
 }
 private promote(l:Lane){
  if(this.next!==l)return;
  const old=this.current;this.current=l;this.next=undefined;this.request=undefined;
  const now=this.ctx.currentTime,span=l.phase&&old?.phase?fadeSeconds:.18;
  l.gain.gain.setValueAtTime(0,now);l.gain.gain.linearRampToValueAtTime(.52,now+span);
  if(!old)return;
  clearTimeout(this.timer);this.free(this.retire);this.retire=old;
  old.gain.gain.cancelScheduledValues(now);old.gain.gain.setValueAtTime(old.gain.gain.value,now);old.gain.gain.linearRampToValueAtTime(0,now+span);
  this.timer=window.setTimeout(()=>{if(this.retire===old){this.free(old);this.retire=undefined}},1000*span+50);
 }
}
