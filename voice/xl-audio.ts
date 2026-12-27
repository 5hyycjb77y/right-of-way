import {impactYards} from "../station9/neon";
import {knock} from "./xl-impact";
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
  if(a){fx.gain.setTargetAtTime(levels.Effects,a.currentTime,.008);voice.gain.setTargetAtTime(levels.Voice,a.currentTime,.008)}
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
  if(phone||!opus)return await sample(m4a)??sample(ogg);
  return await sample(ogg)??sample(m4a);
 }
 async function take(name:string){
  const url=assetUrl("audio/xl.json");
  if(!url)return;
  const files=await (list??=fetch(url).then(r=>{if(!r.ok)throw Error("No sounds");return r.json()}).catch(()=>{list=undefined;return {}}));
  return either(files[name+".ogg"],files[name+".m4a"]);
 }
 // Fetch the short impact takes on approach. No source starts until
 // contactResponse witnesses the hit, even if the cab drives straight by.
 let nearTargets=false;
 function prepareTargets(f:Frame){
  const near=!!f.ride&&impactYards.some(([x,y])=>(f.x-x)**2+(f.y-y)**2<65**2);
  if(near&&!nearTargets){
   for(const id of ["hit-barrel","hit-pallet","hit-scaffold"] as const){
    for(let n=1;n<=bank[id][0];n++)void take(id+"-"+n);
   }
  }
  nearTargets=near;
 }
 let cab:Frame["ride"],cabVisit=0;
 function prepare(ride:Frame["ride"]){
  if(ride===cab)return;
  cabVisit++;cab=ride;if(!ride)return;
  for(const id of Object.keys(bank) as FX[]){
   if(!id.startsWith(ride+"-"))continue;
   const n=bank[id][0];
   for(let i=1;i<=n;i++)void take(id+(n>1?"-"+i:""));
  }
 }
 const active=new Set<Playing>(),loops=new Map<FX,Playing>(),takes=new Map<FX,number>();
 function stop(s:Playing){
  if(!active.delete(s))return;
  if(!s.node){s.gain.disconnect();return}
  const now=s.gain.context.currentTime;
  s.gain.gain.cancelScheduledValues(now);
  s.gain.gain.setTargetAtTime(0,now,.006);s.node.stop(now+.035);
 }
 function volume(s:Playing){s.gain.gain.setTargetAtTime(s.scale*(s.p.gain??1)*attenuation(distance(listener,s.p)),s.gain.context.currentTime,.012)}
 function play(id:FX,p:Point,loud:number,fallback?:(ctx:AudioContext)=>AudioBuffer){
  if(!a||paused||document.hidden)return;
  const [n,gain,limit]=bank[id];
  if(id==="engine-start")for(const prior of active)if(prior.id===id)stop(prior);
  if([...active].filter(s=>s.id===id).length>=limit)return;
  const ctx=a,s:Playing={id,p,gain:ctx.createGain(),scale:loud*gain};
  active.add(s);s.gain.gain.value=0;volume(s);s.gain.connect(fx);
  const previousTake=takes.get(id);
  let index=1+Math.floor(Math.random()*Math.max(1,n-(previousTake?1:0)));
  if(n>1&&previousTake&&index>=previousTake)index++;
  takes.set(id,index);
  const name=id+(n>1?"-"+index:"");
  const at=ctx.currentTime,mechanism=n&&cab&&id.startsWith(cab+'-')?cabVisit:undefined;
  const samples=knock(id,ctx.sampleRate,index);
  const clip=samples?ctx.createBuffer(1,samples.length,ctx.sampleRate):undefined;
  if(samples&&clip)clip.getChannelData(0).set(samples);
  void (clip?Promise.resolve(clip):take(name)).then(buffer=>{
   if(!active.has(s))return;
   const chirp=n>0||!id.startsWith("engine-")&&id!=="reverse-beep";
   // Allow extra decode time only while still in the same cab. Never
   // replay a queued tool from another machine or after a pause.
   if(n&&(mechanism?cabVisit!==mechanism||ctx.currentTime-at>6:ctx.currentTime-at>2)){stop(s);return}
   buffer??=fallback?.(ctx);
   if(buffer){
    const src=ctx.createBufferSource();src.buffer=buffer;src.loop=!n;s.node=src;
   }else if(id.startsWith("boot-")||/^(yard-|shore|woods|rain-|creek-|crane-top|tarp-flap|glide-wind)/.test(id)){
    // Missing ambient loops stay quiet.
    if(n)stop(s);return;
   }else{
    const tone=ctx.createOscillator();s.node=tone;s.scale*=.12;volume(s);
    tone.frequency.value=chirp?520:id==="reverse-beep"?780:id==="engine-idle"?49:80;
    if(chirp)tone.frequency.exponentialRampToValueAtTime(780,ctx.currentTime+.11);
   }
   if(!n){
    s.gain.gain.cancelScheduledValues(ctx.currentTime);
    s.gain.gain.setValueAtTime(0,ctx.currentTime);volume(s);
   }
   s.node.connect(s.gain);s.node.onended=()=>{active.delete(s);s.gain.disconnect()};s.node.start();
   if(!buffer&&chirp)s.node.stop(ctx.currentTime+.11);
  });
  return s;
 }
 let seed=0;
 mixSteps((on,heavy,loud)=>{
  if(!a||paused||document.hidden||a.state!=="running")return;
  play(wet?"boot-wet":on==="steel"?"boot-steel":on==="gravel"?"boot-gravel":"boot-concrete",listener,loud,ctx=>{
   const data=footfall(on,heavy,ctx.sampleRate,1+seed++%4),buffer=ctx.createBuffer(1,data.length,ctx.sampleRate);
   buffer.getChannelData(0).set(data);return buffer;
  });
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
 function quiet(resume=false){
  stage.reset(resume);hush();previous=undefined;
  for(const s of active)stop(s);
 }
 document.addEventListener("visibilitychange",()=>{if(document.hidden)quiet(true)});
 return {
  wake,reset:quiet,changeCab(){if(caption.textContent===lines["spotter.call.drive-blocked.engineer.02"][0])hush()},
  toyFX(id:FX){if(listener)play(id,listener,1)},
  pause(on:boolean){if(paused===on)return;paused=on;if(on)quiet(true)},
  draw(f:Frame,log:LogEntry[],crew:string,last?:Impact){
   if(!a||a.state!=="running"||document.hidden||paused)return;
   prepare(f.ride);prepareTargets(f);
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
  },
  ding(count=1){
    if(!a||paused||document.hidden)return;
    const ctx=a;
    for(let i=0;i<count;i++){
      const start=ctx.currentTime+.23*i,env=ctx.createGain(),bell=ctx.createOscillator();
      bell.type="sine";bell.frequency.value=920;
      env.gain.setValueAtTime(.001,start);env.gain.exponentialRampToValueAtTime(.13,start+.006);env.gain.exponentialRampToValueAtTime(.0001,start+.43);
      bell.connect(env).connect(fx);bell.start(start);bell.stop(start+.45);
    }
  },
 };
}
