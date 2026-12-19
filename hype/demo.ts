import {readOptions,storageKey} from "../access/settings";
import type {DemoGame} from "../modes/demo-day/game";
import {bank,slot} from "../modes/demo-day/rivals";
import {shore} from "../modes/demo-day/camera";
import {mountCalls} from "./room";

export function demoCalls(game:()=>DemoGame,seat:()=>number,rigs:string[],
 project:(side:number,x:number,z:number)=>{x:number,y:number}|undefined,
 sound:()=>AudioContext|undefined,unlock:()=>void){
 const options=readOptions(null);
 try{Object.assign(options,readOptions(JSON.parse(localStorage.getItem(storageKey)??"null")))}catch{}
 function locate(i:number){
  const g=game(),n=g.plan.seats.indexOf(i);
  if(n<0||!g.pair)return;
  const side=bank(n,g.round),m=g.pair[side].machines[slot(n)];
  return {side,x:m.x,y:shore(side,m.z),rig:rigs[m.id]};
 }
 return mountCalls({
  before:document.querySelector("#panel nav")!,quay:true,reduceMotion:options.reduceMotion,
  listener:()=>seat()<0?game().plan.seats[0]:seat(),machine:locate,
  lobbyMachine:index=>rigs[slot(index)],
  anchor:i=>{const p=locate(i);return p&&project(p.side,p.x,p.y)},
  wake:()=>{if(options.soundEnabled&&sound()?.state!=="running")unlock()},
  tone:(from,to,seconds,level)=>{
   const a=sound();
   if(!options.soundEnabled||a?.state!=="running")return;
   const o=a.createOscillator(),g=a.createGain(),t=a.currentTime;
   o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+seconds);
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.26*level,t+.01);
   g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
   o.connect(g).connect(a.destination);o.start(t);o.stop(t+seconds+.02);
  }
 });
}
