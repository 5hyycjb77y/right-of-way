import {installCreek} from "./creek-play";
import {position,isWet} from "./rainfront";
import {stormPhase,type Front} from "./clouds";
import {creekEnabled,mountCreek} from "./creek-view";
// SPDX-License-Identifier: Apache-2.0
// North Road, Solo XL only. Times, simulated runoff and rolling resistance are game tuning.
// The apron and the hollow keep their own storms, controls and saves.
import {installBank,type BankHost} from "./job-bank";
import type {Scene} from "three";
import type {Unit} from "../machines/free";
import type {FreeRig} from "../machines/free-fleet";
import {body,rigs} from "../modes/demo-day/physics";
import {handling} from "../shared-driving/pace";
import {addOutlet,advance,allOut,depthM,makeSite} from "./flood-engine/water.mjs";
import {wheelContacts} from "./tracks";
import {mountDitches,weatherRadio} from "./job-weather-view";

// South of the asphalt (which starts at northing 5). Leave crossings at the channel and the bays.
// Each strip has a shallow centre, two muddy banks and firm ground outside it.
export const ditches=[
 {west:18,east:68,outlet:.0013},
 {west:78,east:132,outlet:.0016},
 {west:-96,east:-36,outlet:.0015}
] as const;
export const halfBank=4.5;
const period=120*60;
export function shower(seed:number,cycle:number){
 let n=(seed+Math.imul(cycle,0x9e3779b9))>>>0;
 const draw=(count:number)=>{
  n=(Math.imul(n,1664525)+1013904223)>>>0;
  return (n>>>8)%count;
 };
 const start=(8+draw(5))*60,duration=(28+draw(7))*60;
 return {start,duration,rate:2800+draw(401)};
}
function drains(){
 // One representative square metre per reach. Null cells keep the three stores separate.
 // A small downward loss clears the final film once the free-flowing outlet runs out of head.
 const s=makeSite({terrainId:"XL-North-Road",nx:ditches.length*2-1,ny:1,dx:1,
  zM:ditches.flatMap(()=>[0,null]).slice(0,-1),stepMs:100,soakUmS:180,soakCapUm:50000});
 ditches.forEach((d,i)=>addOutlet(s,{cell:2*i,widthM:1.2,maxM3S:d.outlet,status:"known",invertUm:0}));
 return s;
}
export type Action={tick:number;kind:"open"|"close"|"take"|"west"|"east"};
export type Weather={
 readonly tailUL?:number;
 readonly raining:boolean;
 readonly depthM:readonly number[];
 readonly nextSeconds:number;
 readonly rainUL:number;
 readonly drainedUL:number;
 readonly soakedUL:number;
};
/** Seek with the host's saved 60 Hz fair clock, which keeps running on foot. At most one
 * two-minute cycle is needed. Even the largest shower leaves the surface dry before the next. */
export function northRoad(seed=5308,actions:readonly Action[]=[]){
 let tail=0,gate=false,cursor=0;
 let cycle=-1,seen=-1,s=drains(),now:Weather;
 let plan=shower(seed,0),next=0;
 return (tick:number):Weather=>{
  if(!Number.isSafeInteger(tick)||tick<0)throw RangeError("Expected a non-negative simulation tick");
  const step=Math.floor(tick/6)*6;
  if(step===seen)return now;
  const round=Math.floor(step/period),local=step%period;
  if(round!==cycle||step<seen){
   cycle=round;plan=shower(seed,cycle);next=period+shower(seed,cycle+1).start;
   s=drains();tail=0;gate=false;cursor=0;
   // Every reach drains through its permanent base outlet between storms.
   // The wheel routes extra discharge to the receiving swale.

  }
  const elapsed=Math.max(0,local-plan.start)*100/6,duration=plan.duration*100/6;
  const run=(until:number,rate:number)=>{
   if(s.ms>=until)return;
   s.rainUmS=rate;
   if(!actions.length){
    if(advance(s,until-s.ms).residual!==0)throw Error("North Road water imbalance");
    return;
   }
   while(s.ms<until){
    const t=round*period+plan.start+s.ms*.06;
    while(cursor<actions.length&&actions[cursor].tick<=t){
     const a=actions[cursor++];if(a.kind==="open"||a.kind==="close")gate=a.kind==="open";
    }
    const outlet=s.outlets[0];
    outlet.maxM3S=gate?.005:ditches[0].outlet;
    if(advance(s,100).residual!==0)throw Error("North Road water imbalance");
    // First 130,000 µL per step leaves through the ordinary drain.
    // The swale has its own 1.8 L/s outfall. Keep its storage in the ledger.
    tail=Math.max(0,tail+Math.max(0,outlet.lastUl-130000)-180000);
   }
  };
  run(Math.min(duration,elapsed),plan.rate);
  if(elapsed>duration&&(tail||s.V.some(v=>v>0)))run(elapsed,0);
  const raining=local>=plan.start&&elapsed<duration;
  const change=local<plan.start?plan.start:raining?plan.start+plan.duration:next;
  seen=step;
  return now={raining,nextSeconds:Math.ceil((change-local)/60),depthM:ditches.map((_,i)=>depthM(s,2*i)),
   rainUL:s.total.in.rain,drainedUL:allOut(s.total)-tail,...(actions.length?{tailUL:tail}:{}),soakedUL:s.total.moved.soaked};
 };
}

// Demo Day supplies the three shared chassis masses. The rest are game weights in kg.
const kg:Record<FreeRig,number>={
 pickup:3050,
 flatbed:body(rigs.indexOf("flatbed"),0,0).mass,reach:body(rigs.indexOf("reach"),0,0).mass,
 telehandler:body(rigs.indexOf("telehandler"),0,0).mass,
 ambulance:4500,broom:8500,pumper:17000,hazmat:20000,mixer:26000,tender:34000
};
export function softness(x:number,y:number,weather:Weather){
 if(Math.abs(y)>=halfBank)return 0;
 for(let i=0;i<ditches.length;i++){
  const {west,east}=ditches[i];
  if(x>west&&x<east){
   const edge=Math.min(1,x-west,east-x,halfBank-Math.abs(y));
   return edge*Math.min(1,weather.depthM[i]/.032);
  }
 }
 return 0;
}
/** Dissipate some rolling speed BEFORE the normal drive step. No pose writes, changes to
 * shared vehicle definitions, new collision path or changes to the driver's inputs. */
export function rollingLoss(unit:Unit,weather:Weather){
 const {c,t}=unit,speed=Math.abs(c.v),p=c.pose,x=p.x/1000,y=p.y/1000;
 if(!speed||Math.abs(y)>halfBank+12||x< -110||x>146)return 0;
 const a=p.h*Math.PI/180,C=Math.cos(a),S=Math.sin(a),wheels=wheelContacts(t);
 let wet=0;
 for(const [f,l] of wheels)wet+=softness(x+f*C-l*S,y+f*S+l*C,weather);
 if(!wet)return 0;
 const top=c.def.maxSpeed*handling.speedScale*(c.v<0?handling.reverse:1);
 const load=1.25+4.5*kg[t]/kg.reach,accel=c.def.accel*handling.accelScale/60;
 // The cap leaves a way out in either gear, even at a crawl.
 return Math.min(speed*.06,accel*load*(wet/wheels.length)*(.04+(speed/top)**2));
}

type View={scene:Scene;hour?:{tick(t:number,storm?:boolean,front?:Front):void}};
const installed=new WeakSet<Scene>();
/** Install once after the walk, the cab radio and any saved drive have been mounted.
 * Chain the existing per-tick and sky callbacks on this scene only. No wall clock or timer. */
export function installWeather({scene,hour}:View,root:HTMLElement,units:()=>readonly Unit[],clock:()=>number,query:URLSearchParams,host?:BankHost){
 const jobs=query.get("weather")==="1";
 if(!hour||installed.has(scene)||(!jobs&&!(host&&creekEnabled())))return;
 const value=query.get("seed")??"",seed=/^\d{1,10}$/.test(value)&&+value<=0xffffffff?+value:5308;
 const actions:Action[]=[],bank=jobs&&host?installBank(scene,root,host,clock,units,actions,seed):undefined;
 const plan=(i:number)=>shower(seed,i);
 const stream=host&&creekEnabled()?installCreek(scene,root,host,units,plan,mountCreek(scene,jobs),jobs,seed,undefined,!jobs):undefined;
 const read=northRoad(seed,actions),draw=jobs?mountDitches(scene,ditches,halfBank):undefined,radio=jobs?weatherRadio(root):undefined;
 let weather=read(clock());
 const lot=scene.userData.lotStep,sky=hour.tick;
 const step=()=>{
  lot?.();
  weather=read(clock());bank?.step(weather);stream?.step(clock());
  if(jobs)for(const u of units()){
   const loss=rollingLoss(u,weather);
   if(loss)u.c.v-=Math.sign(u.c.v)*loss;
  }
 };
 const show=(tick:number,other=false)=>{
  const phase=stormPhase(tick,plan);
  if(stream)scene.userData.hillOutlet={tick,rate:stream.north().rate};
  const age=stream?.moving(tick)&&!other?position(tick,plan):undefined;
  sky(tick,other||weather.raining,stream&&!other?{...phase.sky,age}:undefined);
  draw?.(tick,weather);radio?.update(weather);
 };
 let disposed=false;
 installed.add(scene);scene.userData.lotStep=step;hour.tick=show;
 return {stream,plan,wetAt:(north:number)=>stream?.moving(clock())?isWet(position(clock(),plan),north):weather.raining,get creek(){return stream?.c},get turning(){return bank?.turning},
  get placement(){const a=actions.at(-1);return a&&(a.kind==="west"||a.kind==="east")?a:undefined},
  get weather(){return weather},dispose(){
  if(disposed)return;
  disposed=true;installed.delete(scene);
  if(scene.userData.lotStep===step)scene.userData.lotStep=lot;
  if(hour.tick===show)hour.tick=sky;
  if(stream)delete scene.userData.hillOutlet;
  stream?.dispose();bank?.dispose();draw?.dispose();radio?.dispose();
 }};
}
