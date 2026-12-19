// Local Chrome assay of the real score class; not a phone measurement.
import {Score} from "../prix/score";
type Result={played:string[];created:number;peak:number;scoreDecodes:number;audible:boolean;maxDuringCrossfade:number};
declare global{interface Window{runScoreProbe:(aac?:boolean)=>Promise<Result>}}
window.runScoreProbe=async(aac=false)=>{
 const AudioElement=window.Audio;let created=0,peak=0,decodes=0;
 const live=new Set<HTMLAudioElement>();
 window.Audio=new Proxy(AudioElement,{construct(t,args){
  const a=Reflect.construct(t,args) as HTMLAudioElement;created++;live.add(a);peak=Math.max(peak,live.size);
  if(aac)a.canPlayType=()=>"";
  const original=a.load.bind(a);a.load=()=>{if(!a.getAttribute("src"))live.delete(a);original()};
  return a;
 }});
 const ctx=new AudioContext();
 const decode=ctx.decodeAudioData.bind(ctx);
 ctx.decodeAudioData=(...args:Parameters<typeof decode>)=>{decodes++;return decode(...args)};
 const analyser=ctx.createAnalyser(),gain=ctx.createGain.bind(ctx);analyser.connect(ctx.destination);
 let first=true;
 ctx.createGain=()=>{const g=gain();if(!first)return g;first=false;
  const connect=g.connect.bind(g);g.connect=((destination:AudioNode)=>connect(destination===ctx.destination?analyser:destination)) as typeof g.connect;return g};
 const score=new Score();score.connect(ctx);
 await ctx.resume();
 const wait=async(f:()=>boolean)=>{for(let i=0;i<160&&!f();i++)await new Promise(r=>setTimeout(r,50));if(!f())throw Error(JSON.stringify(score.played))};
 score.streamScene("garage");await wait(()=>score.played.some(x=>x.includes("garage")));
 const samples=new Float32Array(analyser.fftSize);let audible=false;
 await wait(()=>{analyser.getFloatTimeDomainData(samples);return audible=samples.some(x=>Math.abs(x)>.0001)});
 score.fadeGarage();
 score.streamScene("works",{tick:0});await wait(()=>score.played.some(x=>x.includes("works-l1")));
 for(let t=1;t<=310;t++)score.streamScene("works",{tick:t,locked:t>=245});
 await wait(()=>score.played.some(x=>x.includes("works-l2")));
 score.streamScene("works",{tick:412,locked:true});
 const maxDuringCrossfade=live.size;
 for(let t=413;t<=620;t++)score.streamScene("works",{tick:t,contested:true});
 // The 4 s minimum keeps L3 out until after the prior change.
 for(let t=621;t<=720;t++)score.streamScene("works",{tick:t,contested:true});
 await wait(()=>score.played.some(x=>x.includes("works-l3")));
 score.streamScene("works",{tick:824,contested:true});
 score.streamScene("results");await wait(()=>score.played.some(x=>x.includes("results")));
 score.streamScene("night");await wait(()=>score.played.some(x=>x.includes("night")));
 score.stop();window.Audio=AudioElement;await ctx.close();
 if(live.size!==0||peak>2||decodes!==0||maxDuringCrossfade!==2||score.failed.length)throw Error(JSON.stringify({peak,decodes,maxDuringCrossfade,failed:score.failed,live:live.size}));
 return {played:score.played,created,peak,scoreDecodes:decodes,audible,maxDuringCrossfade};
};
