import {installCreek} from "../station9/creek-play";
import {roads,X} from "../station9/creek-grade";
import {creek,low} from "../station9/creek";
import {waterSlice,wetWell,type Plan} from "../station9/ternwater";
import {isWet,position,stations} from "../station9/rainfront";
import {northernWater} from "../station9/northern-water";
import {createRequire} from "node:module";
const {JSDOM}=createRequire(__filename)("jsdom");
import assert from "node:assert/strict";

const plan:Plan=i=>({start:[540,660,720][i],duration:[1740,1860,2040][i]});
// These twelve exact vectors are the original uniform-rain regression. Keep
// that contract explicit: no spatial front is sampled in this fixture.
const uniformEdges=[
 [1692,7308],[1692,7878,8970,9882],[1692,7974,8442,9906],
 [1692,7254],[1692,7836],[1692,7902],
 [2034,7278],[2034,7854],[2034,7926],
 [2034,7236],[2034,7830],[2034,7890]
];
// Exact transitions for the moving-front model. These literals were
// cross-checked against an independently stepped public rainField/creek/
// watershed reference; expected values are never harvested from liveMoving.
const movingEdges=[
 [1638,7290],[1638,7860,8730,9864],[1638,8046,8118,9876],
 [1638,7248],[1638,7830],[1638,7902],
 [1980,7266],[1980,7842],[1980,7926],
 [1980,7236],[1980,7824],[1980,7890]
];

function repair(s:any,kind:string){
 if(kind==="fit"){s.large=true;s.blocked=false}else s.blocked=!s.blocked;
}
function uniformReference(soak:number,kind:string,when:number){
 const c=creek(),town=creek(),s={soak,sea:low,blocked:true,boards:true,large:false};
 const pumps=wetWell(plan),hill=northernWater(0,false);let seen=0;
 const changes:number[]=[],blocked=[0,0,0],original=[0,0,0];
 for(let k=0;k<21600;k+=6){
  if(k===when)repair(s,kind);
  const n=Math.floor(k/7200);
  if(k){const forcing=waterSlice(k-6,plan);town.step(forcing.seconds,forcing.wet,s)}
  if(town.flood())original[n]++;
  while(seen+6<=k){
   const forcing=waterSlice(seen,plan),spills:number[]=[];
   pumps.step(seen,forcing.seconds,forcing.wet,ml=>spills.push(ml));
   let j=0;
   c.step(forcing.seconds,forcing.wet,s,spills.length||pumps.surface.flow?
    (north,south)=>pumps.surface.pour(spills[j++]??0,[north,south]):undefined,hill);
   seen+=6;
  }
  if(c.flood()!==Boolean(changes.length%2))changes.push(k);
  if(c.flood())blocked[n]++;
 }
 return {changes,blocked,original};
}

// Exact independent forcing evidence: find each gauge's first wet six-tick
// sample from the clock/position contract, then assert the corresponding
// sample is wet and its immediate predecessor is dry. This pins the moved
// front schedule without duplicating creek orchestration as a second oracle.
const frontStarts=[366,288,204,126,420,468,498,540,564,588,618,666,678];
function frontEvidence(){
 const starts=stations.map(n=>{
  for(let tick=0;tick<7200;tick+=6)if(isWet(position(tick,plan),n))return tick;
  return -1;
 });
 assert.deepEqual(starts,frontStarts);
 for(let i=0;i<stations.length;i++){
  assert(isWet(position(starts[i],plan),stations[i]));
  if(starts[i]>=6)assert(!isWet(position(starts[i]-6,plan),stations[i]));
 }
}

function liveMoving(soak:number,kind:string,when:number){
 const dom=new JSDOM('<div></div>'),root=dom.window.document.body;
 const scene:any={userData:{}},host={obstacles:[],person:()=>undefined};
 const c=installCreek(scene,root,host,()=>[],plan,{update(){},dispose(){}});
 c.s.soak=soak;
 const buttons=Array.from(root.querySelectorAll("button")) as HTMLButtonElement[];
 const changes:number[]=[],blocked=[0,0,0],pool=[0,0,0];
 for(let k=0;k<21600;k+=6){
  if(k===when){if(kind==="fit")buttons[3].click();buttons[kind==="fit"?3:2].click()}
  const n=Math.floor(k/7200);c.step(k);
  if(c.c.flood()!==Boolean(changes.length%2))changes.push(k);
  if(c.c.flood())blocked[n]++;
  if(host.obstacles.length===10)pool[n]++;
 }
 for(const y of roads)for(let x=X-12;x<X+12;x+=.1)assert(!scene.userData.bankStops(x,y));
 c.dispose();assert.equal(host.obstacles.length,0);dom.window.close();
 return {changes,blocked,pool};
}

let i=0;
frontEvidence();
for(const soak of [0,25])for(const kind of ["clear","fit"])for(const when of [7200,7800,7860]){
 const expected=uniformEdges[i++],legacy=uniformReference(soak,kind,when);
 assert.deepEqual(legacy.changes,expected,`uniform legacy transitions soak=${soak} repair=${kind} at=${when}`);
 assert(legacy.original[0]>0&&legacy.original[1]===0&&legacy.original[2]===0);
 assert(legacy.blocked[0]>0&&legacy.blocked[1]>0&&legacy.blocked[2]===0);
 const live=liveMoving(soak,kind,when);
 assert.deepEqual(live.changes,movingEdges[i-1],`moving exact transitions soak=${soak} repair=${kind} at=${when}`);
 assert.deepEqual(live.pool,live.blocked,`actual road closure obstacles soak=${soak} repair=${kind} at=${when}`);
 assert(live.blocked[0]>0&&live.blocked[1]>0&&live.blocked[2]===0);
 // The first moving-front closure is 54 ticks earlier in both soak settings;
 // later deltas are not a fixed shift because the moving arrivals meet each
 // repair time and the next storm at different stages.
 console.log({soak,kind,when,uniform:legacy.changes,moving:live.changes,
  delta:live.changes.map((tick,j)=>tick-legacy.changes[j]),blocked:live.blocked});
}
assert.equal(i,12);
