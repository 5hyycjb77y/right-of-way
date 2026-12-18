import type {Match} from "../spine/contract";
import type {RailCrossing,CrossingEvent} from "../works/mech/toys/crossing";
import type {RailDatum} from "../works/mech/toys/rail";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type {WorksActorPose} from "../works-yard";

const TC="sourced · Transport Canada Grade Crossings Standards, Part E";
export const RAIL_TIMES={warning:1200,descent:720,minimumDown:300,lights:180,
 basis:TC,descentChoice:"game rule · 12 s inside the 10–15 s interval",
 lightsBasis:"sourced (secondary) · Drive With Care · lights lead 3 s"};
const ids=["d13-arm-north","d13-arm-south"] as const;
export function crossingClock(m:Match,r:RailDatum,emit:(e:CrossingEvent)=>void,ordinal:()=>number){
 let pending:CrossingEvent|undefined;
 const init=()=>({warn:-1,proof:-1,down:-1,depart:-1});
 let t=init();
 function note(text:string){
  m.state.crossingClock={...t,...RAIL_TIMES};
  m.log.push({tick:m.tick,call:{basis:"game-rule",text:"D13 · "+text+" · "+TC,detail:m.state.crossingClock}});
 }
 // The native driver proves the complete quarter-turn first. Hold that
 // sweep for both leaves until the timed descent finishes. A denied
 // proposal can delay the train, never shorten any interval.
 function event(e:CrossingEvent){
  if(e.type==="crossing.down"){pending=e;t.proof=m.tick;note("both arm sweeps clear · lowering");return}
  if(e.type==="train.depart"){t.depart=m.tick;note("warning and horizontal dwell complete")}
  emit(e);
 }
 function bind(crossing:RailCrossing){
  const driver=crossing.rig.driver,ready=driver.ready;
  Object.assign(driver,{ready:(live:Parameters<typeof ready>[0])=>{
   if(!ready(live))return false;
   const p=crossing.state();
   if(p.phase==="lower-n"||p.phase==="lower-s")return t.warn>=0&&m.tick-t.warn>=RAIL_TIMES.lights;
   if(p.phase==="go-east")return t.down>=0&&m.tick-t.down>=RAIL_TIMES.minimumDown&&m.tick-t.warn>=RAIL_TIMES.warning;
   return true;
  }});
 }
 function advance(crossing:RailCrossing){
  const p=crossing.state().phase;
  if(p==="lower-n"&&(t.warn<0||t.depart>=0)){t={...init(),warn:m.tick};note("warning lights on")}
  if(pending&&m.tick-t.proof>=RAIL_TIMES.descent){
   t.down=m.tick;note("arms horizontal");
   emit({...pending,tick:m.tick,ordinal:ordinal()});pending=undefined;
  }
 }
 const len=r.laneWidth+2000;
 function obstacles():PathObstacle[]{
  if(!pending)return [];
  return [1,-1].map((sign,i)=>({kind:"box",grade:"outer",id:ids[i]+"-swept",
   x:[r.crossingX-len/2-75,r.crossingX+len/2+75],y:[r.y+sign*6000-75,r.y+sign*6000+75],z:[r.z+1525,r.z+1675+len]}));
 }
 function project(crossing:RailCrossing,actors:Record<string,WorksActorPose>){
  const p=crossing.state();
  const pitch=pending?90*(1-(m.tick-t.proof)/RAIL_TIMES.descent):p.phase==="lower-s"?90:undefined;
  const angles=ids.map((id,i)=>{
   const a=pitch??p.angles[i]!,theta=a*Math.PI/180,sign=i?-1:1;
   actors[id]={...actors[id]!,x:Math.round(r.crossingX+sign*(Math.cos(theta)-1)*len/2),
    z:Math.round(r.z+1600+Math.sin(theta)*len/2),tiltDeg:a,sizeMm:[len,150,150],basis:a===0||a===90?"certified":"game-rule"};
   return a;
  });
  return {...p,angles};
 }
 return {event,bind,advance,obstacles,project};
}
