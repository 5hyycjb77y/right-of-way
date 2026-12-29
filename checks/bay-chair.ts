// A stopped wheelchair can extend into a moving door even when its axle is clear.
// Reproduce the on-foot tick order. Check the occupied layers independently in world millimetres.
import "./xl-globals";
import assert from "node:assert/strict";
import {CHAIR_LAYERS,chairStep} from "../avatar/wheelchair";
import {Doorkeeper,type Person} from "../station9/doorkeeper";
import {keepOff,leafBoxes,leaves,room,travelTicks,wallLine,type XY} from "../station9/bay-door";
import {floorAt,footing} from "../station9/footing";
import {Roll} from "../station9/roll";
import marks from "../station9/doors.json";

const north=Math.PI/2,openTicks=travelTicks+2;
function plans(p:Person){
 const h=p.chairHeading!,c=Math.cos(h),s=Math.sin(h);
 return CHAIR_LAYERS.map(l=>[[0,0],[1,0],[1,1],[0,1]].map(([i,j]):XY=>
  [1000*p.x+l.x[i]*c-l.y[j]*s,1000*p.y+l.x[i]*s+l.y[j]*c]));
}
function gap(i:number,q:number,parts:XY[][]){
 return Math.min(...leaves(i,q).flatMap(l=>parts.map(b=>room(l.corners,b))));
}
function test(i:number){
 const gate=new Doorkeeper(),door=gate.doors[i],x=marks[i].x;
 const step=(p?:Person)=>{gate.people=p?[p]:[];gate.begin([])};
 const run=(n:number,p?:Person)=>{for(let j=0;j<n;j++)step(p)};
 const full=()=>{gate.command(i,"open");run(openTicks);assert.equal(door.q,1)};
 const empty=()=>{gate.command(i,"shut");run(openTicks);assert.equal(door.q,0)};
 function occupied(p:Person){
  const parts=plans(p);
  let least=Infinity;
  for(let j=0;j<openTicks;j++){
   step(p);least=Math.min(least,gap(i,door.q,parts));
  }
  assert(least>=keepOff-1e-6,"door "+i+" swept to "+least+" mm of "+p.id);
  assert.equal(door.held,p.id,JSON.stringify({p,door,least}));
  assert.equal(chairStep({x:p.x*1000,y:p.y*1000,headingDeg:p.chairHeading!*180/Math.PI},
   {kind:"roll",length:-1},leafBoxes(i,door.q)).state,"clear");
  gate.command(i,"open");
  for(let j=0;j<openTicks;j++){step(p);assert(gap(i,door.q,parts)>=keepOff-1e-6)}
  assert.equal(door.q,1);assert.equal(door.held,null);
 }
 full();
 // Roll to the stop rather than placing the chair inside a leaf.
 const rolling=new Roll();let pos={x,y:43,z:floorAt(x,43)!},h=north;
 const chair=()=>({id:"operator",x:pos.x,y:pos.y,chairHeading:h});
 const stop=(p:{x:number;y:number})=>gate.stops(p.x,p.y);
 for(let j=0;j<176;j++){
  step(chair());
  ({pos,heading:h}=rolling.step(pos,h,0,j<140?1:0,false,footing,stop));
 }
 assert.equal(rolling.v,0);assert(rolling.fits(pos,h,footing,stop));
 const p=chair(),d=wallLine-1000*p.y;
 assert(d>570&&d<590);
 gate.press(i);assert.equal(door.hold,"shut");occupied(p);
 // An old shut save must open around a chair even when its axle is outside.
 empty();const saved=gate.save();
 for(const input of [saved,undefined]){
  gate.load(input,[],[p]);assert(gap(i,door.q,plans(p))>=keepOff);
 }
 // Keep standing players, an outward-facing chair and a sideways chair distinct.
 for(const chairHeading of [undefined,0,-north,Math.PI]){
  full();gate.command(i,"shut");run(openTicks,{...p,chairHeading});assert.equal(door.q,0);
 }
 // In auto an occupant keeps the opening. Leaving lets it close, and a return interrupts it.
 for(const chairHeading of [0,Math.PI]){
  full();gate.command(i,"auto");
  const across={...p,y:wallLine/1000,chairHeading};
  run(240+openTicks,across);assert.equal(door.q,1);
  run(240+90);assert(door.q>0&&door.q<1);
  const stopped=door.q;
  run(90,across);assert(door.q>=stopped);
  assert(gap(i,door.q,plans(across))>=keepOff);
  run(240+openTicks);assert.equal(door.q,0);
 }
 full();gate.command(i,"auto");run(245);
 const closing=door.q;assert(closing>0&&closing<.44&&gap(i,closing,plans(p))>=keepOff);
 run(80,p);assert(door.q>closing);assert(gap(i,door.q,plans(p))>=keepOff);
 empty();
 // A moving operator triggers the normal automatic opening without a manual command.
 for(const sign of [1,-1]){
  gate.command(i,"auto");
  const roll=new Roll();let a={x,y:sign===1?40:51,z:floorAt(x,sign===1?40:51)!},heading=sign*north;
  for(let t=0;t<1000&&sign*(a.y-46.323)<4;t++){
   const who={id:p.id,x:a.x,y:a.y,chairHeading:heading};
   step(who);
   ({pos:a,heading}=roll.step(a,heading,0,sign,false,footing,stop));
   assert(gap(i,door.q,plans({...who,x:a.x,y:a.y,chairHeading:heading}))>=-1e-6);
  }
  assert(sign*(a.y-46.323)>=4,"chair stuck at "+a.y);
  run(240+openTicks+2);assert.equal(door.q,0);
 }
 assert(gate.doors.every(d=>!d.q&&!d.held));
}
for(let i=0;i<marks.length;i++)test(i);
console.log("Five bays passed. Manual and automatic holds, reopening, old saves, clear controls and both travel directions.");
