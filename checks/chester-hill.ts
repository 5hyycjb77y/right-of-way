import assert from "node:assert/strict";
import {site,pose} from "../station9/site";
import {chesterRoad,inside,hillHeight,grade} from "../station9/inlet";
import {floorAt,footing} from "../station9/footing";
import {practice} from "../machines/free";

const path=[[500,-410],[500,-432],...chesterRoad.map(([x,n])=>[x,n])];
const loop=Array.from({length:19},(_,i)=>[140-16*Math.cos(i*Math.PI/18),-584-16*Math.sin(i*Math.PI/18)]);
const back=[[156,-566],[153,-553],[153,-545],[159,-538],[170,-533],...path.slice(0,path.length-30).reverse().filter(([x])=>x>174)];
const route=[...path,...loop,...back];
let foot={x:500,y:-410,z:0},samples=0;
for(let i=1;i<route.length;i++){
 const [x,y]=route[i-1],[a,b]=route[i],count=Math.ceil(Math.hypot(a-x,b-y)/.12);
 for(let k=1;k<=count;k++){
  const p={x:x+(a-x)*k/count,y:y+(b-y)*k/count};
  const z=footing(p,foot);
  assert.ok(z!==null,JSON.stringify({foot,p}));assert.equal(z,floorAt(p.x,p.y));
  foot={...p,z};samples++;
 }
}
assert.equal(floorAt(140,-590),17.4);
assert.equal(floorAt(500,-560),null);
assert.equal(inside(430,-470.5,.24),false);
assert.equal(inside(455,-470.5,.24),true);
for(let x=70;x<465;x+=8)for(let y=-690;y< -432;y+=8)
 assert.ok(Math.abs(hillHeight(x,y)-grade(x,y).height)<1e-8);
let maxGrade=0;
for(let i=1;i<chesterRoad.length;i++){
 const [x,y]=chesterRoad[i],[a,b]=chesterRoad[i-1];
 maxGrade=Math.max(maxGrade,Math.abs(hillHeight(x,y)-hillHeight(a,b))/Math.hypot(x-a,y-b));
}
assert.ok(maxGrade<=.08,String(maxGrade));
console.log("Walking samples",samples,"road segment peak",maxGrade);
const world=site(true),game=practice(["flatbed","pumper"],world),truck=game.units[0];
Object.assign(truck.c.pose,{x:500000,y:-410000,h:-90});
Object.assign(game.units[1].c.pose,{x:87500,y:18000,h:90});
let high=0,roll=0,pitch=0,miss=0;
for(const pts of [path,[...loop,...back]]){
 let index=0;
 for(let t=0;t<11000;t++){
  const p=pose(truck),{x,y,h}=p,dist=([a,b]:number[])=>Math.hypot(x-a,y-b);
  assert.ok(p.supported,JSON.stringify(p));
  high=Math.max(high,p.z);roll=Math.max(roll,Math.abs(p.roll));pitch=Math.max(pitch,Math.abs(p.pitch));
  while(index+1<pts.length&&dist(pts[index+1])<=dist(pts[index]))index++;
  let j=index;while(j+1<pts.length&&dist(pts[j])<9)j++;
  const [a,b]=pts[j],e=Math.atan2(b-y,a-x)-h,d=Math.atan2(Math.sin(e),Math.cos(e));
  const stop=dist(pts.at(-1)!),speed=truck.c.v/1000;
  const aim=Math.min(9,Math.max(3,9-15*Math.abs(d)),Math.sqrt(Math.max(0,stop-2)*4));
  if(stop<4&&speed===0)break;
  const steer=Math.abs(d)<.015?0:Math.sign(d),throttle=speed<aim?1:0;
  game.step([{steer,throttle},{}]);
  if(!truck.c.v&&stop>=4)miss++;
  if(t===10999)throw Error(JSON.stringify({p,index,stop,miss,notice:truck.notice}));
 }
 console.log("Arrival",pose(truck),game.match.tick);
}
assert.ok(high>17&&high<19);assert.equal(miss,0);
assert.equal(game.match.log.length,0);
console.log({high,roll,pitch,miss});
