import assert from "node:assert/strict";
import {Grid} from "../net/race";
import {Race} from "../prix/race";
import {rules,version,validKey,type Frame,type Plan,type Keys} from "../net/protocol";

const plan:Plan={version,rules,seed:5308,seats:[0,1,2,3,4,5,6,7],limit:36000};
const authoritative=new Grid(plan);
const next=():Frame=>{
 const keys=authoritative.runners.map(r=>{
  const k=Race.prototype.bot.call(authoritative,r),held=k&15;
  assert(validKey(k));
  return [k,held,held] as Keys;
 });
 return {seq:authoritative.tick/3,keys,idle:0};
};
while(authoritative.runners[0].verified<3&&!authoritative.done&&authoritative.tick<24000)authoritative.play(next());
assert.equal(authoritative.runners[0].verified,3);
const tick=authoritative.tick,snapshot=JSON.parse(JSON.stringify(authoritative.snapshot()));
const restored=new Grid(plan);restored.restore(snapshot);
assert.equal(restored.fingerprint(),authoritative.fingerprint(),"restored hash before first new control");
const count=200;
for(let i=0;i<count;i++){
 const f=next(),hashes=authoritative.play(f),other=restored.play(f);
 assert.deepEqual(other,hashes,"at ticks "+(tick+i*3+1)+"–"+(tick+(i+1)*3));
}
console.log(JSON.stringify({plan:"row-gp/2",seed:plan.seed,snapshotTick:tick,acceptedGatesAtSnapshot:3,exactSuffixTicks:count*3,final:restored.fingerprint()}));
