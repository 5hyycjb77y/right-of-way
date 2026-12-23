import {site,spawn,pose} from "../station9/site";
import {practice} from "../machines/free";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const world=site(true),g=spawn(practice(["flatbed","pumper"],world)),u=g.units[0],p=()=>pose(u),berth=world.surface;
import {ImpactRow} from "../station9/impact";
import {SalvageDrive} from "../station9/salvage-drive";
import {roofDrive} from "../station9/roof-drive";
import {contactResponse} from "../station9/contacts";
const row=new ImpactRow(world),shed=new SalvageDrive(world),ct=contactResponse(world),jump=roofDrive(g,world,shed);
let holds=0;
const step=(throttle=0,steer=0)=>{
 const start=g.match.log.length,speeds=g.units.map(x=>x.c.v);
 jump.step([{throttle,steer},{}]);
 row.step(g,start,speeds);shed.step(g,start,speeds);ct.step(g,start,speeds);
 if(u.until===g.match.tick+44&&!holds++)console.log("first hold",g.match.tick,p().y,berth.current?.pairs.filter((x:any)=>x.gap<1).map((x:any)=>[x.site,x.zone,x.gap]));
 assert.ok(p().supported);
};
const creep=process.argv.includes("--creep");
u.c.pose.h=0;
for(const [n,t,s] of JSON.parse(readFileSync("checks/out/inlet-drive.json","utf8")))for(let i=0;i<n;i++)step(t,s);
console.log("quay",g.match.tick,p(),berth.run.tick);
assert.ok(p().y< -520&&u.c.v===0);
for(let i=0;i<1800&&!berth.run.released;i++)step();
assert.ok(berth.run.released);
for(let i=0;i<1500&&p().y> -564;i++){
 const h=p().h+Math.PI/2, target=Math.max(-.065,Math.min(.065,(500-p().x)*.17));
 step(creep?.18:u.c.v<2400?1:0,Math.abs(h-target)<.004?0:Math.sign(target-h));
 if(i%180===0)console.log(i,p().x,p().y,u.c.v,u.notice,berth.current?.tyres.map((t:any)=>t.owner));
}
for(let i=0;i<60;i++)step();
console.log("park",p(),u.notice,berth.current?.tyres.map((t:any)=>t.owner));
assert.ok(berth.current?.tyres.every((t:any)=>t.owner==="deck"));
const height=p().z;
for(let i=0;i<180;i++)step();
assert.notEqual(p().z,height);
if(process.argv.includes("--ride")){
 assert.equal(berth.trip,0);
 for(let i=0;i<620&&p().y> -573;i++)step(u.c.v<1900?1:0);
 for(let i=0;i<400&&!berth.trip;i++)step();
 console.log("secured",p(),berth.trip,berth.hint());
 assert.equal(berth.trip,1);
 const start=p().y;
 let peak=0,slip=0;
 for(let i=0;i<5000&&berth.trip;i++){
  step(i%120<60?1:-1,1);
  assert.ok(berth.current.solved&&berth.current.tyres.every((t:any)=>t.owner==="deck"));
  assert.equal(u.c.v,0);
  peak=Math.max(peak,berth.shift);
  slip=Math.max(slip,Math.abs(p().y-start+berth.shift));
 }
 console.log("voyage",{peak,slip,returned:berth.returned});
 assert.ok(peak===171&&slip<.13&&berth.returned);
 for(let i=0;i<1400&&!berth.run.released;i++)step();
 assert.ok(berth.run.released);
}
for(let i=0;i<1600&&p().y< -537;i++){
 const h=p().h+Math.PI/2, target=Math.max(-.065,Math.min(.065,(p().x-500)*.17));
 step(creep?-.4:u.c.v> -2100?-1:0,Math.abs(h-target)<.004?0:Math.sign(h-target));
}
for(let i=0;i<40;i++)step();
console.log("ashore",p(),u.notice);
assert.ok(p().y> -540&&u.c.v===0);
console.log("holds",holds);
assert.equal(holds,0,"round trip must not need a contact hold");
assert.equal(g.match.log.length,0);
