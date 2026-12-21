import {auditApproach,type ObservedPose} from "../station9/approach-audit";
import {roofDrive} from "../station9/roof-drive";
import assert from "node:assert/strict";
import {site,spawn} from "../station9/site";
import {ImpactRow} from "../station9/impact";
import {SalvageDrive} from "../station9/salvage-drive";
import {practice} from "../machines/free";
function run(){
 const world=site(),row=new ImpactRow(world),shed=new SalvageDrive(world);
 const game=spawn(practice(["flatbed","pumper"],world));
 const [truck]=game.units;
 const jump=roofDrive(game,world,shed);
 const tape:number[][]=[];
 function drive(throttle=0,steer=0){
  const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
  jump.step([{throttle,steer},{}]);row.step(game,start,speeds);shed.step(game,start,speeds);
  const last=tape.at(-1);
  if(last&&last[1]===throttle&&last[2]===steer)last[0]++;
  else tape.push([1,throttle,steer]);
 }
 return {drive,game,jump,truck,shed,row,tape};
}
const {drive,game,jump,truck,shed,row,tape}=run();
for(let i=0;i<125;i++)drive(-1);
for(const [x,y,v] of [[84,10,5200],[100,10,6500],[150,10,9000],[190,48,8200],[305,48,9000],[315,48,6100],[325,58,6200],[325,75,9000],[325,85,6000],[315,96,6100],[300,96,9000]]){
 for(let i=0;i<1600;i++){
  const p=truck.c.pose,dx=x-p.x/1000,dy=y-p.y/1000;
  if(Math.hypot(dx,dy)<3.6)break;
  const angle=Math.atan2(dy,dx)-p.h*Math.PI/180;
  drive(truck.c.v<v?1:0,Math.sign(Math.sin(angle))*Number(Math.abs(Math.sin(angle))>.045));
  if(game.match.log.length)throw Error(JSON.stringify([p,game.match.log.at(-1)?.call?.text]));
 }
 assert(Math.hypot(x-truck.c.pose.x/1000,y-truck.c.pose.y/1000)<3.6);
}
const approachTape=tape.map(row=>row.slice());tape.length=0;
const trace:ObservedPose[]=[];
const phases=new Set<string>();
for(let i=0;i<700;i++){
 const {x,y,h}=truck.c.pose;
 const yaw=h*Math.PI/180-Math.PI;
 // Keyboard driver anticipates the rack winding down after key release.
 let predicted=Math.atan2(Math.sin(yaw),Math.cos(yaw));
 for(let r=Math.abs(truck.c.steer)-2.1;r>0;r-=2.1)
  predicted+=Math.sign(truck.c.steer)*Math.tan(r*Math.PI/180)*truck.c.v/(60*truck.c.def.wheelbase);
 const error=(y/1000-96)*.18-predicted;
 drive(1,x>268000&&Math.abs(error)>.00042?Math.sign(error):0);phases.add(jump.pose!.phase);
 // The only other rig in this fixture remains west of the entire landing zone.
 assert(game.units[1].c.pose.x<100000);
 const roofMask=shed.bays.reduce((m,b)=>b.start<0&&!b.removed?m|(1<<b.id):m,0);
 trace.push({...jump.pose!,roofMask,occupied:jump.occupied});
 assert(!game.match.log.length);
}
if(process.env.ROW_SITE_TRACE)console.log(JSON.stringify({approachTape,tape}));
if(process.env.ROW_DRIVER_TRACE)console.log(JSON.stringify(trace));
assert.deepEqual([...phases],["ground","ramp","air","roof","fall"]);
assert.equal(jump.pose!.phase,"ground");
assert(truck.c.pose.x<201000&&truck.c.pose.x>196000);
const audit=auditApproach(trace,{source:"measured-host"});
assert.equal(audit.coverage,"observed-crossings");
assert(Math.abs(audit.toe!.speedMps!-8.96)<.001);
assert(Math.abs(audit.lip!.offsetM!)<.02);
const bearing=audit.events.find(e=>e.kind==="geometric-bearing");
assert(bearing);
assert.equal(audit.firstFailure?.kind,"partial-contact");
assert(audit.firstFailure!.tickTime!>bearing.tickTime!&&audit.firstFailure!.east!<218.5);
if(process.env.ROW_AUDIT)console.log(JSON.stringify(audit.events));
console.log("Normal spawn to shed and back to ground",game.match.tick);
