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
 function drive(throttle=0,steer=0){
  const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
  jump.step([{throttle,steer},{}]);row.step(game,start,speeds);shed.step(game,start,speeds);
 }
 return {drive,game,jump,truck,shed,row};
}

function start(offset=0){
 const r=run();
 Object.assign(r.truck.c.pose,{x:332000,y:96000+offset,h:180});
 return r;
}
const off=start(540);
for(let i=0;i<420;i++)off.drive(1);
assert.equal(off.truck.c.steer,0);
assert.equal(off.truck.c.pose.y,96540);
function ride(direction:number){
 const {drive,jump,truck}=start();
 let ramp=0,heading:number|undefined;
 for(let i=0;i<950;i++){
  const phase=jump.pose?.phase;
  if(phase==="ramp")ramp++;
  if(phase==="air"){
   heading??=jump.pose!.heading;
   assert.equal(jump.pose!.heading,heading);
  }
  if(phase==="roof"&&truck.c.v===0){
   assert(heading!==undefined);
   return jump.pose!.north;
  }
  drive(phase==="roof"?-1:1,phase==="air"?direction:ramp>10&&ramp<=12?direction:0);
 }
 throw Error("no supported park "+JSON.stringify(jump.pose));
}
const left=ride(1),right=ride(-1);
assert(left<95.9&&right>96.1&&Math.abs(left+right-192)<1e-6);
const blocked=start(),p=blocked.game.units[1].c.pose;
Object.assign(p,{x:222000,y:104000,h:180});
assert(!blocked.jump.occupied);
Object.assign(p,{y:96000});
assert(blocked.jump.occupied);
for(let i=0;i<600&&!blocked.jump.witness;i++)blocked.drive(1);
assert.equal(blocked.jump.witness?.feature,"ramp:toe-occupied");
assert(!blocked.jump.active);
assert.match(blocked.jump.hint,/occupied/);
const slow=start();
slow.truck.c.pose.x=268120;
for(let i=0;i<100&&!slow.jump.witness;i++)slow.drive(1);
assert.equal(slow.jump.witness?.feature,"ramp:too-slow");
assert.equal(slow.jump.occupied,false);
const edge=start();
for(let i=0;i<700&&edge.jump.witness?.feature!=="ramp:edge";i++)edge.drive(1,edge.jump.active?1:0);
assert.equal(edge.jump.witness?.feature,"ramp:edge");
assert(!edge.jump.active&&edge.truck.c.v>0);
const miss=start();
for(let i=1;i<=1300;i++){
 miss.drive(i>495&&i<=550?-1:i>550?0:1);
 assert(Number.isFinite(miss.jump.pose!.up)&&miss.jump.pose!.up>=0);
}
assert(miss.jump.wrecked);
assert.equal(miss.shed.down,1);
assert(miss.shed.bays[3].settled);
assert.equal(miss.jump.pose!.phase,"held");
assert(miss.jump.pose!.up<2);
if(process.env.ROW_DRIVER_TRACE)console.log(JSON.stringify({partner:{...p},occupied:blocked.jump.occupied,witness:blocked.jump.witness,edge:edge.jump.witness}));
console.log("Manual roof parks, occupied strip and shoulder, short jump and collapse",left,right);
