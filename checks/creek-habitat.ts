import assert from "node:assert/strict";
import {creek,initial,low,high} from "../station9/creek";
import {bankPlants} from "../station9/creek-life";
import {X,channel,bridge,boards,roads,radius,invert,grade,creekEnabled,spans} from "../station9/creek-grade";
import map from "../station9/woodland.json";

const base="?map=works-xl&mode=solo&shift=free";
for(const [query,wanted] of [[base,true],[base+"&creek=0",false],[base+"&weather=0",false],
 [base+"&weather=1&creek=1",true],[base.replace("solo","pair"),false],[base.replace("free","ranked"),false]] as const){
 Object.assign(globalThis,{location:{search:query}});
 assert.equal(creekEnabled(),wanted);
}
for(const light of [true,false]){
 const plants=bankPlants(map.catalog,light);
 assert.deepEqual(plants,bankPlants(map.catalog,light));
 for(const p of plants){
  const m=map.catalog[p.model];
  assert.equal(p.art,m.art);
  if(m.kind==="soft")continue;
  assert(Math.abs(p.x-X)+m.radius<8,p.id);
  assert(Math.abs(p.y-bridge.north)>bridge.half+m.radius,p.id);
  assert(Math.abs(p.y-boards)>m.radius,p.id);
  for(const r of roads)assert(Math.abs(p.y-r)>radius(r)+m.radius,p.id);
 }
 console.log({light,plants:plants.length});
}
assert(initial.every(v=>Number.isSafeInteger(v)&&v>0));
for(let n=-470;n<=470;n+=.5){
 const {width,centre,scour}=channel(n);
 assert(Math.abs(centre)+width<4);
 assert(Math.abs(grade(X+centre,n)-invert(n)+scour)<1e-8);
 for(const s of [-1,1])assert(Math.abs(grade(X+centre+s*width,n)-invert(n))<1e-8);
}
for(const sea of [low,high]){
 const c=creek(),clearances=roads.map(()=>Infinity);
 let deck=Infinity,ramp=Infinity;
 for(let t=0;t<2400;t++){
  c.step(1,t<600,{soak:25,sea,blocked:false,boards:true,large:false});
  const b=c.books();
  assert.equal(b.input+b.tide,b.channel+b.verge+b.soil+b.out);
  assert(!c.flood());
  for(const [k,r] of roads.entries())for(const sign of [-1,1]){
   const level=invert(r+sign*radius(r))+c.depth[sign>0?k:k+1];
   clearances[k]=Math.min(clearances[k],.035-level);
  }
  deck=Math.min(deck,bridge.rise-invert(bridge.north+bridge.half)-c.depth[2]);
  for(const span of spans)ramp=Math.min(ramp,span.z-span.drop-invert(span.y+span.length)-c.depth[2]);
 }
 console.log({sea,clearances,deck,ramp});
 assert(clearances.every(h=>h>0)&&deck>0&&ramp>0);
 assert(bridge.offset-bridge.half>8);
}
