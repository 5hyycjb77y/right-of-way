import assert from "node:assert/strict";
import {Vector3,Quaternion} from "three";
import {yard,ground,site} from "../station9/site";
import {salvageSite as s} from "../station9/salvage-site";
import {freight,ImpactRow} from "../station9/impact";
import {edges,segment,xl} from "../works-xl/track";
import type {Rect} from "../works-xl/machine";
import {data} from "../modes/demo-day/catalog";
import {pieces,bayX,bayZ,frames} from "../modes/demo-day/shed";
import {pose} from "../modes/demo-day/clip";
import {createSalvage} from "../station9/salvage";
import {practice} from "../machines/free";

function separate([l,b,r,t]:Rect,[x,y,u,v]:Rect){
 return r<=x||l>=u||t<=y||b>=v;
}
for(const rect of [s.pad,...s.links]){
 for(const m of yard.machines)for(const box of [m.area,...(m.solids??[]),...(m.barrier?[m.barrier]:[])])
  assert(separate(rect,box),m.id+" work envelope");
 for(const id in edges){
  const p=segment(id,edges[id].a),w=p.width/2+1,u=p.x+p.dx*p.len,v=p.y+p.dy*p.len;
  assert(separate(rect,[Math.min(u,p.x)-w,Math.min(v,p.y)-w,Math.max(u,p.x)+w,Math.max(v,p.y)+w]),id);
 }
 for(const district of xl.districts){
  const {x,y}=district.boundsM;
  assert(separate(rect,[x[0],y[0],x[1],y[1]]),district.zoneId);
 }
 assert(separate(rect,[freight.x-14,freight.y-46,freight.x+14,freight.y+56]));
 for(let x=rect[0];x<=rect[2];x++)for(let y=rect[1];y<=rect[3];y++)
  assert.equal(ground.heightM(x,y)??0,0);
}
const bounds=[Infinity,Infinity,-Infinity,-Infinity];
for(let v=0;v<data.clips.length;v++)for(let i=0;i<frames;i++)for(const p of pieces){
 const f=pose(v,i*2,p.part),q=new Quaternion().fromArray(f.q);
 for(const dx of [-1,1])for(const dy of [-1,1])for(const dz of [-1,1]){
  const corner=new Vector3(dx*p.w/2,dy*p.h/2,dz*p.d/2).applyQuaternion(q);
  const x=s.east+bayX(p.bay)-bayX(0)+f.x+corner.x,y=s.north-(bayZ(p.bay)-bayZ(0)+f.z+corner.z);
  bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);
  bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);
 }
}
console.log("Baked extents",bounds,"variants",data.clips.length,"frames",frames);
assert(bounds.every((n,i)=>i<2?n>s.drop[i]:n<s.drop[i]));
// Include the rubble allowance as well as the visible geometry.
for(const seed of [0,1,2,3,5308]){
 const sim=createSalvage(seed);
 for(let t=0;t<=2*frames;t++){
  if(t)sim.step(t===1?[0,1,2,3].flatMap(bay=>[1,2,3].map(part=>({bay,part,owner:0}))):[]);
  for(const b of sim.bounds()){
   assert(s.east+b.minX>=s.drop[0]&&s.east+b.maxX<=s.drop[2]);
   assert(s.north-b.maxZ>=s.drop[1]&&s.north-b.minZ<=s.drop[3]);
  }
 }
}
const world=site(),row=new ImpactRow(world);
world.obstacles.push({kind:"box",id:"Reserved shed envelope",x:[s.drop[0]*1000,s.drop[2]*1000],y:[s.drop[1]*1000,s.drop[3]*1000],z:[0,12000]});
const game=practice(["flatbed","pumper"],world);
const [truck,pumper]=game.units;
Object.assign(truck.c.pose,{x:175000,y:33000,h:90});
Object.assign(pumper.c.pose,{x:186000,y:42000,h:90});
function drive(throttle:number,steer=0){
 const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
 game.step([{throttle,steer},{}]);row.step(game,start,speeds);
}
for(let i=0;i<700;i++)drive(i<260?1:0);
assert.equal(row.hits,5);assert(!row.falling);
// Run the bypass as one drive, with a real steering rack and no pose resets mid-loop.
Object.assign(truck.c.pose,{x:175000,y:58000,h:0});truck.c.v=0;
const start=game.match.log.length;
const trace:number[][]=[];
for(const [x,y] of [[193,58],[222,58],[237,59],[243,66],[243,90],[243,108],[238,116],[222,116],[208,116],[192,116],[184,116]]){
 let reached=false;
 for(let i=0;i<520;i++){
  const p=truck.c.pose,dx=x-p.x/1000,dy=y-p.y/1000;
  if(Math.hypot(dx,dy)<3.8){reached=true;break}
  const angle=Math.atan2(dy,dx)-p.h*Math.PI/180;
  drive(truck.c.v<6500?1:0,Math.sign(Math.sin(angle))*Number(Math.abs(Math.sin(angle))>.045));
  const east=p.x/1000,north=p.y/1000;
  assert([s.pad,...s.links,[161,24,189,126]].some(([l,b,r,t])=>east>=l&&east<=r&&north>=b&&north<=t),"rear axle left apron");
  if(game.match.tick%5===0)trace.push([east,north,p.h]);
 }
 assert(reached,JSON.stringify([x,y,truck.c.pose,game.match.log[start]]));
}
assert.equal(game.match.log.length,start);
console.log("Flatbed completed both links and east bypass with freight down and shed zone blocked");
if(process.env.ROW_SITE_TRACE)console.log(JSON.stringify(trace));
