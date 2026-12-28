import assert from "node:assert/strict";
import * as T from "three";
import {creek,low} from "../station9/creek";
import {retention} from "../station9/ditch-retention";
import {retainedGrade,triangleStorage} from "../station9/retained-grade";
import {mountDitch} from "../station9/ditch-view";
import {approaches,survey} from "../station9/ditch-grade";
const cfg={soak:25,sea:low,blocked:false,large:true,boards:true};
assert.equal(triangleStorage(1,0,0,0,1),1);
assert.equal(triangleStorage(1,0,1,1,.5),1/24);
for(const jobs of [false,true]){
 const pools=retention(jobs),c=creek(pools);
 const views=approaches(jobs).map((d,i)=>{
  const tin=survey(d),bank=pools.banks[i];
  const xyz=tin.points.flatMap(({easting:x,northing:y})=>[x,tin.floor(x,y),-y]);
  const model=retainedGrade(d,bank,xyz,tin.faces);
  xyz[1]+=.0001;assert.throws(()=>retainedGrade(d,bank,xyz,tin.faces));
  for(const cell of model.cells){
   for(const fraction of [0,.1,.5,.95,1]){
    cell.cell.held=Math.round(cell.cell.capacity*fraction);
    assert(Math.abs(cell.ul(cell.level())-cell.cell.held)<=.501);
   }
   cell.cell.held=0;
  }
  return mountDitch(new T.Group(),d,bank);
 });
 const check=()=>{
  const b=c.books();
  assert.equal(b.input+b.tide,b.out+b.soil+b.verge+b.channel);
  assert(b.verge>=pools.total());
 };
 const restore=()=>{
  const next=creek(retention(jobs));
  const a=JSON.parse(JSON.stringify(c.save()));
  assert(next.resume(a));
  assert.deepEqual(next.save(),c.save());assert.deepEqual(next.books(),c.books());
  assert.deepEqual(next.depth,c.depth);assert.deepEqual(next.ditch,c.ditch);
  return next;
 };
 const dry=()=>views.forEach((v,i)=>{
  v.update(0,6000);
  const s=v.inspect(),b=pools.banks[i];
  assert.equal(s.held,b.total());assert(!s.joined);
  assert.equal(s.isolated,b.cells.filter(x=>x.held).length);
  assert.equal(v.root.children.find(k=>k.name.endsWith("retained water"))!.visible,b.total()>0);
  assert.equal(v.inspect(0).isolated,0);
 });
 dry();
 const start=c.save();c.step(600,true,{...cfg,soak:100});check();dry();assert.equal(pools.total(),0);
 assert(c.resume(start));
 let replay=restore();
 for(let i=0;i<2400;i++){
  c.step(1,i<600,cfg);replay.step(1,i<600,cfg);check();assert.deepEqual(c.save(),replay.save());
  if([0,43,590,625,1800].includes(i))replay=restore();
 }
 dry();
 const full=pools.total();
 assert(full>0);assert.equal(c.books().verge,full);
 for(const b of pools.banks)for(const p of b.cells)assert.equal(p.capacity,p.held);
 console.log(jobs?"Job":"Trip",pools.banks.map(b=>[b.side,b.cells.length,b.total()]),full,"µL");
 const before=c.save();
 for(const f of [(v:any)=>v.pools.model="changed",(v:any)=>v.pools.held[0][0]++,(v:any)=>v.input--,(v:any)=>v.soil.pop(),(v:any)=>v.pools.pump=4,(v:any)=>v.rain=1]){
  const copy=structuredClone(before);f(copy);
  assert(!c.resume(copy));assert.deepEqual(c.save(),before);
 }
 const sw=pools.banks[0].total();pools.select(0);c.step(12,false,cfg);
 assert.equal(full-pools.total(),600000);assert.equal(pools.pumped,600000);
 replay=restore();
 for(let i=0;i<300;i++){
  c.step(1,false,cfg);replay.step(1,false,cfg);assert.deepEqual(c.save(),replay.save());check();
 }
 assert.equal(pools.total(),full-sw);assert.equal(pools.pumped,sw);assert.equal(pools.pump,-1);
 dry();replay=restore();
 for(let i=0;i<2400;i++){
  c.step(1,i<600,cfg);replay.step(1,i<600,cfg);assert.deepEqual(c.save(),replay.save());check();
 }
 assert.equal(pools.total(),full);assert.equal(pools.pumped,sw);dry();
}
console.log("Civil spill volumes, partial sections, two storms, dry control, pump, exact balance and resume passed.");
