// zsh heavy.sh zsh checks/run.sh skid
import assert from "node:assert/strict";
import {bank,bed,edge,move,nearSkid,newSkid,point,soil,still,sweep,traction,valid,type Pose} from "../station9/skid/motion";
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

const flat=()=>0,empty=()=>newSkid(),p=empty();
const run=(q:Pose,ticks:number,drive:number,curl=0,lift=0)=>{
 for(let i=0;i<ticks;i++)move(q,{drive,turn:0,curl,lift},flat,[]);
 return soil(q,flat);
};
assert(valid(p));
for(const patch of [{v:NaN},{lift:-.1},{x:Infinity},{load:1.0001},{right:undefined}])assert(!valid({...p,...patch}));
assert.equal(still(p,()=>null),false);
assert.equal(still(p,(x,y)=>x>82&&y>-3?.9:0),false);
assert.equal(bed(bank.x,bank.y),0);
assert.equal(bed(bank.x+.4,bank.y+bank.half),0);
assert(bed(bank.x+.4,bank.y)>.23);
assert(Math.min(...edge(p).map(v=>v.z))>0);
assert(Math.max(...edge(p).map(v=>v.f))>2.65);
assert(nearSkid(p,p.x+2.6,p.y+.85,0));
const clear=point(p,.48,1.83);assert(!nearSkid(p,clear.x,clear.y));
const hard=empty();
const contact=move(hard,{drive:0,turn:0,curl:0,lift:0},x=>x>84?.012:0,[]);
assert(contact.earth<0);assert.equal(contact.dig,0);assert.equal(hard.load,0);
const box:PathObstacle={kind:"box",id:"side post",x:[84800,84900],y:[-2200,-2150],z:[0,500]};
assert(sweep(p,.2,0,[]));assert(!sweep(p,.2,0,[box]));
const outside:PathObstacle={...box,y:[-1960,-1900]};
assert(sweep(p,.2,0,[outside]));
assert(!sweep(p,0,.08,[outside]));
// A low lintel over the lift arm, behind the leading tool layer. A stationary
// lift must stop. Backing under the same lintel with the arms down is clear.
const beam:PathObstacle={kind:"box",id:"lintel",x:[82620,82900],y:[-3690,-3350],z:[2500,2850]};
assert(sweep(p,0,0,[beam]));
assert(!sweep({...p,lift:1},0,0,[beam]),"raised arm passed through lintel");
assert(sweep(p,-.4,0,[beam]),"lowered rig must back under lintel");
const raise=empty();
let refused=false;
for(let k=0;k<140;k++){
 const r=move(raise,{drive:0,turn:0,curl:0,lift:1},flat,[beam]);
 if(r.blocked){refused=true;assert(r.checked)}
}
assert(refused&&raise.lift>0&&raise.lift<1&&sweep(raise,0,0,[beam]));
assert.equal(raise.x,82);
for(let k=0;k<140;k++)move(raise,{drive:0,turn:0,curl:0,lift:-1},flat,[beam]);
assert.equal(raise.lift,0);
const crossing:PathObstacle={...box,x:[86000,86100],y:[-3100,-2900]};
assert(sweep(p,0,0,[crossing],false));assert(sweep({...p,x:88},0,0,[crossing],false));
assert(!sweep(p,6,0,[crossing],false));
const jam=run(p,220,1);
assert(jam.resistance>=traction&&p.load===1&&p.v===0);
const frozen=JSON.stringify(p);
run(p,50,-1);assert.equal(JSON.stringify(p),frozen);
const saved=JSON.parse(frozen);assert(valid(saved));
const free=run(p,65,-1,1);run(saved,65,-1,1);
assert.deepEqual(saved,p);
assert(free.gap>0&&free.resistance===0&&p.x<JSON.parse(frozen).x-.5);
assert.equal(p.load,1);
run(p,45,0);run(p,38,0,0,1);run(p,135,0,-1);assert.equal(p.load,0);
const spin=empty();move(spin,{drive:0,turn:1,curl:0,lift:0},flat,[]);
assert(spin.left<0&&spin.right>0&&spin.x===82);
console.log("PASS Skid 01 • support, tool sweep, stationary overhead lift, bind, unchanged reverse, restored curl, unload and differential turn");
console.log(JSON.stringify({jam,free,retreatM:JSON.parse(frozen).x-saved.x}));
