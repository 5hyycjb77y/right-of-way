// zsh checks/run.sh xl-ride-audio
import assert from "node:assert/strict";
import {Stage,type Frame} from "../voice/xl-stage";
import {recorded,type FX} from "../voice/xl-bank";
import {impactSlot,knock} from "../voice/xl-impact";
import {contactResponse} from "../station9/contacts";
import {practice,site,type Site} from "../machines/free";

assert.equal(Object.keys(recorded).length,70);
const events:FX[]=[];
let playing:FX[]=[];
const stage=new Stage({fx:id=>events.push(id),speak(){},loops:m=>playing=[...m.keys()]});
const p={x:0,y:0,z:0,speed:0};
let tick=0;
const frame=(f:Partial<Frame>)=>stage.frame({...p,...f},tick++/60);
for(const ride of ["ambulance","pumper"] as const){
 for(const speed of [0,1,10,20,0,-1,0]){
  frame({ride,speed});assert(!playing.includes("ambulance-siren")&&!playing.includes("pumper-pump"));
 }
 frame({ride,siren:true,pump:true});
 assert.equal(playing.includes("ambulance-siren"),ride==="ambulance");
 assert.equal(playing.includes("pumper-pump"),ride==="pumper");
 frame({});assert(!playing.includes("ambulance-siren")&&!playing.includes("pumper-pump"));
}
frame({ride:"hazmat"});events.length=0;
frame({ride:"hazmat",q:{lamp:1}});assert.equal(events.length,0);
frame({ride:"broom",q:{spin:1,fan:1}});
assert(playing.includes("broom-brush")&&playing.includes("broom-fan"));
frame({ride:"mixer",q:{drum:1}});assert(!playing.includes("broom-brush")&&playing.includes("mixer-drum"));
frame({ride:"mixer",q:{drum:0}});assert(!playing.includes("mixer-drum"));
frame({ride:"pumper",q:{ladder:.5}});frame({ride:"pumper",q:{ladder:.6}});
assert(playing.includes("pumper-ladder"));
frame({ride:"pumper",q:{ladder:.6}});assert(!playing.includes("pumper-ladder"));
console.log("PASS silent travel, isolated switches, stop on exit, held ladder, lamp, brush, fan and drum");
for(const [target,slot] of Object.entries({
 "Neon scaffold 1":"hit-scaffold","Neon pallet-load 3":"hit-pallet","Neon barrel 2":"hit-barrel",
 "Neon steel light-tree 11":"knock-steel","Neon tyre-wall 14":"knock-dull",
 "Open container":"hit-container","Cone":"hit-cone","west wing":"hit-wall","Chester rail 0":"knock-steel",
 "east fence":"knock-steel","Salvage 01":"knock-steel","Light mast":"knock-steel","Cable reel":"knock-wood",
 "Sand bins":"knock-steel","Loading arch":"knock-steel",'["crew","Teal","body"]':"knock-steel",
 "Tree 82":"knock-wood","glass":"knock-glass","Timber":"knock-wood","Crates":"knock-wood","unknown":"knock-dull"})){
 assert.equal(impactSlot(target),slot);
 for(const rate of [44100,48000])for(const i of [1,2,3]){
  const data=knock(impactSlot(target),rate,i);
  if(!slot.startsWith("knock-"))assert.equal(data,undefined);
  else {assert(data);assert(data.some(x=>Math.abs(x)>.1));assert(data.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))}
 }
 console.log(target,slot);
}
// Fixture boxes with D's exact labels. Use actual driving, swept contact and
// response. This is a compatibility test independent of the dressing patch.
for(const target of ["Neon scaffold 1","Neon barrel 2","Neon pallet-load 3","Neon steel sign 4","Wood panel","Glass panel"]){
 const world:Site={base:site().base,obstacles:[{kind:"box",id:target,x:[34080,36080],y:[-1500,1500],z:[0,3600]}]};
 const g=practice(["flatbed"],world),c=g.units[0].c,contacts=contactResponse(world);
 Object.assign(c.pose,{x:0,y:0,h:0});
 for(let i=0;i<600&&!contacts.last;i++){
  const from=g.match.log.length,speeds=[c.v];
  g.step([{throttle:1}]);contacts.step(g,from,speeds);
 }
 const hit=contacts.last;assert(hit,target);assert.equal(hit.target,target);
 events.length=0;stage.hit(hit.target,{x:hit.east,y:hit.north,z:hit.up},hit.speed);
 assert.deepEqual(events,[impactSlot(target)]);
 console.log("witness",hit.tick,hit.speed,target,events[0]);
}
