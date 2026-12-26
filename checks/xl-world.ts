import "./xl-globals";
import assert from "node:assert/strict";
import {WorldCues,type WorldAudio} from "../voice/xl-world";
import type {Point} from "../voice/xl-stage";
import type {FX} from "../voice/xl-bank";
import {Berth} from "../station9/klitsa/berth";
import {Hoist,hoist} from "../station9/climb";
import {creek,high} from "../station9/creek";
import {roof} from "../station9/hour";
import {practice} from "../machines/free";
import {site} from "../station9/site";
const cues=new WorldCues([{id:"sample",kind:"trunk",bottom:0,top:10,x:25,y:20,radius:.4}]);
const shots:FX[]=[];
let tick=0;
function frame(x:number,y:number,extra:Partial<WorldAudio>={},z=0){
 const map=new Map<FX,Point>();tick++;
 cues.tick({x,y,z,world:{heavy:false,...extra}},map,id=>{shots.push(id);console.log(tick,id)});
 assert(!map.has("train-pass")&&!map.has("tarp-flap"));
 return map;
}
assert(frame(26,20).has("woods"));assert(!frame(130,20).has("woods"));
const shed=roof(4,4,10,10,5);
assert(!frame(7,7).has("rain-heavy"));
assert(frame(7,7,{heavy:true}).has("rain-heavy"));shed.up=()=>false;
assert(!frame(7,7,{heavy:true}).has("rain-heavy"));
const bag={kind:"west",tick:10};
assert(frame(30,2,{turning:true,placement:bag}).has("gate-wheel"));
assert(!frame(30,2,{turning:false,placement:bag}).has("gate-wheel"));
assert.deepEqual(shots,["sandbag"]);
cues.reset();frame(30,2,{placement:bag});assert.equal(shots.length,1);
const c=creek(),config={large:false,boards:true,soak:25,sea:high,blocked:true};
assert(!frame(-114,10,{creek:c}).has("creek-low"));
let blending=0,peak=0;
for(let i=0;i<950;i++){
 c.step(1,i<600,config);
 const m=frame(-114,10,{creek:c});
 if(m.has("creek-low")&&m.has("creek-flood"))blending++;
 peak=Math.max(peak,m.get("creek-flood")?.gain??0);
}
console.log({blending,peak});assert(blending>0&&peak>.3);
assert(!frame(0,10,{creek:c}).has("creek-flood"));
const car=new Hoist();
for(const command of ["gateA","up","gateB","down"] as const)for(let i=0;i<880;i++){
 car.tick(command);const {gateA,gateB,floor}=car;
 frame(hoist.x,hoist.y,{car:{gateA,gateB,floor}},floor);
}
assert.equal(shots.filter(id=>id==="hoist-gate").length,2);
const ferry=new Berth(true,true),g=practice(["flatbed","pumper"],site());
Object.assign(g.units[0].c.pose,{x:500000,y:-510000,h:-90});
let sliding=0;
for(let i=0;i<2400;i++){
 ferry.begin(g.units);
 const ramp=ferry.rampSound;
 if(frame(500,-545,{ramp}).has("scrape-steel")){assert(ramp);sliding++}
}
console.log({sliding});assert(sliding>0);assert.equal(shots.filter(id=>id==="ferry-ramp").length,1);
assert(!frame(500,-545).has("scrape-steel"));
console.log("PASS real ferry mechanism, car, creek and controlled listener changes");
