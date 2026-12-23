import assert from 'node:assert/strict';
import {Bowl} from '../station9/bowl';
import {encode,restore} from '../station9/shift';
const t={x:1.938,y:.102,h:181.47*Math.PI/180,v:0};
const j=new Bowl();
for(const cast of [false,true]){
 assert.ok(j.action(t,cast));while(j.busy)j.tick(t);
}
const l=j.tooth!.loader;l.active=true;
const cycle=(drop=false)=>{
 l.begin(j,t,drop);assert.ok(l.cycle);
 for(let i=0;i<110;i++)l.step(j,t,0,0);
 j.tooth!.check(j);
};
cycle();assert.equal(l.held,j.tooth!.removedML);assert.ok(l.held>0);
const raw=encode(j),k=new Bowl();restore(k,raw);
assert.deepEqual(k.tooth!.loader.record(),l.record());
assert.equal(k.tooth!.removedML,l.held);
assert.throws(()=>restore(new Bowl(),raw.replace('"held":'+l.held,'"held":1')));
cycle(true);assert.equal(l.held,0);assert.equal(j.piles.length,1);
cycle();assert.equal(l.held,k.tooth!.loader.held);
l.begin(j,t);assert.equal(l.cycle,0);
console.log("Scoop, restore, tamper rejection, set down, rescoop and off-target refusal passed",l.held);

