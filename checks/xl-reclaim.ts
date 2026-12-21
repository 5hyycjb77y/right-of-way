import {createSalvage} from "../station9/salvage";
import {createReclaim, RECLAIM_RULES, type ReclaimFrame, type ReclaimRig} from "../station9/reclaim";
const check: (ok:unknown,msg:string)=>asserts ok = (ok,msg)=>{if(!ok) throw Error(msg)};
const equal=(a:unknown,b:unknown,msg:string)=>check(JSON.stringify(a)===JSON.stringify(b),msg+JSON.stringify({a,b}));
const source=createSalvage(5308), reclaim=createReclaim();
const cmd=(id:number,use=true,east=216,north=92,speedMps=0):ReclaimRig=>({id,use,east,north,speedMps});
function frame(rigs:readonly ReclaimRig[]):ReclaimFrame {
  return {tick:source.tick,salvage:{tick:source.tick,bays:source.bays,bounds:source.bounds()},rigs};
}
function pass(rigs:readonly ReclaimRig[]=[]) {
  if(source.tick!==0 || reclaim.snapshot().tick>=0)source.step(source.tick===59?[{bay:0,part:1,owner:0}]:[]);
  const r=reclaim.step(frame(rigs));check(r.ok,"complete frame");return r;
}
equal(pass().bounds,source.bounds(),"initial bounds unchanged");
while(source.tick<149)pass([cmd(9)]);
equal(reclaim.snapshot().claims,[],"can't claim moving bay");
pass([cmd(7,false),cmd(2,false)]);
for(let i=0;i<RECLAIM_RULES.dwellTicks-1;i++)equal(pass([cmd(7),cmd(2)]).events,[],"not ready before dwell");
equal(pass([cmd(7),cmd(2)]).events,[{kind:"collected",tick:174,rig:2,bay:0}],"ordered contention");
equal(reclaim.snapshot().bounds[0],{bay:0,minX:-2.5,maxX:2.5,minZ:-3,maxZ:3,state:"settled"},"foundation only after pickup");
equal(pass([cmd(2,true,203,76)]).events,[],"held pickup cannot deliver");
pass([cmd(2,false,203,76)]);
equal(pass([cmd(2,true,206,76)]).events,[{kind:"delivered",tick:177,rig:2,bay:0}],"inclusive depot edge");
equal(pass([cmd(2,true,206,76)]).events,[],"no double credit");

import {salvageSite} from "../station9/salvage-site";
import type {SalvageBounds, SalvageCut} from "../station9/salvage";
import type {ReclaimEvent} from "../station9/reclaim";

const rig=(id:number,use=true,east=216,north=92,speedMps=0):ReclaimRig=>({id,use,east,north,speedMps});
function fixture(seed:number,cutsAt:Readonly<Record<number,readonly SalvageCut[]>>) {
  const s=createSalvage(seed), r=createReclaim();
  function packet(rigs:readonly ReclaimRig[]):ReclaimFrame {
    return {tick:s.tick,salvage:{tick:s.tick,bays:s.bays,bounds:s.bounds()},rigs};
  }
  function next(rigs:readonly ReclaimRig[]=[]) {
    if(r.snapshot().tick>=0)s.step(cutsAt[s.tick+1]??[]);
    const out=r.step(packet(rigs));
    check(out.ok,"valid authoritative frame " + s.tick);
    return out;
  }
  function fill(tick:number) {while(r.snapshot().tick<tick)next();}
  return {s,r,packet,next,fill};
}
const baseline={60:[{bay:0,part:1,owner:0}]};

const refusal=fixture(5308,baseline);
refusal.fill(360);
const controls=refusal.r.snapshot();
const good={...refusal.packet([]),tick:361};
const corrupt:ReclaimFrame[]=[
  {...good,salvage:{...good.salvage,tick:361,bays:good.salvage.bays.slice(1)}},
  {...good,salvage:{...good.salvage,tick:361,bounds:good.salvage.bounds.map(r=>r.bay===1?{...r,bay:0}:r)}},
  {...good,salvage:{...good.salvage,tick:361,bounds:good.salvage.bounds.map(r=>r.bay===1?{...r,minX:NaN}:r)}},
  {...good,salvage:{...good.salvage,tick:361},rigs:[rig(0),rig(0,false)]},
  {...good,salvage:{...good.salvage,tick:361},rigs:[rig(0,true,NaN)]},
  good, // matching frame number with an old salvage tick
];
equal(refusal.r.step(refusal.packet([])),{ok:false,tick:360,reason:"stale",events:[]},"same tick refused");
equal(refusal.r.step({...good,tick:359}),{ok:false,tick:360,reason:"stale",events:[]},"older tick refused");
equal(refusal.r.step({...good,tick:362}),{ok:false,tick:360,reason:"gap",events:[]},"future tick refused");
for(const invalid of corrupt)equal(refusal.r.step(invalid),{ok:false,tick:360,reason:"invalid",events:[]},"malformed frame refuses");
equal(refusal.r.snapshot(),controls,"invalid frames atomic");
equal(refusal.next().tick,361,"corrected expected tick still accepted");

const test=fixture(5308,baseline);
test.fill(360);
const picked=()=>test.r.snapshot().rigs.find(r=>r.id===1)!;
const wall=test.r.bounds()[0].maxZ;
const north=salvageSite.north-wall;
test.next([rig(1,true,216,north)]); equal(picked().work,null,"edge is occupied");
test.next([rig(1,false)]);
test.next([rig(1,true,216,north-2.00001)]); equal(picked().work,null,"outside reach");
test.next([rig(1,false)]);
test.next([rig(1,true,216,north-2, -.12501)]); equal(picked().work,null,"above safe speed magnitude");
test.next([rig(1,true,216,north-2, -.125)]); equal(picked().work,null,"held arrival cannot start");
test.next([rig(1,false)]);
test.next([rig(1,true,216,north-2, -.125)]); equal(picked().work?.ticks,1,"exact stop/reach thresholds accepted");
test.next([rig(1,true,216,north-2, .12501)]); equal(picked().work,null,"movement cancels");
test.next([rig(1,true,216,north-2)]); equal(picked().work,null,"must release after movement");
test.next([rig(1,false)]);
test.next([rig(1,true,216,north-1)]);
test.next([rig(1,true,216.125,north-1)]); equal(picked().work?.ticks,2,"inclusive exact drift");
test.next([rig(1,true,216.12501,north-1)]); equal(picked().work,null,"excess tip drift cancels");
test.next([rig(1,false)]);
test.next([rig(1,true,216,north-1)]);
test.next([]);
test.next([rig(1,true,216,north-1)]); equal(picked().work,null,"absent rig cancels without release");
test.next([rig(1,false)]);
for(let i=0;i<24;i++)test.next([rig(1,true,216,north-1)]);
equal(picked().carry,0,"one carry");
test.next([rig(1,false)]);
for(let i=0;i<27;i++)test.next([rig(1,true,221,north-1)]);
equal(test.r.snapshot().claims.map(c=>c.bay),[0],"carrying rig cannot collect bay 1");
test.next([]);
test.next([rig(1,true,203,76)]);
equal(picked().carry,0,"absence is not a depot release");
test.next([rig(1,false)]);
test.next([rig(1,true,206.00001,76)]); equal(picked().carry,0,"just outside depot");
test.next([rig(1,true,206,76)]); equal(picked().carry,0,"held arrival at depot never credits");
test.next([rig(1,false)]);
test.next([rig(1,true,206,76,.12501)]); equal(picked().carry,0,"moving depot press does not credit");
test.next([rig(1,false)]);
const reset=fixture(5308,baseline);
equal(reset.r.snapshot(),{tick:-1,rigs:[],claims:[],bounds:[]},"reset during carry starts empty");
equal(reset.next().bounds,reset.s.bounds(),"reset restores intact original site");
equal(picked().carry,0,"old session not modified by reset");
const returned=test.next([rig(1,true,206,76,-.125)]);
equal(returned.events,[{kind:"delivered",tick:returned.tick,rig:1,bay:0}],"depot inclusive position and speed");
returned.bounds[0].minX=-999;
const view=test.r.snapshot();view.claims[0].delivered=false;view.bounds[0].minX=-999;view.rigs[0].carry=3;
equal([test.r.snapshot().claims[0].delivered,test.r.bounds()[0].minX,picked().carry],[true,-2.5,null],"detached receipts and snapshots");

function route(bounds:readonly SalvageBounds[],z:number) {
  const x0=-8,x1=22,hx=1,hz=.6;
  const relevant=bounds.filter(b=>x0<=b.maxX+hx&&x1>=b.minX-hx);
  const margins=relevant.map(b=>({bay:b.bay,margin:Math.max(b.minZ-z,z-b.maxZ)-hz}));
  return {blocked:margins.filter(b=>b.margin<=0).map(b=>b.bay),
    margin:Math.round(Math.min(...margins.map(b=>b.margin))*1e6)/1e6};
}
type CommandRange={first:number;last:number;rigs:ReclaimRig[]};
type Tape={label:string;seed:number;last:number;cuts:Readonly<Record<number,readonly SalvageCut[]>>;ranges:CommandRange[];marks:number[]};
const tapes:Tape[]=[
  {label:"two-rig contest then two separate pickups",seed:5308,last:445,cuts:baseline,marks:[0,60,360,384,409],
    ranges:[{first:361,last:384,rigs:[rig(7),rig(2)]},{first:385,last:385,rigs:[rig(2,false),rig(7,false)]},
      {first:386,last:409,rigs:[rig(7,true,221,92),rig(2,true,203,76)]},
      {first:410,last:410,rigs:[rig(7,false)]},{first:411,last:445,rigs:[rig(7,true,206,76),rig(2,true,203,76)]}]},
  {label:"second seed, release and retry",seed:117,last:225,cuts:{1:[{bay:0,part:1,owner:4}]},marks:[0,1,119,195,221],
    ranges:[{first:130,last:136,rigs:[rig(5)]},{first:137,last:137,rigs:[rig(5,true,216,92,1)]},
      {first:138,last:171,rigs:[rig(5)]},{first:172,last:172,rigs:[rig(5,false)]},
      {first:173,last:195,rigs:[rig(5)]},{first:196,last:196,rigs:[rig(5,true,216,92)]},
      {first:197,last:197,rigs:[rig(5,false)]},{first:198,last:200,rigs:[rig(5,true,203,76)]}]},
  {label:"opposite ends, concurrent distinct claims and depot arrival",seed:221,last:260,
    cuts:{1:[{bay:0,part:1,owner:9},{bay:3,part:1,owner:1}]},marks:[0,1,150,174,199],
    ranges:[{first:151,last:174,rigs:[rig(9),rig(1,true,231,92)]},
      {first:175,last:175,rigs:[rig(1,false),rig(9,false)]},
      {first:176,last:176,rigs:[rig(9,true,203,76),rig(1,true,206,76)]},
      {first:177,last:177,rigs:[rig(0,false)]},
      {first:178,last:201,rigs:[rig(0,true,221,92)]},
      {first:202,last:202,rigs:[rig(0,false)]},{first:203,last:260,rigs:[rig(0,true,203,76)]}]},
];
function execute(t:Tape,reverse:boolean) {
  const f=fixture(t.seed,t.cuts), frames=[],events:ReclaimEvent[]=[],marks=[];
  for(let k=0;k<=t.last;k++){
    const recorded=t.ranges.find(r=>r.first<=k&&k<=r.last)?.rigs??[];
    const out=f.next(reverse?[...recorded].reverse():recorded);
    const snap=f.r.snapshot();
    equal(out.tick,k,"tape tick");
    for(const c of snap.claims){
      const carriers=snap.rigs.filter(r=>r.carry===c.bay);
      equal(carriers.map(r=>r.id),c.delivered?[]:[c.rig],"claim inventory conserved");
      check(out.bounds[c.bay].state==="settled","foundation state");
    }
    for(const r of snap.rigs)if(r.carry!==null)
      check(snap.claims.some(c=>c.bay===r.carry&&!c.delivered&&c.rig===r.id),"no orphan carried load");
    for(const b of f.s.bounds())if(!snap.claims.some(c=>c.bay===b.bay))
      equal(out.bounds[b.bay],b,"uncollected neighbour unchanged");
    if(t.marks.includes(k))marks.push({tick:k,approach:route(out.bounds,3.8),bypass:route(out.bounds,4.25)});
    events.push(...out.events);
    frames.push({out,snap});
  }
  const keys=events.map(e=>e.kind+":"+e.bay);
  equal(new Set(keys).size,keys.length,"events emitted once per bay and type");
  return {frames,events,marks,end:f.r.snapshot()};
}
const replay=tapes.map(tape=>{
  const human=execute(tape,false);
  const agent=execute(JSON.parse(JSON.stringify(tape)) as Tape,true);
  equal(agent,human,"command tape, all state/events and input-order independence for "+tape.seed);
  return {tape,ticks:human.frames.length,events:human.events,marks:human.marks,end:human.end};
});
equal(replay[0].marks.map(m=>m.approach),[
  {blocked:[],margin:.2},{blocked:[0],margin:-.15},{blocked:[0,1],margin:-.25},
  {blocked:[1],margin:-.25},{blocked:[],margin:.2}],"open, falling, settled, neighbour still blocked, then open");
check(replay[0].marks.every(m=>m.bypass.blocked.length===0),"bypass remains clear");
equal(replay[0].events.map(e=>[e.kind,e.rig,e.bay]),[
  ["collected",2,0],["delivered",2,0],["collected",7,1],["delivered",7,1]],"baseline exact credits");
equal(replay[1].events.map(e=>[e.kind,e.tick,e.rig]),[["collected",196,5],["delivered",198,5]],"second seed cancel and reset dwell");
equal(replay[2].events.map(e=>[e.kind,e.rig,e.bay]),[
  ["collected",1,2],["collected",9,0],["delivered",1,2],["delivered",9,0],
  ["collected",0,1],["delivered",0,1]],"distinct simultaneous loads and later cascade pickup");
console.log(JSON.stringify({rules:RECLAIM_RULES,fixtureRefusals:corrupt.length+3,distinctTickComparisons:replay.reduce((a,x)=>a+x.ticks,0),replay}));
