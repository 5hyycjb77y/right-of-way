import assert from 'node:assert/strict';
import {trail,edge,onFoot} from '../station9/trail-guide';
import {rests} from '../station9/chester-path';
import {inside} from '../station9/inlet';
let rest=0,prev=Infinity;
for(const [x,y] of trail){
 const hint=onFoot(x,y,0),d=Number(hint.match(/Trail (\d+) m/)?.[1]??0);
 const num=Number(hint.match(/Rest (\d+)/)?.[1]);
 if(num>rest){assert.equal(num,rest+1);rest=num;console.log(x,y,hint)}
 assert(d<=prev,hint);prev=d;
}
assert.equal(rest,rests.length);
assert.match(onFoot(470,-547,-Math.PI),/Quay sign/);
assert.match(onFoot(164,-569,-Math.PI/2),/Family lantern ↑/);
assert.match(onFoot(146,-614.2,Math.PI),/Family table ↑/);
assert(!inside(320,-700,.3));
assert.match(edge(320,-699),/head north/);
assert(!edge(500,-784));
console.log(trail.length,"guide points in order. No road diversion. Edge at -700 confirmed.");
