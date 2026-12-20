import {practice} from "../machines/free";
import {worksSite} from "../works-site";
import {crewBoxes} from "../mech/bodies";
import {stand} from "../spine/referee";
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type inputs from "../checks/corner-lab-inputs.json";

type Gate=typeof inputs.inner;
type Run={steer:number[][];throttle?:number[][];barrier?:boolean;v?:number};
function command(tape:number[][],tick:number){
 let value=0;
 for(const [at,v] of tape){
  if(at>tick)break;
  value=v;
 }
 return value;
}
// Forward crossing by the rear axle. Interpolation only scores the painted line.
function crossing(g:Gate,x:number,y:number,end:{x:number;y:number}){
 if(y>=g.y||end.y<g.y)return null;
 const at=x+(end.x-x)*(g.y-y)/(end.y-y);
 return at>=g.left&&at<=g.right?at:null;
}

export function cornerSessions(config:typeof inputs){
 if(config.hz!==60)throw Error("Free drive requires 60 Hz");
 const base=worksSite().base;
 return function startSession(run:Run){
  const obstacles:PathObstacle[]=[
   {kind:"box",id:"inside",x:[-25000,-7400],y:[4600,40000],z:[0,3000]},
   {kind:"box",id:"outside",x:[9000,9400],y:[-6000,40000],z:[0,3000]}
  ];
  if(run.barrier)obstacles.push({kind:"box",id:"closure",x:[-8000,-7700],y:[-4000,4000],z:[0,3000]});
  const {units,match,step}=practice(["flatbed","flatbed"],{base,obstacles});
  const [driver,rival]=units.map(u=>u.c);
  const start=config.start,r=config.rival;
  Object.assign(driver.pose,{x:start.x,y:start.y,h:start.h});
  driver.v=run.v??start.v;
  Object.assign(rival.pose,{x:r.x,y:r.y,h:r.h});
  rival.v=r.throttle*rival.def.maxSpeed;

  let gate:number|null=null,exit:number|null=null;
  let closest={mm:Infinity,tick:0};
  function advance(input?:{steer:number;throttle:number}){
   const tick=match.tick;
   const {x,y}=driver.pose;
   const steer=input?.steer??command(run.steer,tick),throttle=input?.throttle??command(run.throttle??config.throttle,tick);
   step([{steer,throttle},{throttle:r.throttle}]);
   const p=driver.pose;
   const innerX=crossing(config.inner,x,y,p),exitX=crossing(config.exit,x,y,p);
   if(innerX!==null)gate??=tick;
   if(exitX!==null)exit??=tick;
   // Sample both accepted bodies at tick end. Only practice adjudicates travel.
   const sample=checkSweptPath({vehicle:driver.def,start:stand(driver),segments:[{kind:"straight",length:0}],obstacles:crewBoxes(rival)});
   const gap=Math.min(...sample.clearance.map(pair=>pair.lower));
   if(gap<closest.mm)closest={mm:gap,tick};
   const verdict=match.state.blocked[driver.id]===tick?"held":driver.v===0?"stationary":"accepted";
   return {tick,steer,throttle,cut:driver.steer,rearX:p.x,rearY:p.y,h:p.h,v:driver.v,
    rivalY:rival.pose.y,gap,innerX,exitX,route:gate===null?"open":"inner",verdict};
  }
  return {advance,driver,rival,obstacles,report:()=>({wheelbase:driver.def.wheelbase,gate,exit,closest,calls:match.log})};
 };
}

export function cornerLab(config:typeof inputs){
 const start=cornerSessions(config);
 return function replay(run:Run){
  const session=start(run);
  const rows=Array.from({length:config.ticks},()=>session.advance());
  const {wheelbase,gate,exit,closest,calls}=session.report();
  return {wheelbase,gate,exit,exitSpeed:exit===null?null:rows[exit].v,closest,calls,rows};
 };
}
