// Original clip sound design, timed from the captured order and release log.
import {readFileSync,writeFileSync} from "node:fs";
const {info}=JSON.parse(readFileSync("proof/set-piece.json"));
const rate=48000,signal=new Float32Array(20*rate),tau=Math.PI*2;
const time=(kind,id)=>info.events.find(e=>e[1]===kind&&e[2]===id)[0]/60;
const arm=time("arm",1),stop=time("release",1),route=time("release",2),answer=time("dispatch","DETOUR");
function sound(t,seconds,fn){
 const begin=Math.round(t*rate);
 for(let n=0;n<seconds*rate&&begin+n<signal.length;n++)signal[n+begin]+=fn(n/rate);
}
function strike(t,f){
 sound(t,2.6,s=>Math.min(1,400*s)*(.19*Math.sin(tau*f*s)*Math.exp(-2.7*s)+
 .085*Math.sin(tau*2.41*f*s)*Math.exp(-4*s)+.047*Math.sin(tau*3.8*f*s)*Math.exp(-8*s)));
}
let seed=5308,noise=0;
sound(0,20,s=>{
 seed=(Math.imul(1664525,seed)+1013904223)>>>0;
 noise=.92*noise+.08*(seed/2147483648-1);
 const env=Math.min(1,s*2,(20-s)*2),diesel=s<3.7||s>16.25?.072:.027;
 return env*(diesel*(Math.sin(55*tau*s+.18*Math.sin(31*s))+.47*Math.sin(110*tau*s))+.096*noise);
});
for(const t of [.24,.6,arm-.6,arm-.24,route,route+.23])strike(t,587.33);
strike(arm,293.66);strike(stop,440);strike(answer,659.26);strike(answer+.16,987.77);
sound(arm,stop-arm,t=>.05*Math.sin(tau*165*t+Math.sin(8*t))*Math.min(1,t*4,(stop-arm-t)*4));
const pcm=Buffer.alloc(signal.length*2);
signal.forEach((s,i)=>pcm.writeInt16LE(Math.round(Math.tanh(s*1.5)*29000),2*i));
writeFileSync("checks/out/forge.pcm",pcm);
