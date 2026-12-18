import {Race,Key} from "../prix/race";
import {survey} from "../prix/course";
import {field} from "../items/road";
import {readBeam} from "../items/dispatch";
import {rules} from "../items/rules";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
const fit=survey(),cfg={seed:640,round:1,human:true,pick:"flatbed",items:true};
const {laser,front,back}=rules.keys;
function two(){
 const race=new Race(cfg,fit);
 for(const r of race.runners){
  r.c.human=r.i===0;r.pace=1;r.gate=1;r.verified=1;r.route=0;r.stamp=r.receipts[1][0].id;r.mm=35000;r.speed=8000;
  if(r.i>1)r.start=9999;
 }
 race.runners[1].mm=55000;return race;
}
const cup=new Race({...cfg,cup:true},fit);assert(!cup.items);
for(const pick of ["walker","chair"]){
 const a=new Race({...cfg,pick},fit);
 assert.equal(a.items!.kits[0].laser,2);assert.equal(a.items!.kits[0].foam,0);
 a.step(front|back);assert.equal(a.items!.walls.length,0);
}
const locked=two(),v=locked.runners[1],stock=locked.items!.kits;
locked.step(laser|Key.Gas);assert.equal(stock[0].laser,1);assert.equal(stock[0].lock?.target,1);
for(let i=1;i<=30;i++)locked.step(Key.Gas);
const tag=locked.events.find(e=>e.kind==="tag"&&e.i===0)!;assert.equal(tag.tick,30);
const b=tag.beam!;assert(readBeam(locked.pitMatch,fit,b));
assert(!readBeam(locked.pitMatch,fit,{...b,heading:b.heading+21}));
assert(!readBeam(locked.pitMatch,fit,{...b,to:{...b.to,x:b.from.x+36001}}));
const x=(b.to.x+b.from.x)/2;
assert(!readBeam(locked.pitMatch,fit,{...b,live:[{id:"screen",kind:"box",x:[x-100,x+100],y:[0,20000],z:[0,20000],grade:"exact"}]}));
let arrived=v.speed<=rules.laser.cap?tag.tick:-1;
while(locked.tick<195){
 const t=locked.tick,speed=v.speed;locked.step(Key.Gas);
 assert(speed-v.speed<=v.c.def.accel*1.65/60+1e-6);
 if(v.speed<=rules.laser.cap&&arrived<0)arrived=t;
 if(arrived>=0&&t<=arrived+120)assert(v.speed<=rules.laser.cap,JSON.stringify({arrived,t,speed:v.speed,kit:stock[1],tag}));
}
assert(arrived>=0&&v.speed>rules.laser.cap);
assert.equal(locked.events.filter(e=>e.kind==="tag"&&e.target===1).length,1);
const forward=two();forward.runners[1].start=9999;forward.runners[1].mm=190000;
forward.step(Key.Gas|front);assert.equal(forward.items!.walls.length,1);
const pass=forward.items!.walls[0].pass;
assert.equal(field(fit,pass.site,true)!.proofs[0].width,12200);
const reverse=two();reverse.runners[0].mm=110000;reverse.runners[1].mm=190000;
reverse.step(back);assert(reverse.items!.walls[0].pass.site.mm<110000);
const refuse=two();refuse.step(front);assert(!refuse.items!.walls.length);
assert.equal(refuse.items!.kits[0].foam,1);assert(refuse.events.some(e=>e.kind==="refusal"));
// The cache is split by policy. A valid historical proof never authorizes a
// current wall or driving envelope over the movable support.
const bridgeSlot={gate:1,lane:0,mm:170000};
assert(field(fit,bridgeSlot,true,false));
assert.equal(field(fit,bridgeSlot,false,true),null);
assert(field(fit,bridgeSlot,false,false));
const short=two();short.step(back);assert.equal(short.items!.walls.length,0);
assert(!field(fit,{gate:6,lane:0,mm:60000},true));
const reload=two();const pad=reload.items!.pads[0],a=reload.runners[0];a.mm=pad.mm-10;
reload.items!.kits[0].laser=0;reload.step(Key.Gas);assert.equal(reload.items!.kits[0].laser,1);
assert.equal(pad.ready,480);
const rear=reload.runners[7];rear.start=0;rear.mm=pad.mm-10;reload.items!.kits[7].laser=0;
for(let j=1;j<7;j++)reload.runners[j].mm=pad.mm+5000;
reload.step(Key.Gas);assert.equal(reload.items!.kits[7].laser,0);rear.mm=pad.mm-10;
// Native rank from last completed gate, independent of instantaneous progress.
for(const r of reload.runners){r.gate=0;reload.items!.crossGate(r);r.gate=1}
reload.tick=480;reload.step(Key.Gas);assert.equal(reload.items!.kits[7].laser,3);
console.log("Cup, foot and chair, lock, beam negatives, bounded braking, 120-tick hold, immunity, forward/back foam, refusal, widest sweep, P1/P8 + 480-tick pad passed");
if(process.argv[2]){
 const tape=JSON.parse(readFileSync("Finish.json","utf8"));
 const trace=JSON.parse(gunzipSync(readFileSync("proof/items-ticks.json.gz")).toString());
 for(let trial=0;trial<2;trial++){
  const r=new Race(tape.config,fit,"","archive-items1");
  for(const n of tape.inputs){r.step(n);r.sync();assert.equal(r.fingerprint(),trace[r.tick-1],"tick "+r.tick)}
  assert(r.done);assert.deepEqual(JSON.parse(JSON.stringify(r.events)),tape.events);assert.equal(r.fingerprint(),tape.final);
  console.log("Node",trial+1,"matched Chrome",r.tick,"ticks",r.events.length,"events",r.fingerprint());
 }
}
