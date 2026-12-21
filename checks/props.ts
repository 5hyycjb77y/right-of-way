import assert from "node:assert/strict";
import {roomPlan,validatePlan} from "../net/protocol";
import {Grid} from "../net/race";
import {createLiveGame} from "../net/live";
import {Race,Key} from "../prix/race";
import {survey} from "../prix/course";
import {layout,protectedZone,sizes} from "../props/layout";
import {advance,fallTicks,scatter,touches} from "../props/physics";
import {observePrix} from "../highlights/observe";
import {pick,type Observation} from "../highlights/pick";

const base={seed:5312,seats:[0,1],limit:36000};
const live=roomPlan(false,base,"fast","toybox-1");
assert.equal(live.version,"row-gp/6");
const wheel=createLiveGame(live);
assert(wheel instanceof Grid&&wheel.props);
const liveTower=wheel.props.spots.find(s=>s.kind==="scaffold")!;
assert(scatter(liveTower,1,4500)?.hard);
const restored=createLiveGame(live);
assert(restored instanceof Grid&&restored.props);
restored.restore(wheel.snapshot());
assert(restored.props.closed(liveTower.gate));
assert.equal(restored.fingerprint(),wheel.fingerprint());
// The pinned lane diversions below are the archived v5 race.
const plan={...base,version:"row-gp/5",rules:{items:"last-gate",bots:"fast",toys:"toybox-1",flag:3600}} as const;
const fresh=()=>{const g=createLiveGame(plan);assert(g instanceof Grid&&g.props);return g};
const game=fresh(),yard=game.props!;
const old=createLiveGame({...plan,version:"row-gp/4"} as Parameters<typeof validatePlan>[0]);
assert(old instanceof Grid&&old.toybox&&!old.props);
assert.throws(()=>validatePlan({...plan,rules:{items:"last-gate",toys:"toybox-2"}} as Parameters<typeof validatePlan>[0]));
const off=createLiveGame(roomPlan(false,base,"fast"));
assert(off instanceof Grid&&!off.toybox&&!off.props);
assert.throws(()=>off.restore(game.snapshot()));
const state=game.snapshot(),start=game.fingerprint();
state.props!.spots[0].bodies[0].x++;
game.restore(state);assert.notEqual(game.fingerprint(),start);
game.restore(fresh().snapshot());assert.equal(game.fingerprint(),start);
const bell=survey(true);
for(const fit of [game.fit,bell]){
 const variants=new Set<string>();
 for(let seed=0;seed<512;seed++){
  const sites=layout(fit,seed);
  assert(sites.length>=12&&sites.length<=20);
  assert.equal(new Set(sites.map(s=>s.kind)).size,5);
  variants.add(sites.map(s=>s.mm*s.side).join());
  for(const s of sites)assert(!protectedZone(s.x,s.y,12000));
 }
 assert(variants.size>10);
}
const tower=yard.spots.find(s=>s.kind==="scaffold")!;
assert.equal(scatter(tower,0,4499)?.count,0);assert(!yard.closed(tower.gate));
assert(scatter(tower,1,4500)?.hard);assert(yard.closed(tower.gate));
for(let i=0;i<250;i++)advance(tower);
assert.equal(tower.fall,fallTicks);assert(!tower.active);assert(yard.closed(tower.gate));
const cone=yard.spots.find(s=>s.kind==="cones")!.bodies[2];
assert(!touches(cone,180,180+cone.y,0,0,0,1000));
assert(touches(cone,140,140+cone.y,0,0,0,1000));
assert(!touches(cone,0,cone.y,1000,1000,1000,2000));
game.restore(fresh().snapshot());
const observations:Observation[]=[],order:number[]=[];
let snapChecked=false;
while(!game.done&&game.tick<base.limit){
 game.step();game.sync();
 if(game.tick%3===0)observePrix(game,observations,order);
 if(!snapChecked&&tower.fall===20){
  const copy=fresh();copy.restore(game.snapshot());assert.equal(copy.fingerprint(),game.fingerprint());
  for(let i=0;i<90;i++){
   game.step();copy.step();game.sync();copy.sync();assert.equal(game.fingerprint(),copy.fingerprint());
  }
  snapChecked=true;
 }
}
assert(snapChecked&&game.done&&yard.closed(tower.gate)&&!fresh().props!.closed(tower.gate));
const changes=game.events.filter(e=>e.kind==="reroute"&&e.text.includes("Scaffold"));
assert(changes.some(e=>e.i===2)&&changes.some(e=>e.i===4),"Committed and new entries both divert");
for(const by of changes)assert(game.events.some(e=>e.tick===by.tick&&e.i===by.i&&e.gate===tower.gate&&e.kind==="outside"&&e.proof?.state==="clear"));
const clean=game.runners.filter(r=>yard.clean(r));
assert(clean.length>0&&clean.length<game.runners.length);
assert.equal(observations.filter(o=>o.kind==="carnage").length,1);
const moment=pick({mode:"gp",seed:base.seed,endTick:game.tick,rigs:game.runners.map(r=>r.c.def.type),observations});
assert(moment.some(m=>m.cue==="carnage"&&m.fact.value===yard.biggest.count&&m.tick===yard.biggest.tick));
console.log("Race",game.tick,"ticks, clean",clean.length,"bypasses",changes.map(e=>[e.i,e.tick]),"biggest",yard.biggest);

let random=2026;
const next=()=>random=(Math.imul(random,1664525)+1013904223)>>>0;
let count=0,hits=0;
for(const fit of [game.fit,bell]){
 const config={seed:5312,human:true,pick:"telehandler",round:1,bell:fit.bell,toys:"toybox-1",props:"props-1"} as const;
 for(const pick of ["walker","chair"]){
  const test=new Race({...config,pick},fit);
  const r=test.runners[0],s=test.props!.spots[0];
  assert(r.pit);
  r.c.pose={x:s.x,y:s.y,h:0,z:0};test.props!.begin();
  assert(s.cleared&&!s.hits&&!s.active);
  r.pit=false;r.speed=7800;r.gate=s.gate;r.route=s.lane;r.mm=s.mm;
  test.props!.contact(r);assert.equal(r.speed,7800);
 }
 const test=new Race(config,fit);
 for(let i=0;i<5000;i++){
  const bits=next()>>>16;
  test.step((bits%9?Key.Gas:Key.Brake)|(bits&28));test.sync();count++;
  for(const s of test.props!.spots)for(const b of s.bodies){
   for(const n of [b.x,b.y,b.z,b.vx,b.vy,b.vz,b.roll,b.spin,b.quiet])assert(Number.isSafeInteger(n));
   const x=s.x+s.c*b.x-s.s*b.y,y=s.y+s.s*b.x+s.c*b.y;
   assert(Number.isFinite(x)&&Number.isFinite(y)&&b.z>=sizes[b.kind][2]/2);
   assert(!protectedZone(x,y,b.kind==="scaffold"?8200:1800));
  }
  for(const r of test.runners)assert(Number.isFinite(r.speed+r.mm));
 }
 assert(test.props!.biggest.count>0);
 hits+=test.events.filter(e=>e.kind==="scatter").length;
}
console.log(count,"random driving ticks,",hits,"hits, 0 unsafe positions, 0 non-finite values, 1024 layouts");

// Include the entire prop contribution to the tick hash and all eight contacts.
// Keep every load moving for each timed batch. Exclude fixture setup and reset.
const bench=fresh(),p=bench.props!;
const measure=(awake:boolean)=>{
 const batches:number[]=[];
 for(let b=0;b<110;b++){
  if(awake)for(const s of p.spots){
   s.active=true;s.hits=1;
   for(const part of s.bodies){part.quiet=0;part.z=4000;part.vz=0;part.vx=15;part.vy=-18;part.spin=34}
  }
  const t=performance.now();
  for(let i=0;i<32;i++){p.begin();for(const r of bench.runners)p.contact(r);p.fingerprint()}
  if(b>=10)batches.push((performance.now()-t)/32);
  assert(p.spots.every(s=>s.active===awake));
 }
 return batches.reduce((a,b)=>a+b,0)/batches.length;
};
const awake=measure(true);
for(let i=0;i<240;i++)p.begin();
const asleep=measure(false);
console.log("Node",process.version,p.spots.length,"sites",p.spots.flatMap(s=>s.bodies).length,
 "bodies, mean ms/tick awake",awake,"asleep",asleep);
assert(awake<=.3,"Prop tick over budget");
