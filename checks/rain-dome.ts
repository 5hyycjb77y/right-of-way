// zsh heavy.sh zsh checks/run.sh rain-dome
import assert from "node:assert/strict";
import {gunzipSync} from "node:zlib";
import {readFileSync} from "node:fs";
import {createUnit} from "../machines/free";
import {bind,clearRig,grade,step} from "../station9/rain-dome/state";
import {read,CENTRE} from "../station9/rain-dome/dome-pack";
import {contacts} from "../station9/rain-dome/dome-contacts";
const b=gunzipSync(readFileSync("station9/rain-dome/data/dome-contacts.bin"));
const c=contacts(read(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)));
const {x,y}=CENTRE;
assert.equal(grade(x,y),undefined);bind(c);
assert.equal(grade(x,y),-7.315);
assert.equal(step(x,y,-7.315,.28),-7.315);
assert.equal(grade(73,10),undefined);
assert.equal(grade(x+166,y),0);
for(const t of ["flatbed","pumper","pickup"] as const){
 const u=createUnit(t,0);
 for(let i=1900;i>=0;i--){
  Object.assign(u.c.pose,{x:x*1000+i*100,y:y*1000,h:180});
  assert(clearRig(u),t+" at "+i/10);
 }
 console.log(t,"1901 clear centreline samples");
}
const truck=createUnit("flatbed",0);
Object.assign(truck.c.pose,{x:(x+83)*1000,y:y*1000,h:180});
assert(clearRig(truck));
truck.c.def={...truck.c.def,layers:truck.c.def.layers.map(l=>({...l,z:[l.z[0],6300]}))};
assert(!clearRig(truck),"overheight control under the stands");
Object.assign(truck.c.pose,{x:(x+100)*1000,y:(y+12)*1000});
assert(!clearRig(truck),"off-ramp control");
bind();
assert.equal(grade(x,y),undefined);
console.log("PASS field, step, apron, overheight, off-ramp and unbound controls");
