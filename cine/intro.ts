import type {YardRadio} from "../sound";
import type {QualityPreset} from "../render/quality";
import {showBootProgress,hideBootProgress} from "../web/assets";
import {markCineSeen} from "./prefs";
import {bootChecks,type Line} from "./boot-checks";
import {plot} from "./sheet-overlay";
import {createFlight} from "./player";
import {introAudio} from "./audio";
import {cut,mountOverlay} from "./variants";
import {startRacePreload} from "./preload";
import {shotAtTime} from "./path";

type Options={map:string,shift:string,tier:QualityPreset|"auto",reduced:boolean,radio:YardRadio,names:Record<string,string>,preview?:boolean};
export function intro(o:Options){
 const works=o.map==="works",q=new URLSearchParams(location.search);
 const speed=q.get("cine")==="1"?Math.min(4,Math.max(1,Number(q.get("cineSpeed"))||1)):1;
 const preload=startRacePreload(o.shift,works,!!o.preview,o.reduced);
 const state=preload.state;
 const lines:Line[]=[],frames:number[]=[];
 const metrics={bootLines:lines,frames,started:performance.now(),firstPaint:0,litFrame:0,elapsed:0,
  shot:"",stills:[] as number[],svgBytes:0,angle:0,clear:false,lit:0,steps:0,skipped:false,ended:0,readyAt:0,
  sound:"muted",played:o.radio.score.played,error:"",handoff:0,arena:o.map};
 Object.assign(window,{__cine:metrics,__cineBootLog:lines});
 let finish!:()=>void;
 const done=new Promise<void>(resolve=>finish=resolve);
 let flight:ReturnType<typeof createFlight>|undefined,warming=false,raf=0,closed=false;
 function close(skip:boolean){
  if(closed)return;
  closed=true;cancelAnimationFrame(raf);
  metrics.skipped=skip;metrics.ended=performance.now();markCineSeen();
  audio.finish(skip);overlay.remove();
  if(!warming)flight?.dispose();
  if(skip){
   preload.skip();
   if(!state.ready&&!o.preview)showBootProgress(state.label,state.fraction);
  }
  finish();
 }
 const overlay=mountOverlay(works,()=>close(true));
 const audio=introAudio(o.radio);
 overlay.audio.onclick=()=>{o.radio.wake();overlay.audio.hidden=true};
 function failed(e:unknown){
  metrics.error=String(e);console.error(e);close(true);
 }
 const next=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
 async function play(){
  await next();
  if(closed)return;
  const boot=await bootChecks(works,l=>lines.push(l));
  if(closed)return;
  const paper=plot(overlay.root,boot,o.names,lines);
  metrics.svgBytes=boot.bytes;
  await next();if(closed)return;
  let previous=0,index=0,sim=0;
  const start=metrics.firstPaint=performance.now();
  const draw=()=>{
   if(closed)return;
   try{
    const now=performance.now(),t=(now-start)*speed/1000;
    const still=o.reduced||!works;
    const {duration,pose,paper:paperTime}=cut(works,o.reduced,t);
    if(previous)frames.push(now-previous);previous=now;
    metrics.elapsed=t;metrics.shot=works?shotAtTime(pose):"Crossdock";
    preload.advance(still?t*4:t);
    paper(paperTime,o.reduced,audio.post);
    if(flight&&!warming){
     // Use a 60 Hz presentation clock for the certified 15 Hz mechanism.
     // Throttled displays and accelerated checks still visit every step.
     if(!still&&pose>=15.8){
      sim=Math.max(sim,948);
      while(sim<=Math.min(1140,Math.floor(pose*60))){flight.bay?.stepFrame(sim/60,sim);sim++}
     }
     if(!still||index!==(pose===26?2:1)){
      // Slow GPUs may finish warming after the second pose is due. Always
      // present the first still for a frame before advancing to the title.
      const shot=works&&o.reduced&&!index?9.8:pose;
      flight.paint(shot,o.reduced);
      if(still)metrics.stills.push(shot);
      index=shot===26?2:1;
      if(!metrics.litFrame)metrics.litFrame=performance.now();
     }
     const b=flight.bay?.status();
     metrics.angle=b?.angleDeg??0;metrics.clear=!!b?.certifiedClear;metrics.steps=b?.steps??0;
     metrics.lit=flight.lit.size;
     if(!still)audio.update(metrics.angle,metrics.clear,metrics.lit);
    }
    metrics.sound=!o.radio.enabled?"muted":o.radio.unlocked?"playing":"locked";
    overlay.audio.hidden=metrics.sound!=="locked";
    overlay.update(t,duration,flight?.caption(pose)??"",state.ready?"Ready  /  Tap to start":state.label+"  "+Math.round(100*state.fraction)+"%",still);
    if(t>=duration&&state.ready&&flight&&!warming&&(!works||!o.reduced||index===2))return close(false);
    if(!closed)raf=requestAnimationFrame(draw);
   }catch(e){failed(e)}
  };
  draw();await next();
  if(closed)return;
  warming=true;
  try{
   flight=createFlight(overlay.canvas,boot,o.tier);
   // The reduced cut only renders two stills. Wait for the actual lightmaps
   // and let paint() render each requested view directly. The flight warmup
   // renders extra viewpoints and compiles unused spray and laser materials.
   // The separate playable grid still gets its complete warmup in enterGrid.
   if(works&&o.reduced)await flight.ready;
   else await flight.warm();
  }finally{warming=false;if(closed)flight?.dispose()}
 }
 void play().catch(failed);
 function progress(label:string,fraction:number){
  state.label=label;state.fraction=Math.max(state.fraction,fraction);
  if(closed&&!o.preview)showBootProgress(label,state.fraction);
 }
 async function hide(){
  if(!state.ready){state.ready=true;metrics.readyAt=performance.now()}
  await done;hideBootProgress();
  metrics.handoff=performance.now();
 }
 return {show:()=>preload.whenReady,progress,hide,abort:()=>close(true),
  async enterGrid(warm:()=>Promise<void>){
   if(!closed){progress("Warming grid",.9);await warm()}
   await hide();
  }};
}
