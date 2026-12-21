import {drive} from "../spine/referee";
import type {CrewState,Match,Pose} from "../spine/contract";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

// Same signed controls, 60 Hz integrator, wheel limits, swept path and clearance as a stowed Free Drive rig.
// The caller owns course rules. No route point is ever fed to the steering rack.
export class Wheel {
 readonly match={state:{options:{map:"works"},blocked:{}},modeState:{mode:"free-drive"},log:[],tick:0} as unknown as Match;
 notice="";
 constructor(readonly c:CrewState,readonly obstacles:readonly PathObstacle[]){}
 step(key:number,tick:number,allow:(p:Pose)=>boolean=()=>true){
  const c=this.c,prev={...c.pose};
  this.match.tick=tick;this.match.log.length=0;
  drive(this.match,c,{throttle:Number(!!(key&1))-Number(!!(key&2)),steer:Number(!!(key&4))-Number(!!(key&8)),buttons:0},c.def,this.obstacles);
  this.notice=this.match.log.at(-1)?.call?.text??"";
  if(!allow(c.pose)){c.pose=prev;c.v=0;this.notice="Course edge · reverse to recover"}
 }
 reset(p:Pose){this.c.pose={...p};this.c.v=this.c.steer=0;this.notice=""}
}
