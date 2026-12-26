import {assetUrl} from "../web/assets";
import {isTouchViewport} from "../web/viewport";
import {footfall,mixSteps,under} from "../station9/steps";
import {bank,lines,type FX,type Line} from "./xl-bank";
import {Stage,attenuation,distance,type Point,type Frame} from "./xl-stage";
import type {Clip} from "./clips";
import type {LogEntry} from "../spine/contract";

type Impact={target:string;crew:string;speed:number;east:number;north:number;up:number};
type Playing={id:FX;p:Point;gain:GainNode;scale:number;node?:AudioScheduledSourceNode};
export function install(root:HTMLElement,music:(volume:number)=>void){
 const phone=isTouchViewport(),opus=!!document.createElement("audio").canPlayType('audio/ogg; codecs="opus"');
 const panel=document.createElement("details"),caption=document.createElement("div");
 panel.id="xlSound";panel.innerHTML="<summary>Sound</summary>";
 panel.style.cssText="position:absolute;right:12px;top:calc(65px + env(safe-area-inset-top));padding:8px;background:#092231ee;color:white;border-radius:8px;font:14px system-ui;pointer-events:auto;z-index:6;cursor:pointer";
 panel.onkeydown=e=>e.stopPropagation();
 caption.id="xlCaption";caption.setAttribute("role","status");caption.hidden=true;
 caption.style.cssText="position:absolute;bottom:24%;left:50%;transform:translateX(-50%);width:max-content;max-width:75%;padding:8px 14px;color:white;background:#071821ef;text-align:center;font:bold 16px system-ui;pointer-events:none;z-index:5";
 root.append(panel,caption);
 let a:AudioContext|undefined,fx:GainNode,voice:GainNode,wall:BiquadFilterNode;
 let duck=1;
 const levels={Effects:1,Voice:1,Music:1};
 function apply(){
  music(levels.Music*duck);
  if(a){fx.gain.value=levels.Effects;voice.gain.value=levels.Voice}
 }
 for(const name of ["Effects","Voice","Music"] as const){
  const row=document.createElement("div");
  row.innerHTML='<label>'+name+' <input type="range" min="0" max="100" value="100"></label><label><input type="checkbox"> Mute</label>';
  row.style.padding="8px 0";
  const [level,mute]=row.querySelectorAll("input");
  mute.setAttribute("aria-label","Mute "+name);
  row.oninput=()=>{levels[name]=mute.checked?0:Number(level.value)/100;apply()};
  panel.append(row);
 }
 let listener:Point={x:0,y:0,z:0},wet=false,paused=false;
 let clips:Promise<Clip[]>|undefined;
 async function manifest(){
  const embedded=document.getElementById("row-voice-bank")?.textContent,url=assetUrl("voice-clips/voice.json");
  if(embedded)return JSON.parse(embedded).clips;
  return url?(await (await fetch(url)).json()).clips:[];
 }
 function wake(){
  if(!window.AudioContext)return;
  if(!a){
   a=new AudioContext();fx=a.createGain();voice=a.createGain();wall=a.createBiquadFilter();
   wall.type="lowpass";fx.connect(wall).connect(a.destination);voice.connect(a.destination);
   apply();clips=manifest().catch(()=>[]);
  }
  if(a.state!=="running"&&!document.hidden)void a.resume().catch(()=>{});
 }
 for(const type of ["pointerdown","keydown","touchstart"])window.addEventListener(type,wake,{capture:true,passive:true});
 const cache=new Map<string,Promise<AudioBuffer|undefined>>();
 async function sample(url?:string){
  if(!a||!url)return;
  const ctx=a;
  if(!cache.has(url)){
   if(cache.size>=32)cache.delete(cache.keys().next().value!);
   cache.set(url,fetch(url).then(async r=>r.ok?ctx.decodeAudioData(await r.arrayBuffer()):undefined).catch(()=>undefined));
  }
  return cache.get(url);
 }
 let list:Promise<Record<string,string>>|undefined;
 async function either(ogg?:string,m4a?:string){
  if(phone||!opus)return sample(m4a);
  return await sample(ogg)??sample(m4a);
 }
 async function take(name:string){
  const url=assetUrl("audio/xl.json");
  if(!url)return;
  const files=await (list??=fetch(url).then(r=>{if(!r.ok)throw Error("No sounds");return r.json()}).catch(()=>{list=undefined;return {}}));
  return either(files[name+".ogg"],files[name+".m4a"]);
 }
 const active=new Set<Playing>(),loops=new Map<FX,Playing>(),takes=new Map<FX,number>();
 function stop(s:Playing){
  if(!active.delete(s))return;
  s.node?.stop();s.gain.disconnect();
 }
 function volume(s:Playing){s.gain.gain.value=s.scale*attenuation(distance(listener,s.p))}
 function play(id:FX,p:Point,loud:number){
  if(!a||paused||document.hidden)return;
  const [n,gain,limit]=bank[id];
  if([...active].filter(s=>s.id===id).length>=limit)return;
  const ctx=a,s:Playing={id,p,gain:ctx.createGain(),scale:loud*gain};
  active.add(s);volume(s);s.gain.connect(fx);
  const index=(takes.get(id)??0)%Math.max(1,n)+1;takes.set(id,index);
  const name=id+(n>1?"-"+index:"");
  const at=ctx.currentTime;
  void take(name).then(buffer=>{
   if(!active.has(s))return;
   const chirp=n>0||!id.startsWith("engine-")&&id!=="reverse-beep";
   if(n&&ctx.currentTime-at>.65){stop(s);return}
   if(buffer){
    const src=ctx.createBufferSource();src.buffer=buffer;src.loop=!n;s.node=src;
   }else if(id.startsWith("boot-")||/^(yard-|shore|woods|rain-|creek-|crane-top|tarp-flap|glide-wind)/.test(id)){
    // Boots already have a procedural layer. Missing ambient loops stay quiet.
    if(n)stop(s);return;
   }else{
    const tone=ctx.createOscillator();s.node=tone;s.scale*=.12;volume(s);
    tone.frequency.value=chirp?520:id==="reverse-beep"?780:id==="engine-idle"?49:80;
    if(chirp)tone.frequency.exponentialRampToValueAtTime(780,ctx.currentTime+.11);
   }
   s.node.connect(s.gain);s.node.onended=()=>{active.delete(s);s.gain.disconnect()};s.node.start();
   if(!buffer&&chirp)s.node.stop(ctx.currentTime+.11);
  });
  return s;
 }
 let seed=0;
 mixSteps((on,heavy,loud)=>{
  if(!a||paused||document.hidden||a.state!=="running")return;
  const data=footfall(on,heavy,a.sampleRate,1+seed++%4),src=a.createBufferSource(),level=a.createGain();
  src.buffer=a.createBuffer(1,data.length,a.sampleRate);src.buffer.getChannelData(0).set(data);
  level.gain.value=.2*loud;src.connect(level).connect(fx);src.start();
  play(wet?"boot-wet":on==="steel"?"boot-steel":on==="gravel"?"boot-gravel":"boot-concrete",listener,loud);
 });
 let talking:AudioBufferSourceNode|undefined,generation=0,end=0;
 function hush(){++generation;talking?.stop();talking=undefined;caption.hidden=true;duck=1;apply()}
 async function speak(id:Line){
  if(!a)return;
  hush();const token=generation,ctx=a;
  caption.textContent=lines[id][0];caption.hidden=false;end=ctx.currentTime+lines[id][1]+.25;
  const clip=(await clips)?.find(c=>c.id===id);if(!clip||token!==generation)return;
  const buffer=await either(clip.ogg,clip.m4a);
  if(!buffer||token!==generation||ctx.currentTime>=end)return;
  duck=.35;apply();
  talking=ctx.createBufferSource();talking.buffer=buffer;talking.connect(voice);talking.start();talking.stop(end);
 }
 const stage=new Stage({fx:play,speak,loops(wanted){
  for(const [id,s] of loops)if(!wanted.has(id)){stop(s);loops.delete(id)}
  for(const [id,p] of wanted){
   const s=loops.get(id);if(s){s.p=p;continue}
   const next=play(id,p,1);if(next)loops.set(id,next);
  }
 }});
 let previous:LogEntry[]|undefined,count=0,impact:Impact|undefined;
 function quiet(){
  stage.reset();hush();previous=undefined;
  for(const s of active)stop(s);
 }
 document.addEventListener("visibilitychange",()=>{if(document.hidden)quiet()});
 return {
  wake,
  pause(on:boolean){if(paused===on)return;paused=on;if(on)quiet()},
  draw(f:Frame,log:LogEntry[],crew:string,last?:Impact){
   if(!a||a.state!=="running"||document.hidden||paused)return;
   const t=a.currentTime;listener=f;wet=!!f.rain;
   if(!caption.hidden&&t>=end)hush();
   const inside=f.x>49&&f.x<92&&f.y>43&&f.y<73&&f.z<7;
   wall.frequency.setTargetAtTime(f.ride?1800:inside?4800:18500,t,.05);
   if(previous!==log||count>log.length){count=log.length;previous=log;impact=last}
   for(;count<log.length;count++){
    const row=log[count];
    if(f.ride&&row.crew===crew&&row.call)stage.call(row.call,t);
   }
   if(last&&last!==impact)stage.hit(last.target,{x:last.east,y:last.north,z:last.up},last.speed);
   impact=last;
   stage.frame({...f,touch:phone,gravel:f.ride?under(f)==="gravel":false},t);
   for(const s of active){
    if(s.id==="reverse-beep"&&s.node instanceof OscillatorNode)s.scale=t%1<.25?.04:0;
    volume(s);
   }
  }
 };
}
