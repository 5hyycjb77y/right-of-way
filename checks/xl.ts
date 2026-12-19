import {chairCab} from "../works-xl/chair-cab";
import {Heat,HEAT_IDLE_TICKS,xl,data,pin,refill,Key} from "../works-xl/track";
import {Contraction,radius,starts} from "../works-xl/contraction";
import {suite} from "../works-xl/replay";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {gzipSync,gunzipSync} from "node:zlib";
import assert from "node:assert/strict";
assert.equal(createHash("sha256").update(readFileSync("works/works-map.v3.json")).digest("hex"),pin);
assert.equal(xl.toySites.length,24);assert.equal(xl.reloadPads.length,8);
for(let n=0;n<3;n++){
 for(const d17Trench of [undefined,"cut","boxed","unknown"])assert.throws(()=>new Heat(n,0,{d17Trench}),/D17/);
 const state={d17Trench:"off"},h=new Heat(n,0,state);h.step(Key.Gas);state.d17Trench="cut";assert.throws(()=>h.step(),/D17/);
}
assert.equal(refill(0),1);assert.equal(refill(3),3);
const masks=data.royale.radiiM.map(r=>Object.values(radius).filter(d=>d<=r).length);
console.log("Masks",masks,"starts",starts);assert.deepEqual(masks,[55,49,40,21,7]);
assert(starts.every(k=>radius[k]<=255));
for(const role of ["chair","walker"]){
 const m=new Contraction({d17Trench:"off"},false,role);for(let i=0;i<=181;i++)m.step(Key.Pickup);assert(m.crews[0].shuttle);
}
const results=suite();
for(const r of results)console.log(r.index,r.mask,r.m,r.seconds,r.hash.slice(0,13));
writeFileSync("proof/xl-node.gz",gzipSync(JSON.stringify(results)));
writeFileSync("proof/laps.json",JSON.stringify(results.map(({trace,...r})=>r),null,2));
if(process.argv[2]){
 const chrome=JSON.parse(gunzipSync(readFileSync("proof/xl-chrome.gz")).toString());assert.equal(results.length,chrome.length);for(const [i,r] of results.entries()){assert.equal(r.hash,chrome[i].hash);assert.deepEqual(r,chrome[i])}
 console.log("Chrome = Node",results.reduce((n,r)=>n+r.tick,0),"ticks");
}
// SOAK-2 seed 8000. A stalled human gets no flag and a single terminal DNF.
assert(HEAT_IDLE_TICKS>Math.max(...results.map(r=>r.tick))&&HEAT_IDLE_TICKS<36000);
const seed=8000,heat=(watch=false)=>new Heat(seed%3,(seed>>>4)%8,{d17Trench:"off"},watch);
const parked=heat(),late=heat(),bots=heat(true);
for(let i=1;i<HEAT_IDLE_TICKS;i++){parked.step();late.step(Key.Left);bots.step()}
assert(!parked.done&&!late.done);
parked.step();
assert(parked.done&&parked.dnf);assert.equal(parked.drivers[0].finish,0);
assert.deepEqual(parked.events.at(-1),[HEAT_IDLE_TICKS,0,"dnf"]);
parked.step(Key.Gas);
assert.equal(parked.tick,HEAT_IDLE_TICKS);assert.equal(parked.events.filter(e=>e[2]==="dnf").length,1);
assert(bots.done&&!bots.dnf);assert.equal(bots.drivers[0].finish,11901);
// Forward movement on the deadline earns the full interval. Steering alone does not.
late.step(Key.Gas);
assert(!late.done&&late.drivers[0].s>0);
for(let i=1;i<HEAT_IDLE_TICKS;i++)late.step(Key.Brake|Key.Right);
assert(!late.done);late.step(Key.Right);assert(late.done&&late.dnf);
console.log("XL Heat seed",seed,"idle DNF",parked.tick,"reset DNF",late.tick,"bot flag",bots.tick);
// Local proof, separate from the legacy Chrome tape and its payload pins.
const trial=chairCab({d17Trench:"off"});
assert(trial.status==="sampled"&&trial.keepsRole&&trial.slack>0);
for(const condition of [{stepMm:14},{grade:.12},{widthMm:3000},{blocked:true},{movingAtBoard:true}]){
 assert.equal(chairCab({d17Trench:"off"},condition).status,"Not proven");
}
const unmoved=new Contraction({d17Trench:"off"},false,"chair",{seed:5308,near:true,kiosk:true,chairOnly:true});
for(let i=0;i<601;i++)unmoved.step(Key.Pickup|Key.Gas);
assert.equal(unmoved.crews[0].job,"chair");assert.equal(unmoved.crews[0].finishRole,"chair");assert.equal(unmoved.crews[0].board,0);
console.log("XL foot options and scoped Chair cab controls pass");
