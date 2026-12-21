import assert from "node:assert/strict";
import {site,spawn} from "../station9/site";
import {ImpactRow} from "../station9/impact";
import {SalvageDrive} from "../station9/salvage-drive";
import {practice} from "../machines/free";
function run(x=73,y=10,heading=0,partner=false){
 const world=site(),row=new ImpactRow(world),shed=new SalvageDrive(world);
 const game=spawn(practice(["flatbed","pumper"],world));
 const [truck,pumper]=game.units;
 Object.assign(truck.c.pose,{x:x*1000,y:y*1000,h:heading});
 if(partner)Object.assign(pumper.c.pose,{x:234000,y:82000});
 const tape:number[][]=[];
 function drive(throttle=0,steer=0){
  const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
  game.step([{throttle,steer},{}]);row.step(game,start,speeds);shed.step(game,start,speeds);
  const last=tape.at(-1);
  if(last&&last[1]===throttle&&last[2]===steer)last[0]++;
  else tape.push([1,throttle,steer]);
 }
 return {drive,game,truck,shed,row,tape};
}
const {drive,game,truck,shed,row,tape}=run();
for(const [x,y,v] of [[144,10,14000],[158,10,6700],[165,17,6700],[165,37,8000],[165,50,6700],[172,58,6700],[194,58,8300],[208,58,6800],[216,66,6800],[216,82,12000]]){
 let reached=false;
 for(let i=0;i<700;i++){
  const p=truck.c.pose,dx=x-p.x/1000,dy=y-p.y/1000;
  if(Math.hypot(dx,dy)<3.6){reached=true;break}
  const angle=Math.atan2(dy,dx)-p.h*Math.PI/180;
  drive(truck.c.v<v?1:0,Math.sign(Math.sin(angle))*Number(Math.abs(Math.sin(angle))>.045));
 }
 assert(reached,JSON.stringify([x,y,truck.c.pose,game.match.log[0]]));
}
assert.equal(game.match.log.length,0);
for(let i=0;i<100&&!shed.down;i++)drive(1);
console.log("Contact",game.match.tick,truck.c.pose,game.match.log.at(-1)?.call?.text);
assert.equal(shed.down,1);
if(process.env.ROW_SITE_TRACE)console.log(JSON.stringify(tape));
for(let i=0;i<190;i++)drive();
assert.equal(row.hits,0);assert.equal(shed.down,2);
assert(shed.bays[0].settled&&shed.bays[1].settled);
assert(shed.blocked(216,92.7));
for(let i=0;i<150;i++)drive(-1);
assert(truck.c.pose.y<82000,"reverse out of rubble");
for(const r of [run(216,84,90),run(216,55,90,true),run(216,120,-90),run(242,55,90)]){
 for(let i=0;i<360;i++)r.drive(1);
 assert.equal(r.shed.down,0);
}
const tied=run(226,55,90);
for(let i=0;i<300;i++)tied.drive(1);
assert(tied.shed.bays[2].removed&&tied.shed.down===0);
console.log("Station 9 drive, cascade, reverse, slow hit, occupied site, rear, miss and tie passed");
