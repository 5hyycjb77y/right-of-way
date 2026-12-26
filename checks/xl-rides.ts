// Nine rides on the big map: every mark is clear and off every start, every rig drives away from it, every working part runs out and back,
// the quick speeds are real, nothing is driven through, and the two-rig drive is exactly what it was.
import assert from "node:assert/strict";
import {practice,practiceTools,type Frame} from "../machines/free";
import {freeChoices,isYardRig} from "../machines/free-fleet";
import {quick} from "../machines/boost";
import {handling} from "../shared-driving/pace";
import {site,spawn,pose} from "../station9/site";
import {marks,wholeFleet,kmh} from "../station9/rides";
import {crewBoxes,posedVehicle} from "../mech/bodies";
import {stand} from "../spine/referee";
import {prefilterSweptObstacles} from "../spatial";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {mastTop} from "../machines/yard-tools";

const types=wholeFleet(["flatbed","pumper"]);
assert.equal(new Set(types).size,9);assert.equal(types.length,9);
assert.deepEqual(wholeFleet(["mixer","reach"]).slice(0,2),["mixer","reach"]);
const world=site(true,true,undefined,true,true,true);
const fresh=(t=types)=>spawn(practice(t,world,"quick",quick));
const clear=(u:any,others:any[],grow=0)=>{
 const v=posedVehicle(u.c),wide={...v,layers:v.layers.map((l:any)=>({...l,x:[l.x[0]-grow,l.x[1]+grow] as const,y:[l.y[0]-grow,l.y[1]+grow] as const}))},s=stand(u.c),seg=[{kind:"straight" as const,length:0}];
 return checkSweptPath({vehicle:wide,start:s,segments:seg,obstacles:prefilterSweptObstacles(wide,s,seg,[...world.obstacles,...others.flatMap(o=>crewBoxes(o.c))],60)}).state;
};
// Where other drives begin, in metres. Nobody should start inside a parked ride.
const starts=[[-345,-155],[-466.5,-155],[-471.55,-155],[-603.4,-141.1],[-473.5,-155],[500,-536],[500.7,-482],[73,46.9],[332,96],[270,96],[86,10],[187,58],[73,10],[87.5,18],[175,33],[185,42]];
{
 // Whatever pair is picked, the rest of the fleet has room.
 for(const pair of [["flatbed","pumper"],["ambulance","tender"],["mixer","telehandler"],["reach","hazmat"],["broom","flatbed"]] as const){
  const g=fresh(wholeFleet(pair));
  for(const u of g.units){
   assert.equal(clear(u,g.units.filter(o=>o!==u),u===g.units[0]||u===g.units[1]?0:1000),"clear",u.t+" mark");
   assert(pose(u).supported,u.t+" stands on nothing");
  }
  for(const u of g.units.slice(2))for(const [x,y] of starts)assert(Math.hypot(u.c.pose.x/1000-x,u.c.pose.y/1000-y)>12,`${u.t} is parked on the start at ${x}, ${y}`);
 }
}
const go=(g:ReturnType<typeof practice>,i:number,cmd:Frame[number])=>g.step(types.map((_,j)=>j===i?cmd:{}));
const rows:string[]=[];
for(const [i,t] of types.entries()){
 // Every part, all the way out and all the way back, where it is parked.
 const g=fresh(),u=g.units[i],tools=practiceTools(t),stowed=JSON.stringify(u.c.def.layers);
 assert(tools.length>=2,t);
 const run=(id:string,set:number)=>{go(g,i,{use:[id],set});let n=0;while(u.targets[id]!==undefined&&n++<900)go(g,i,{})};
 for(const id of tools){
  // The cot rolls out through the back doors, so those come first and go last.
  const first=id==="cot"?["doorL","doorR"]:[];first.forEach(k=>run(k,1));
  run(id,1);
  assert.equal(u.q[id],1,`${t} ${id}: ${u.notice}`);
  if(id==="lift")assert(Math.abs(u.c.mast-u.c.def.mast!.raisedTop)<1&&u.c.mast===mastTop(u.c,u.q));
  if(id==="wide")assert.notEqual(JSON.stringify(u.c.def.layers),stowed,t+" wings take no room");
  assert.equal(clear(u,g.units.filter(o=>o!==u)),"clear",`${t} ${id} went into something`);
  run(id,0);first.forEach(k=>run(k,0));
  assert.equal(u.q[id]||0,0,`${t} ${id} did not come back: ${u.notice}`);
 }
 assert.equal(JSON.stringify(u.c.def.layers),stowed,t+" did not go back to its own size");
 assert.equal(u.c.def.maxSpeed,quick[t].top*1000,t+" lost its speed");
 // Off its mark, and nobody else moves.
 const from={...u.c.pose},rest=g.units.map(v=>JSON.stringify(v.c.pose));
 for(let k=0;k<90;k++)go(g,i,{throttle:1});
 const d=Math.hypot(u.c.pose.x-from.x,u.c.pose.y-from.y)/1000;
 assert(d>4,`${t} could not leave its mark: ${u.notice}`);
 g.units.forEach((v,j)=>{if(j!==i)assert.equal(JSON.stringify(v.c.pose),rest[j],v.t+" moved by itself")});
 rows.push(`${String(i+1)} ${t.padEnd(12)} ${tools.length} parts  ${d.toFixed(0)} m in 1.5 s`);
}
// Flat out on open ground: top speed, time to 100, and a turn that a truck could hold.
const flat={obstacles:[] as any[]};
for(const t of types){
 const g=practice([t,"broom"],flat as any,"quick",quick),u=g.units[0];g.units[1].c.pose.y=9e6;
 let to100=0,n=0;
 while(n<1500){g.step([{throttle:1},{}]);n++;if(!to100&&u.c.v>=27778)to100=n/60}
 const top=u.c.v/1000;
 assert(Math.abs(top-quick[t].top*handling.speedScale)<.6,`${t} tops out at ${top}`);
 const h=u.c.pose.h;g.step([{throttle:1,steer:1},{}]);let most=0,was=u.c.pose.h;
 for(let k=0;k<240;k++){g.step([{throttle:1,steer:1},{}]);const w=(u.c.pose.h-was)*Math.PI/180*60;was=u.c.pose.h;most=Math.max(most,Math.abs(w*u.c.v/1000)/9.81)}
 assert(u.c.pose.h!==h,t+" cannot turn at speed");assert(most<3.2,`${t} corners at ${most.toFixed(1)} g`);
 let stop=0;while(u.c.v>0&&stop<1200){g.step([{throttle:-1},{}]);stop++}
 assert(stop<200,`${t} takes ${(stop/60).toFixed(1)} s to stop`);
 rows.push(`${t.padEnd(12)} ${Math.round(top*3.6)} km/h${to100?`, 100 in ${to100.toFixed(1)} s`:""}, stops in ${(stop/60).toFixed(1)} s, ${most.toFixed(1)} g`);
 assert.equal(kmh(t),Math.round(top*3.6/5)*5,t+" list says another speed");
}
const tops=types.map(t=>quick[t].top);
assert.equal(types[tops.indexOf(Math.max(...tops))],"ambulance");assert(Math.max(...tops)>1.8*tops.sort((a,b)=>b-a)[1],"the ambulance is not a rocket");
// At full speed nothing is stepped over: a thin wall, straight on and on a skew.
for(const skew of [0,35]){
 const wall={kind:"box",id:"Thin wall",x:[299950,300000],y:[-200000,200000],z:[0,3000],rotDeg:skew},w={obstacles:[wall]} as any;
 const g=practice(["ambulance","broom"],w,"quick",quick),u=g.units[0];g.units[1].c.pose.y=9e6;Object.assign(u.c.pose,{x:0,y:0,h:0});
 for(let k=0;k<900;k++)g.step([{throttle:1},{}]);
 assert(u.c.pose.x<299950,"the ambulance went through a wall");assert(/Thin wall/.test(u.notice+"")||u.c.v===0);
}
// From where the ambulance waits, foot down and no steering, there is a clear kilometre.
{
 const g=fresh(),i=types.indexOf("ambulance"),u=g.units[i],x=u.c.pose.x;let top=0;
 for(let k=0;k<1200;k++){go(g,i,{throttle:1});top=Math.max(top,u.c.v);if(k>5&&!u.c.v)break}
 const far=Math.abs(u.c.pose.x-x)/1000;assert(far>1000&&top>69000,`only ${far.toFixed(0)} m, ${u.notice}`);
 rows.push(`ambulance down the long straight: ${far.toFixed(0)} m, ${Math.round(top*.0036)} km/h`);
}
// A boom does not go up through a roof, and it stops where it touches.
for(const t of ["telehandler","reach"] as const){
 const roof={kind:"box",id:"Low roof",x:[-50000,50000],y:[-50000,50000],z:[0,0]},g=practice([t,"broom"],{obstacles:[roof]} as any,"quick",quick),u=g.units[0],m=u.c.def.mast!,low=Math.max(...u.c.def.layers.map(l=>l.z[1])),half=low+(m.raisedTop-m.loweredTop)/2;
 roof.z=[half,half+200];g.units[1].c.pose.y=9e6;Object.assign(u.c.pose,{x:0,y:0,h:0});
 g.step([{use:["lift"],set:1},{}]);for(let k=0;k<600;k++)g.step([{},{}]);
 rows.push(`${t} boom ${m.loweredTop} to ${m.raisedTop} mm, roof at ${half}, held at ${Math.round(u.c.mast)}`);
 assert((u.q.lift||0)<1,t+" boom went through the roof");assert.match(u.notice,/Boom held/);const tip=Math.max(...posedVehicle(u.c).layers.map(l=>l.z[1]));assert(tip<=half+.5&&tip>half-60,`${t} stopped at ${tip} under ${half}`);
}
// Two rigs, no boost: the same ticks as ever.
{
 const a=practice(["ambulance","pumper"],{obstacles:[]} as any),b=practice(["ambulance","pumper"],{obstacles:[]} as any,"quick",{});
 for(let k=0;k<300;k++){const f=[{throttle:1,steer:Math.sin(k/40)},{throttle:.7,steer:-.3}];a.step(f);b.step(f)}
 assert.equal(a.hash(),b.hash());assert(a.units[0].c.def.maxSpeed<20000);
}
assert(freeChoices.every(c=>marks[c.type]&&(isYardRig(c.type)||true)));
// Nine rigs on the real map, one of them driving: what a tick costs.
{
 const g=fresh(),t0=performance.now();for(let k=0;k<600;k++)go(g,0,{throttle:1,steer:k%200<100?.3:-.3});
 rows.push(`600 ticks with nine rides: ${((performance.now()-t0)/600).toFixed(2)} ms a tick`);
}
console.log(rows.join("\n")+"\nxl-rides: ok");
