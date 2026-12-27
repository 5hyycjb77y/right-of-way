import assert from 'node:assert/strict';
import {stage} from './klitsa-trip';
const s=stage(true);
Object.assign(s.truck.c.pose,{x:500000,y:-535000,h:-90});
let last=-1;
s.watch=()=>{
 if(!s.berth.active||s.berth.run.released)return;
 const pct=Math.floor(Math.min(s.berth.run.gq,s.berth.run.gd)*100);
 const text=s.berth.hint();
 if(pct>last&&+pct%10===0){console.log(s.game.match.tick,text);last=pct}
 assert(text.includes(pct+"%"),text);
};
assert(s.wait(2200,()=>s.berth.run.released));
assert(last>=50);
assert.match(s.berth.hint(),/Green/);
s.watch=()=>{};
assert(s.berth.depart().length>0);
assert(!s.berth.asked);
assert(s.roll(1,.18,()=>s.p().y<=-572.6));
assert(s.wait(400,()=>s.berth.parked>0));
assert.deepEqual(s.berth.depart(),[]);
assert(s.berth.asked);s.step();
assert(s.berth.trip>0);
console.log('Signal rejected on land. Accepted on deck at tick',s.game.match.tick);
