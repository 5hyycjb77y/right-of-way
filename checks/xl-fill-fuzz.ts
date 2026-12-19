import assert from "node:assert/strict";
import {buildStepFreeAccess} from "../works/access";
import {FilledContraction,FilledHeat,Yard} from "../works-xl/filled";
import {keyed} from "../works-xl/foot-pilot";
import type {Machine,Rect} from "../works-xl/machine";
import {Key,xl} from "../works-xl/track";

const safe={d17Trench:"off"};
const courses=[0,1,2,4].flatMap(index=>Array.from({length:index===2?8:index===4?1:2},(_,mask)=>({index,mask})));
type Foot={kind:"walker"|"chair";x:number;y:number};
const inside=({x,y}:{x:number;y:number},[l,b,r,t]:Rect)=>l<=x&&x<=r&&b<=y&&y<=t;
const intersects=([l,b,r,t]:Rect,[x,y,u,v]:Rect)=>l<u&&x<r&&b<v&&y<t;
const center=([x,y,u,v]:Rect)=>({x:(x+u)/2,y:(y+v)/2});
const moving=(m:Machine)=>!!(m.phase||m.move);

// Independent contact observer. A moving clock inside an occupied sweep is
// already a failure, even if the rendered mechanism would miss the actor.
function observe(yard:Yard,people:Foot[]){
 const pairs=people.flatMap(person=>yard.machines.filter(m=>moving(m)&&inside(person,m.area))
  .map(m=>({kind:person.kind,id:m.id,before:yard.clock(m.id)})));
 return ()=>pairs.filter(p=>yard.clock(p.id)!==p.before);
}

// Independently project each sampled low moving part onto the ground.
// A 2 m presence margin must cover the swept part plus a 0.75 m buffer.
function sweep(m:Machine){
 if(!m.move)return 0;
 const [l,b,r,t]=m.area;
 let samples=0;
 for(let tick=0;tick<4800;tick+=5)m.move((x,y,z,w,d,h,color,yaw=0,pitch=0)=>{
  assert([x,y,z,w,d,h,color,yaw,pitch].every(Number.isFinite),m.id+" invalid pose");
  const c=Math.abs(Math.cos(pitch)),s=Math.abs(Math.sin(pitch));
  if(z-(w*s+h*c)/2>2.5)return;
  const u=w*c+h*s,co=Math.abs(Math.cos(yaw)),si=Math.abs(Math.sin(yaw));
  const dx=(u*co+d*si)/2,dy=(u*si+d*co)/2;
  const outside=Math.max(l-x+dx,x+dx-r,b-y+dy,y+dy-t);
  assert(outside<=1.25,m.id+" moving part outside interlock at "+tick+" by "+outside);
  samples++;
 },tick);
 return samples;
}

function layout(yard:Yard){
 assert.equal(new Set(yard.machines.map(m=>m.id)).size,yard.machines.length);
 assert.equal(new Set(yard.sites.map(s=>s.id)).size,24);
 for(const s of xl.toySites){
  assert(!s.startsEnabled&&s.status==="not_proven","R1 drift");
  assert(yard.sites.some(site=>site.id===s.id&&site.startsEnabled));
  assert(yard.machines.some(m=>m.id===s.id&&moving(m)),s.id+" missing clocked machine");
 }
 // The original access report defines its width and both ends, including the
 // gallery beyond the ramp. Reject any solid, closed barrier or swept area.
 const {ramp,route}=buildStepFreeAccess().report,x=route.from.xMm/1000,w=ramp.clearWidthMm/2000;
 const access:Rect=[x-w,route.from.yMm/1000,x+w,route.to.yMm/1000];
 const lanes=new Map<string,Rect>();
 for(const {index,mask} of courses)for(const p of new FilledHeat(index,mask,safe).track.path){
  assert(p.dx===0||p.dy===0);
  const x=p.x+p.dx*p.len,y=p.y+p.dy*p.len;
  const u=p.dx?2.4:1.28,v=p.dy?2.4:1.28;
  lanes.set(p.id,[Math.min(x,p.x)-u,Math.min(y,p.y)-v,Math.max(x,p.x)+u,Math.max(y,p.y)+v]);
 }
 let solids=0,lowParts=0;
 for(const m of yard.machines){
  lowParts+=sweep(m);
  if(moving(m))assert(!intersects(m.area,access),m.id+" sweep over Forge access");
  if(m.barrier)assert(!intersects(m.barrier,access),m.id+" barrier over Forge access");
  for(const r of m.solids??[]){
   solids++;
   assert(!intersects(r,access),m.id+" solid over Forge access");
   const {x,y}=center(r);
   assert(yard.blocked(x,y),m.id+" missing fixed obstacle");
   for(const [id,lane] of lanes)assert(!intersects(r,lane),m.id+" obstructs "+id);
  }
 }
 assert(solids>0);
 return {access,solids,courseEdges:lanes.size,lowParts};
}

function interlocks(yard:Yard){
 const machines=yard.machines.filter(moving);
 let controls=0;
 for(const {id,area} of machines)for(const kind of ["chair","walker"] as const){
  const people=[{kind,...center(area)}];
  // Empty input is a positive control for the observer, intentionally
  // withholding presence from the interlock for one isolated test step.
  const control=observe(yard,people);
  yard.advance([]);
  assert(control().some(c=>c.id===id),id+" contact observer missed unguarded motion");
  const guarded=observe(yard,people);
  for(let i=0;i<30;i++)yard.advance(people);
  assert.deepEqual(guarded(),[]);
  assert(yard.held(id),id+" failed to hold for "+kind);
  const t=yard.clock(id);
  yard.advance([]);
  assert.equal(yard.clock(id),t+1,id+" failed to resume");
  controls++;
 }
 return controls;
}


// Force admission at a closure boundary regardless of where the lap starts.
// Present a vehicle inside the crossing, then test requests at its centre.
function barrier(m:Machine){
 const yard=new Yard(),{id,phase}=m,{x,y}=center(m.barrier!);
 assert(phase);
 let warning=0;
 while(yard.clock(id)<10000){
  const now=yard.phase(id);
  warning=now==="warning"?warning+1:0;
  if(now!=="closed"&&phase(yard.clock(id)+1)==="closed")break;
  yard.advance([]);
 }
 assert(yard.clock(id)<10000&&warning>=60,id+" no advance warning");
 const t=yard.clock(id);
 for(let i=0;i<30;i++)yard.advance([{x,y,kind:"machine"}]);
 assert.equal(yard.clock(id),t,id+" closed on an occupied crossing");
 assert(!yard.blocked(x,y),id+" blocked before closure");
 yard.advance([]);
 let closed=0;
 while(yard.phase(id)==="closed"&&closed<10000){
  assert(yard.blocked(x,y)&&!yard.drive(x,y,1,0)&&!yard.drive(x,y,0,1)&&!yard.walk(x,y),id+" admitted during closure");
  closed++;
  yard.advance([]);
 }
 assert(closed>0&&closed<1800&&!yard.blocked(x,y),id+" failed to reopen");
 assert((yard.drive(x,y,1,0)||yard.drive(x,y,0,1))&&yard.walk(x,y),id+" no passage after reopening");
 return {id,warning,closed};
}

function crossing(kind:Foot["kind"]){
 const h=new FilledHeat(0,0,safe,true);
 const p=h.track.path[0],person={kind,x:p.x+30*p.dx,y:p.y+30*p.dy};
 let closest=Infinity,stopped=false;
 for(let i=0;i<600;i++){
  h.step(0,[person]);
  for(const c of h.drivers){
   const q=h.pos(c),distance=Math.hypot(q.x-person.x,q.y-person.y);
   closest=Math.min(closest,distance);
   if(distance<6&&c.v===0)stopped=true;
  }
 }
 assert(closest>=3-1e-6&&stopped,kind+" crossing clearance "+closest);
 for(let i=0;i<300;i++)h.step();
 assert(h.drivers[0].s>30,kind+" crossing blocked after release");
 return closest;
}

// Exclude the staggered start, finished laps and deliberate scan stops.
// Limit every progress gap to 30 s per metre, including the freight crossing.
function watchdog(){
 const last=new Map<number,{s:number;tick:number;rail:boolean}>();
 let maxTicks=0,maxRailTicks=0;
 const stuck=new Set<number>();
 function check(i:number,tick:number,s:number,atRail=false){
  const prev=last.get(i);
  assert(Number.isFinite(s));
  if(!prev||s-prev.s>=1)last.set(i,{s,tick,rail:atRail});
  else{
   prev.rail||=atRail;
   const gap=tick-prev.tick;
   if(prev.rail)maxRailTicks=Math.max(maxRailTicks,gap);
   else maxTicks=Math.max(maxTicks,gap);
   if(gap>=1800)stuck.add(i);
  }
 }
 function report(){
  assert.equal(stuck.size,0,"stuck crews "+[...stuck].join(","));
  return {stuck:stuck.size,maxTicks,maxRailTicks};
 }
 return {check,report,park:(i:number)=>last.delete(i)};
}

function race(index:number,mask:number){
 const seed=0x584c+index*8+mask,game=new FilledHeat(index,mask,safe);
 const {yard,drivers}=game,machines=yard.machines.filter(moving);
 const dog=watchdog(),hits={walker:0,chair:0},probes={walker:0,chair:0};
 const rail=machines.find(m=>m.id==="T05")!.barrier!;
 const approach:Rect=[rail[0]-4,rail[1]-4,rail[2]+4,rail[3]+4];
 let people:Foot[]=[];
 assert.equal(drivers.length,8);
 while(!game.done&&game.tick<60000){
  const t=game.tick,block=Math.floor(t/150);
  if(t%150===0){
   const m=machines[keyed(seed,block)%machines.length];
   const [x,y,u,v]=m.area;
   const person:Foot={kind:block%2?"walker":"chair",x:x+(u-x)*(keyed(seed,block,1)%1001)/1000,
    y:y+(v-y)*(keyed(seed,block,2)%1001)/1000};
   // Keep the injection away from the traffic itself. A separate live
   // crossing test places a pedestrian directly in the lead crew's path.
   if(drivers.every(c=>{const p=game.pos(c);return Math.hypot(person.x-p.x,person.y-p.y)>22}))
    people=[person];
  }
  if(t%150===45)people=[];
  const observeStep=people.length?observe(yard,people):undefined;
  // Hold the player back so every bot can finish before the race ends.
  const r=keyed(seed,Math.floor(t/120),3);
  const key=t<1800||t%120<r%9?Key.Brake:Key.Gas|(t%120<14?(r&16?Key.Left:Key.Right):0)|(r%5===0?Key.Fire:0);
  game.step(key,people);
  if(observeStep){
   for(const p of people)probes[p.kind]++;
   for(const hit of observeStep())hits[hit.kind]++;
  }
  for(const c of drivers){
   const p=game.pos(c);
   if(!c.finish&&t>=(c.i?game.slot(c.i)*54:1800))
    dog.check(c.i,t,c.s,index===4&&inside(p,approach)&&yard.phase("T05")==="closed");
   for(const person of people)if(Math.hypot(person.x-p.x,person.y-p.y)<3)hits[person.kind]++;
   if(yard.blocked(p.x,p.y))throw Error("crew "+c.i+" entered solid at "+t+" "+JSON.stringify(p));
  }
 }
 assert(game.tick>=10000&&game.done&&drivers.every(c=>c.finish),game.track.card.name+" incomplete mask "+mask+" "+JSON.stringify(drivers));
 assert(probes.walker&&probes.chair);
 assert.deepEqual(hits,{walker:0,chair:0});
 return {course:game.track.card.id,mask,seed,ticks:game.tick,finished:drivers.length,...dog.report(),probes,hits};
}

function royale(){
 const seed=5308,game=new FilledContraction(safe,false,"walker",{seed,near:true,kiosk:true,chairOnly:true});
 const dog=watchdog(),hits={walker:0,chair:0},probes={walker:0,chair:0};
 const distance=game.crews.map(()=>0);
 while(!game.done){
  const people:Foot[]=[];
  for(const c of game.crews)if(!c.shuttle&&!c.ko&&(c.job==="walker"||c.job==="chair")){
   people.push({kind:c.job,...game.pos(c)});
   probes[c.job]++;
  }
  const inspect=observe(game.yard,people),before=game.crews.map(c=>game.pos(c));
  game.step(Key.Gas|(game.tick%300===0?Key.Right:0));
  for(const hit of inspect())hits[hit.kind]++;
  for(const c of game.crews){
   const p=game.pos(c),a=before[c.i];
   distance[c.i]+=Math.hypot(p.x-a.x,p.y-a.y);
   // A scan deliberately parks the shuttle until the next wave.
   if(c.shuttle&&!c.ko&&c.edge)dog.check(c.i,game.tick,distance[c.i]);
   else dog.park(c.i);
  }
 }
 assert(probes.walker>10000&&probes.chair>10000);
 assert.deepEqual(hits,{walker:0,chair:0});
 assert(game.crews.filter(c=>c.shuttle).every(c=>distance[c.i]>0));
 return {course:"royale",seed,ticks:game.tick,...dog.report(),probes,hits};
}

export function exercise(){
 assert.throws(()=>new FilledHeat(0,0,{d17Trench:"cut"}),/D17/);
 const {yard}=new FilledHeat(1,0,safe);
 const geometry=layout(yard),controls=interlocks(yard);
 const barriers=yard.machines.filter(m=>m.barrier).map(barrier);
 assert.deepEqual(barriers.map(b=>b.id).sort(),["T04","T05","T08","T09","T13","T20","T24","West gates"]);
 const clearance={walker:crossing("walker"),chair:crossing("chair")};
 const trials=[...courses.map(({index,mask})=>race(index,mask)),royale()];
 for(const trial of trials)console.log(JSON.stringify(trial));
 const ticks=trials.reduce((n,t)=>n+t.ticks,0);
 console.log("XL R2 fuzz",trials.length,"runs",ticks,"ticks",controls,"interlock controls",barriers.length,"timed barriers");
 return {ticks,geometry,controls,barriers,clearance,trials};
}
