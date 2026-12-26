// zsh checks/run.sh astra-climb [attempts-per-route] [seed]
import assert from "node:assert/strict";
import {Climb,Hoist,fitsLip,hoist,kit,landingAt,onDeck,routes,speed,
 type Controls,type Pose,type Route,type Stops} from "../station9/climb";
import {floorAt,footing,tread,type Foot} from "../station9/footing";
import {site,yard} from "../station9/site";
import {Bowl} from "../station9/bowl";
import {gate} from "../station9/build-day-gate";
import {Roll,push} from "../station9/roll";
import {Gait} from "../station9/gait";
import {blocksRig} from "../station9/cabs";
import {createUnit} from "../machines/free";

site();
const {abs,hypot,cos,sin,PI}=Math;
const count=Number(process.argv[2]??1000),startSeed=Number(process.argv[3]??85751);
assert(Number.isSafeInteger(count)&&count>0&&Number.isSafeInteger(startSeed));
let seed=startSeed;
const rand=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
const clear:Stops=()=>false;
const trucks=[createUnit("flatbed",0)],stops:Stops=p=>blocksRig(trucks,p);
function park(p:Foot,velocity=0){
 Object.assign(trucks[0].c.pose,{x:Math.round(p.x*1000),y:Math.round(p.y*1000),h:0});
 trucks[0].c.v=velocity;
 assert(stops(p),"test rig missed");
}
const [mast,lift]=routes;
assert.equal(routes.length,20);assert.equal(new Set(routes.map(r=>r.id)).size,20);
assert.equal(routes.filter(r=>r.kind==="stairs").length,5);
assert.equal(routes.filter(r=>r.id.startsWith("batch-silos-")).length,3);
assert.deepEqual(yard.machines.find(m=>m.id==="T07")!.solids,[[-229,155,-219,165]]);
assert.equal(mast.top.z,57);assert.equal(mast.decks.length,8);
assert.equal(lift.top.z,57);assert.equal(hoist.height/kit["hoist-mast"].size[2],38);
assert.equal(kit.ladder.pitch,.3);assert.equal(kit["hoist-car"].floor,hoist.pit);
assert.equal(push.lip,.013);assert(fitsLip(0,.013)&&!fitsLip(0,.01301));
assert.equal(floorAt(hoist.x,hoist.y-1.2),new Hoist().modelZ+.15);
const roll=new Roll();
function good(p:Pose,wheels:boolean,blocked:Stops){
 const {pos:q,heading:h}=p;
 assert.equal(q.z,floorAt(q.x,q.y),"illegal floor");assert(!blocked(q));
 if(wheels)assert(roll.fits(q,h,footing,blocked),"caster, rim or footplate blocked");
 assert(Array.from({length:8},(_,i)=>i*PI/4).some(a=>tread(q,.1*cos(a),.1*sin(a),null,blocked)),"no step away");
}
for(const r of routes){
 assert.equal(floorAt(r.foot.x,r.foot.y),r.foot.z,r.id+" entrance");
 assert(r.path.every((p,i)=>!i||p.distance>r.path[i-1].distance));
 assert.equal(r.rungs.length>0,r.kind==="ladder");
 assert(r.top.deck&&onDeck(r.top.deck,r.top));
 if(r.top.deck.hole)assert(!onDeck(r.top.deck,r.path.at(-2)!),"standing on a ladder hole");
 park(r.foot);
 assert.equal(new Climb(stops).step(r.foot,0,r===lift,{grab:true}),null,r.id+" parked truck");
 if(r!==lift)assert.equal(new Climb(clear).step(r.foot,0,true,{grab:true}),null,"chair on stairs or ladder");
}
// Command both gates, including mid-travel opening attempts and reversals.
{
 const c=new Hoist();
 const tick=(cmd:Parameters<Hoist["tick"]>[0])=>{
  const was=c.floor,open=c.gateA+c.gateB;
  c.tick(cmd);
  if(was!==c.floor)assert(!open&&!c.gateA&&!c.gateB);
  if(c.gateA)assert.equal(c.floor,0);
  if(c.gateB)assert.equal(c.floor,57);
 };
 for(let i=0;i<60;i++)tick("gateA");
 assert.equal(c.gateA,2);tick("up");assert.equal(c.floor,0);
 for(let i=0;i<500;i++)tick("up");
 assert(c.floor>0&&c.floor<57);
 for(let i=0;i<80;i++)tick(i%2?"gateA":"gateB");
 assert.equal(c.gateA+c.gateB,0);
 for(let i=0;i<500;i++)tick("up");
 for(let i=0;i<60;i++)tick("gateB");
 assert.equal(c.gateB,2);tick("down");assert.equal(c.floor,57);
 for(let i=0;i<900;i++)tick("down");assert.equal(c.floor,0);
}
for(const [x,y] of [[-224,160],[0,-600],[0,500],[700,200],[107,16.6],[214,-163],[70,50],[NaN,0]]){
 assert.equal(landingAt(x,y,0,false,clear),null);
}
assert.equal(landingAt(99,10,0,true,()=>true),null,"all water or blocked");
assert.equal(landingAt(99,10,0,false,p=>p.y>11.9),null,"starboard wing in a wet cell");
assert.equal(landingAt(-224,154,0,false,clear),null,"wing over the mast plinth");
park({x:99,y:10,z:0},9000);
assert.equal(landingAt(99,10,0,true,stops),null,"moving truck");

// Exercise the exact walk-mode input call and return to ordinary ground motion.
function fromCrane(wheels:boolean,divert=false,turnAt=-1,turnTicks=0){
 const r=wheels?lift:mast;
 let pos:Foot=r.foot,heading=PI/2,late:Foot|undefined;
 park({x:-80,y:-100,z:0});
 const climb=new Climb(stops),keys=new Set(["c"]),gait=new Gait(),rolling=new Roll();
 const tick=()=>{
  const ride=climb.keys(pos,heading,wheels,keys,gait.air);
  assert(ride);({pos,heading}=ride);gait.stop();rolling.stop();
 };
 tick();keys.clear();keys.add("w");
 for(let i=0;i<3000&&climb.progress<1;i++)tick();
 assert.equal(climb.progress,1);
 keys.clear();keys.add("t");tick();keys.clear();
 assert.equal(climb.phase,"wing");
 for(let i=0;i<3500&&climb.phase==="wing";i++){
  if(divert&&climb.target&&pos.z<.08&&!late){
   late=climb.target;park(late,6000);
  }
  const old=pos;
  if(i>=turnAt&&i<turnAt+turnTicks)keys.add("d");else keys.delete("d");
  tick();
  assert(hypot(pos.x-old.x,pos.y-old.y)<=speed.wing/60+1e-7,"teleport");
 }
 assert.equal(climb.phase,"ground");
 assert.equal(climb.keys(pos,heading,wheels,keys,gait.air),null);
 good({pos,heading},wheels,stops);
 const gap=hypot(pos.x-gate.x,pos.y-gate.y);
 if(turnTicks)assert(abs(pos.y)>4.5+hypot(2.1,.9),"North Road ditch under a wingtip");
 if(divert){assert(late&&hypot(pos.x-late.x,pos.y-late.y)>1);assert(stops(late))}
 else if(!turnTicks)assert(gap<gate.reach,"missed Build Day");
 return gap.toFixed(2);
}
console.log("Build Day distance in m, ladder / chair",fromCrane(false),fromCrane(true));
console.log("Late truck diverted both, distances",fromCrane(false,true),fromCrane(true,true));

// A blocked descent must wait above ground, then complete when the truck leaves.
{
 let blocked=false;
 const climb=new Climb(p=>blocked&&stops(p));
 let p=climb.step(mast.foot,0,false,{grab:true})!;
 const go=(input:Controls)=>p=climb.step(p.pos,p.heading,false,input)!;
 for(let i=0;i<700&&climb.phase!=="deck";i++)go({travel:1,rest:i===1});
 assert.equal(climb.phase,"deck");
 const deck=p.pos;
 for(let i=0;i<20;i++)go({travel:1});
 assert.deepEqual(p.pos,deck);go({});
 park(mast.foot);blocked=true;
 for(let i=0;i<500;i++)go({travel:-1});
 assert.equal(climb.notice,"Entrance blocked");assert(climb.progress>0);
 blocked=false;
 for(let i=0;i<500&&climb.current;i++)go({travel:-1});
 assert.equal(climb.phase,"ground");good(p,false,clear);
}
// A truck arrives at gate A while Sam descends. Reversing is still possible.
{
 let blocked=false;
 const climb=new Climb(p=>blocked&&stops(p));
 let q=climb.step(lift.foot,PI/2,true,{grab:true})!;
 const go=(travel:number)=>q=climb.step(q.pos,q.heading,true,{travel})!;
 for(let i=0;i<1400&&climb.progress<1;i++)go(1);
 assert.equal(climb.progress,1);park(lift.foot);blocked=true;
 for(let i=0;i<1300;i++)go(-1);
 assert(climb.car.floor>=4&&climb.car.floor<4.1&&climb.notice.includes("blocked"));
 for(let i=0;i<1300&&climb.progress<1;i++)go(1);
 assert.equal(climb.progress,1);
 blocked=false;
 for(let i=0;i<1400&&climb.current;i++)go(-1);
 good(q,true,clear);assert.equal(climb.phase,"ground");
}
console.log("Interlocks, blocked entrances and descent, lip, wet and moving-truck refusals passed");

// A single tick of right steer used to put the chair in the ditch.
for(const [l,r] of [[-96,-36],[18,68],[78,132]]){
 const margin=hypot(2.1,.9);
 for(const x of [l-margin,l,(l+r)/2,r,r+margin])for(const y of [-4.5-margin,0,4.5+margin]){
  assert.equal(landingAt(x,y,0,true,clear),null);
 }
}
fromCrane(true,false,0,1);fromCrane(true,false,630,2);fromCrane(false,false,385,2);
console.log("Both wings clear of the three North Road banks, including one tick of right steer");

// A new obstruction at the far end or centre of the car blocks the lift
// but Sam can back through the open gate if the exit strip is clear.
for(const k of [40,41,65,70,125,128,145]){
 let jam=false;
 const block:Stops=p=>jam&&(k===65?stops(p):abs(p.y-hoist.y)<.15);
 const climb=new Climb(block);
 let q=climb.step(lift.foot,PI/2,true,{grab:true})!;
 for(let i=0;i<k;i++)q=climb.step(q.pos,q.heading,true,{travel:1})!;
 if(k===65){
  park({x:hoist.x,y:hoist.y+2.1,z:0});
  assert(stops({x:hoist.x,y:hoist.y+1.2,z:0})&&!stops(q.pos)&&!stops(lift.foot));
 }
 jam=true;
 for(let i=0;i<180&&climb.current;i++){
  const y=q.pos.y;
  q=climb.step(q.pos,q.heading,true,{travel:-1})!;
  assert.equal(climb.car.floor,0);
  if(q.pos.y!==y)assert.equal(climb.car.gateA,2);
  assert(y-q.pos.y<=push.easy/60+1e-7&&q.pos.y<=y);
 }
 assert.equal(climb.phase,"ground","pinned in car at "+k);
 good(q,true,block);
}
console.log("Seven interrupted boarding attempts backed out safely through gate A");

// Five ticks of left steer from the relocated farm reach the active excavation.
// Every candidate within 36 m of the projected touchdown is unsuitable.
{
 site(false,false,new Bowl());
 const r=routes.find(t=>t.id==="loop-farm--1--154")!,climb=new Climb(clear);
 let q=climb.step(r.foot,0,false,{grab:true})!;
 for(let i=0;i<1800&&climb.progress<1;i++)q=climb.step(q.pos,q.heading,false,{travel:1})!;
 assert.equal(climb.progress,1);
 q=climb.step(q.pos,q.heading,false,{wing:true})!;
 let shift=0;
 for(let i=0;i<2600&&climb.phase==="wing";i++){
  const {pos,heading}=q;
  q=climb.step(pos,heading,false,{side:i<5?1:0})!;
  assert(hypot(pos.x-q.pos.x,pos.y-q.pos.y)<=speed.wing/60+1e-7);
  if(!shift&&climb.target){
   const d=pos.z*speed.wing/speed.sink;
   shift=hypot(climb.target.x-pos.x-d*cos(heading),climb.target.y-pos.y-d*sin(heading));
  }
 }
 assert.equal(climb.phase,"ground");assert(shift>36);good(q,false,clear);
 console.log("Active bowl diversion",shift.toFixed(2),"m beyond projected landing point");
 site();
}

const up={travel:1},down={travel:-1};
let ticks=0,flights=0,returns=0,maxTicks=0;
function circuit(r:Route,n:number){
 const wheels=r===lift,climb=new Climb(clear);
 const h=rand()*2*PI,angle=rand()*2*PI,rad=.38*Math.sqrt(rand());
 const x=r.foot.x+rad*cos(angle),y=r.foot.y+rad*sin(angle),z=floorAt(x,y);
 assert(z!==null);
 let p=climb.step({x,y,z},h,wheels,{grab:true})!;
 assert(p&&climb.current===r,"missed entrance");let t=0;
 const go=(input:Controls)=>{
  if(++t>6500)throw Error("no exit in "+r.id+" #"+n+" seed "+seed);
  const old=p.pos,car=climb.car.floor;
  p=climb.step(old,p.heading,wheels,input)!;
  if(!p||!Number.isFinite(p.pos.x+p.pos.y+p.pos.z))throw Error("lost "+r.id+" #"+n);
  if(wheels&&car!==climb.car.floor&&(climb.car.gateA||climb.car.gateB))throw Error("open gate in motion");
 };
 const pause=.18+rand()*.58;
 while(climb.progress<pause)go(up);
 const rest=p.pos;
 for(let j=0,k=5+rand()*100;j<k;j++)go({wing:true});
 assert.deepEqual(p.pos,rest,"mid-air launch or drift");
 for(let j=0,k=rand()*14;j<k;j++)go(down);
 while(climb.progress<1)go(up);
 assert.equal(climb.phase,"deck");assert(onDeck(r.top.deck!,p.pos));
 const side=rand()<.5?-1:1;
 for(let j=0,k=rand()*45;j<k;j++)go({side});
 assert(onDeck(r.top.deck!,p.pos,wheels ? .72 : .24),"left the rail");
 if(n%2){
  go({wing:true});assert.equal(climb.phase,"wing");
  let steer=0;
  while(climb.phase==="wing"){
   if(t%67===0)steer=rand()*2-1;
   go({side:steer});
  }
  flights++;
 }else{
  while(climb.current)go(down);
  assert.equal(p.pos.x,r.foot.x);assert.equal(p.pos.y,r.foot.y);returns++;
 }
 assert.equal(climb.phase,"ground");good(p,wheels,clear);
 ticks+=t;maxTicks=Math.max(maxTicks,t);
}
console.log("seed",startSeed,"attempts per route",count);
for(const r of routes){
 for(let i=0;i<count;i++)circuit(r,i);
 console.log(r.id,r.kind,r.rungs.length,"rungs",r.decks.length,"decks",count,"legal exits");
}
console.log("PASS",routes.length,"routes",returns,"descents",flights,"glides",ticks,"ticks",maxTicks,"longest circuit");
