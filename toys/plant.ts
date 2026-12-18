import {second,notes,pressure} from "./second";
import {newMatch,idle} from "../spine/match";
import {Button,type Input,type Match} from "../spine/contract";
import {roster} from "../spine/bots";
import {at} from "../spine/boarding";
import {chair,CHAIR_FOOTPRINT_MM} from "../chair";
import {MIXER} from "../works/mech/toys/pour";
import {readBox} from "../works/mech/toys/solids";
import type {WorksYard,WorksYardState} from "../works-yard";
import {digest,modelSha} from "../spine/history";
import {d17Routes} from "../works-patches/d17-routes";
import {D17_CUT} from "../works-patches/d17-host";

export const ids=["T01","T04","T05","T02","T06","T03"] as const;
export type Toy=typeof ids[number]|typeof second[number];
export type Job={id:Toy,far?:boolean,binding?:string};
export function bound(m:Match,o:Job&{n:number,epoch:number,who:string}):Job{
 const {id,far,n,epoch,who}=o;
 if(!second.some(t=>t===id))return {id,far};
 const roster=m.crews.map(c=>[c.id,c.def.type,c.mast,c.pose]);
 return {id,far,binding:digest({id,n,epoch,who,roster,seed:m.seed,revision:m.model.revision,wind:m.state.worksWindMps})};
}
export function routes(down:boolean,cut:boolean){
 const graph=d17Routes(down,cut?D17_CUT:undefined);
 if(graph.disconnected||graph.trips.length!==21)throw Error("Incomplete detour network");
 return graph;
}
export async function site(count:number,seed=5308){
 const all=roster(),cast=count===2?[all[0],all[4]]:all;
 if(cast.length!==count)throw Error("Crew count");
 for(const [i,c] of cast.entries()){
  c.human=true;c.pose=at(50000+i*15000,80000);c.pose.level="works-yard";c.zones=[c.pose.level];
 }
 cast[0].def={...MIXER,type:"mixer",cabX:0};cast[0].pose={...at(185000,10000,180),level:"works-yard"};
 cast[1].def=chair;cast[1].mast=0;
 const game=await newMatch(seed,cast,undefined,undefined,{map:"works",mode:"yard-tag",customGrid:true});
 const {m}=game,y=game.yard as WorksYard;
 const deck=readBox(m.model,"d10-scissor-platform");
 m.crews[1].pose={...at(deck.centre[0],deck.centre[1]+CHAIR_FOOTPRINT_MM.axleToCentreX,90),level:"works-yard"};
 m.state.worksYard.autoTrainLaunched=true;
 return {game,m,y};
}
export type Frame={at:number,actors:WorksYardState["actors"],rider:Match["crews"][number]["pose"],label:string,
 bridge:number,lift:number,tilt:number,travel:number,phase:string,stage:string,load:number,gates:boolean[],rig:string,
 panel?:{id:Toy,value:number,receipt?:string,band?:number[]},model?:Match["model"],terrain?:Match["state"]["worksTrench"],network?:ReturnType<typeof routes>};
export async function prepare(s:Awaited<ReturnType<typeof site>>,job:Job){
 const {m,y,game}=s,actor=m.crews[job.id==="T03"||job.id==="T06"?1:0],start=m.tick,first=m.log.length;
 const frames:Frame[]=[],last=new Map<string,string>(),samples:number[]=[];
 const hash=modelSha(m.model),x=y.crane.x;
 const evidence:unknown[]=[];
 let prior="",label="";
 function take(force=false){
  const state=y.state,actors:Frame["actors"]={};
  for(const [id,a] of Object.entries(state.actors)){
   const key=JSON.stringify(a);
   if(last.get(id)!==key){actors[id]=a;last.set(id,key)}
  }
  const {rail,bridge,scissor,mixer}=state;
  const row={at:m.tick-start,actors,rider:{...m.crews[1].pose},label,bridge:bridge.angleDeg,lift:scissor.heightMm,tilt:y.crane.angle,
   travel:y.crane.x-x,phase:rail.phase,stage:mixer.stage,load:mixer.volumeM3,gates:[scissor.lowerGateOpen,scissor.upperGateOpen],rig:y.bank.lastScheduledRig?.id??""};
  const key=[label,row.phase,row.stage,row.load,row.rider.z].join("/");
  if(force||Object.keys(actors).length||key!==prior)frames.push(row);
  prior=key;
 }
 function step(elementId?:string,options:Partial<Input["action"]>={}){
  const t=performance.now();
  if(elementId)y.action(actor,{...idle,buttons:Button.Use,action:{elementId,...options}});
  y.advance();m.tick++;samples.push(performance.now()-t);take();
 }
 function until(test:()=>boolean,n=500){
  while(!test()&&n-->0)step();
  if(!test())throw Error(job.id+" held at "+label+" "+JSON.stringify(m.log.slice(-2).map(e=>e.call?.text)));
 }
 function wait(n:number){while(n-->0)step()}
 const cut=m.state.worksTrench.stage!=="open";
 function cue(t:number,name:string,value:number,receipt?:string,band?:number[]){
  label=name;take(true);const f=frames.at(-1)!;f.at=t;f.panel={id:job.id,value,receipt,band};
 }
 switch(job.id){
  case "T12":{
   for(let i=0;i<6;i++)cue(1+i*40,notes[i]+" · cam "+(i+1),i*60);
   cue(241,"Home · ambient only",360);break;
  }
  case "T11":{
   cue(1,"Static gauge · example data only",0);
   const check=pressure();
   if(check){evidence.push(check);cue(61,"0.06 MPa · target 10.25 ± 2.75 mm",10.25,undefined,check.band);
    cue(181,"Spring home · M212 readback",0,digest(check),check.band)}
   else cue(181,"Static gauge · Not proven",0);
   break;
  }
  case "T07":{
   if(!y.pick.state.canArm||!Number.isFinite(m.state.worksWindMps)||m.state.worksWindMps>=17)throw Error("Spotter hold · check site and wind");
   label="Gates down · west detour open";step("works-pick",{raise:true});
   if(!y.pick.gatesClosed)throw Error("Pick unavailable");
   let angle=0;const stamps=[];
   while(y.pick.gatesClosed&&m.tick-start<300){
    label="Swing · spotter on the spur";step();
    if(y.pick.angleDeg!==angle){angle=y.pick.angleDeg;stamps.push({angle,verdict:y.pick.state.verdict})}
   }
   const end=y.pick.state;
   if(end.phase!=="landed"||!end.receipt||stamps.length!==13||stamps.some((s,i)=>s.angle!==-5*(i+1)||s.verdict?.state!=="clear"))throw Error("No full pick witness");
   evidence.push({receipt:end.receipt,wind:end.windSamplesMps,stamps});
   // Hold each native pose for readability. Never interpolate unexamined solids.
   let prior=0;
   for(const f of frames){
    const h=f.actors["d15-hook"];if(h)prior=h.h;
    f.panel={id:job.id,value:prior};f.at=1+frames.indexOf(f)*32;
   }
   const final=frames.at(-1)!;final.label="Load landed · spur released";final.panel={id:job.id,value:-65,receipt:end.receipt};
   break;
  }
  case "T09":{
   for(const [i,v] of [1,1.06,1.13,1.2,1.2,1.13,1.06,1,1].entries())
    cue(1+i*30,i===8?"Slew held · receiver Not proven":"Span study · no road crossing",v);break;
  }
  case "T08":{
   cue(1,"Exterior alignment · study only",0);cue(91,"4.572 m door exceeds 4.267 m box",1);
   cue(181,"Return outside · bay Not proven",0);break;
  }
  case "T10":{
   cue(1,"Ground cradle · dock disabled",0);cue(121,"Guide lamp · ground transfer",.45);
   cue(301,"Ground cradle only · lip Not proven",1);break;
  }
  case "T01":{
   label="Charge · 8 m³";step("works-ladle",{slot:0});
   label=job.far?"Carry → far bed":"Carry → near bed";step("works-ladle",{slot:job.far?2:1});
   until(()=>y.crane.x===x+(job.far?20000:10000));
   label="Tip · receiver below";step("works-ladle",{slot:3});
   until(()=>m.state.worksForge.receipts.length===1);
   evidence.push(m.state.worksForge.receipts[0]);
   label="Charge received · retract";until(()=>y.crane.angle===0);break;
  }
  case "T04":{
   label="Leaf rising · South Causeway";step("d10-bridge-leaf",{raise:true});
   frames[0].network=routes(false,cut);
   until(()=>y.state.bridge.angleDeg===90);label="Vertical · channel clear";wait(90);
   label="Return · wait for seat";step("d10-bridge-leaf",{raise:false});
   until(()=>y.state.bridge.angleDeg===0);frames.at(-1)!.network=routes(true,cut);break;
  }
  case "T05":{
   label="Freight · stay behind arms";step("works-train");
   until(()=>y.state.rail.phase!=="idle",1500);until(()=>y.state.rail.phase==="idle",7500);
   evidence.push(y.state.recentEvents);break;
  }
  case "T02":{
   label="Chute stow · belt feed";step("works-mixer");until(()=>y.state.mixer.stage==="loaded",2400);
   label="8 m³ · checked haul";step("works-mixer");until(()=>y.state.mixer.stage==="arrived",1);
   wait(32);label="Receiver · discharge";step("works-mixer");until(()=>y.state.mixer.stage==="delivered",3);
   evidence.push(y.state.mixer.receipt);break;
  }
  case "T06":{
   label="Gates locked · lift";step("d10-scissor-platform",{raise:true});
   until(()=>y.state.scissor.heightMm===3200);
   if(m.crews[1].pose.z!==3200)throw Error("Rider held");
   label="Mezzanine · Dispatch";step("d10-scissor-gate-mezz",{open:true});
   if(!y.state.scissor.upperGateOpen)throw Error("Gate held");
   wait(90);step("d10-scissor-gate-mezz",{open:false});
   label="Gates locked · return";step("d10-scissor-platform",{raise:false});until(()=>y.state.scissor.heightMm===0);break;
  }
  case "T03":{
   const input={[actor.id]:{...idle,buttons:Button.Use,action:{elementId:"works-trench"}}};
   const before=m.state.worksTrench.stage;
   m.tick=Math.max(m.tick,m.state.ready[actor.id+"/"+Button.Use]??0);
   await game.prepareFrame(input);game.beginWorksEdit!(input);y.advance();m.tick++;
   const terrain=m.state.worksTrench;
   if(terrain.stage===before)throw Error("D17 held "+JSON.stringify(m.log.slice(-3).map(e=>e.call?.text)));
   label="East Ring · "+terrain.stage;
   take(true);Object.assign(frames[0],{at:1,terrain:JSON.parse(JSON.stringify(terrain)),model:JSON.parse(JSON.stringify(m.model)),network:routes(true,terrain.stage!=="open")});
   evidence.push({before,after:terrain.stage,obstacles:terrain.driveObstacles.map((a:{id:string})=>a.id)});break;
  }
 }
 const logs=m.log.slice(first).filter(e=>e.call).map(e=>({tick:e.tick-start,basis:e.call!.basis,text:e.call!.text,detail:e.call!.detail}));
 const tail=frames.at(-1)!;
 if(!frames.length||!tail)throw Error("No motion");
 const next=modelSha(m.model);
 // Quantize only the replay digest, never the motion or clearance check.
 const witness=digest(JSON.parse(JSON.stringify({job,hash,next,frames:frames.map(({model,...rest})=>rest),evidence,logs},
  (_,v)=>typeof v==="number"?Math.round(v*1e6)/1e6:v)));
 // Prepare complete immutable pose tables off the clock. Unchanged actors
 // share references across frames. Retain deltas for the proof archive.
 let table:Frame["actors"]={};
 const poses=frames.map(f=>{
  table={...table,...f.actors};
  if(job.id==="T07"&&f===tail)for(const k of Object.keys(table))if(k.startsWith("d15-road-game-gate"))delete table[k];
  return table;
 });
 const receipt=digest({job,hash,next,witness,steps:frames.length,duration:tail.at});
 return {job,hash,next,frames,poses,evidence,logs,samples,duration:tail.at,witness,receipt};
}
export type Plan=Awaited<ReturnType<typeof prepare>>;
