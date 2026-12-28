// zsh heavy.sh zsh checks/run.sh basins
import assert from "node:assert/strict";
import {to} from "../../../moves-answer/packages/bim-units/src/quantity";
import {decodeGradingRecord,type TinFace} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import {cutFillBetween} from "../../../moves-answer/packages/bim-pack-civil/src/tin-volume";
import {wetPaths} from "../station9/wet-paths";
import {twoBasins} from "../station9/two-basins";
import {advance,makeSite,setDepth,sum,addRunon} from "../station9/flood-engine/water.mjs";
import {X} from "../station9/creek-grade";
import {approaches} from "../station9/ditch-grade";
import {mountDitch} from "../station9/ditch-view";
import * as T from "three";

// Two closed bowls with low points 6 and 8, sharing saddle 7. Heights in mm.
// The perimeter stands at 200. Cutting either basin at 100 mm gives a
// 1.25 m² footprint and a pyramid of volume 1.25 × .1 / 3 cubic metres.
const z=[200,200,200,200,200,200,0,100,0,200,200,200,200,200,200];
const faces:TinFace[]=[];
for(const a of [6,8]){
 const ring=[-6,-5,-4,1,6,5,4,-1];
 ring.forEach((b,i)=>faces.push({a,b:a+b,c:a+ring[(i+1)%8]}));
}
function surface(side:number,h?:number){
 const points=z.map((mm,i)=>({id:String(i),easting:i%5,northing:Math.floor(i/5),elevation:(h??mm)/1000}));
 const result=decodeGradingRecord({id:"test",name:"test",linearUnit:"m",sourceLinearUnit:"meter",role:"proposed",points,faces:faces.filter(f=>f.a===side)});
 if(!result.ok)throw Error(result.reason);
 return result.surface;
}
function storage(side:number,mm:number){
 const r=cutFillBetween(surface(side),surface(side,mm));
 assert.deepEqual(r.issues,[]);
 return to(r.fill,"m3")*1000;
}
const scan=wetPaths(z.length,faces,[6]);
const reverse=wetPaths(z.length,[...faces].reverse().map(({a,b,c})=>({a,b:c,c:b})),[6]);
for(const height of [70,100,130]){
 for(const offset of [-1,0,1]){
  const head=z.map((h,i)=>height+offset-(i===7?height:h));
  const r=scan(head);
  assert.equal(r.joined,1);assert.equal(r.isolated,offset>0?0:1);
  assert.equal(r.kind[8],offset>0?1:2);assert.deepEqual(reverse(head),r);
 }
}
assert.throws(()=>scan([]));assert.throws(()=>scan(z.map(()=>NaN)));
assert.throws(()=>wetPaths(3,[{a:0,b:1,c:3}],[0]));
assert.deepEqual(Array.from(wetPaths(6,[{a:0,b:1,c:2},{a:3,b:4,c:5}],[0])([1,1,1,1,1,1]).kind),[1,1,1,2,2,2]);
const trapped=storage(8,100);
for(const [i,[a,b]] of [[99,0],[100,0],[101,101],[99,100],[0,100],[0,99]].entries()){
 const r=twoBasins(100,i);
 assert.equal(r.linked,i===2);assert.equal(r.retained,i===3||i===4);
 assert.equal(r.left,a);assert.equal(r.right,b);
 assert(Math.abs(r.a-storage(6,a))<1e-9&&Math.abs(r.b-storage(8,b))<1e-9);
}
for(let ridge=70;ridge<=130;ridge++){
 const up=twoBasins(ridge,0),down=twoBasins(ridge,3);
 assert.equal(up.linked,ridge<99);
 assert.equal(down.right,ridge<99?99:ridge<101?ridge:0);
 assert.equal(down.a,up.a);
}
assert.throws(()=>twoBasins(NaN,0));assert.throws(()=>twoBasins(100,6));
assert(Math.abs(trapped-125/3)<1e-9);
assert(Math.abs(storage(6,99)-40.429125)<1e-9);
assert(Math.abs(storage(6,101)+storage(8,101)-85.85835)<1e-9);
// Pulse a square-cell grid separately. It shares the ridge elevations,
// not the TIN storage curve. Check connectivity and every microlitre.
const grid=()=>makeSite({nx:5,ny:3,dx:1,zM:z.map(mm=>mm/1000),stepMs:25});
for(const h of [99,100,101]){
 const s=grid();
 setDepth(s,6,h/1000);
 const start=sum(s.V);
 for(let i=0;i<400;i++){
  assert.equal(advance(s,25).residual,0);
  assert.equal(sum(s.V),start);
 }
 assert.equal(s.V[8]>0,h>100);
 console.log(h,"mm, far cell after 10 s",s.V[8],"µL");
}
const rain=grid();
addRunon(rain,{cell:8,m3S:.001});
assert.equal(advance(rain,10000).residual,0);
assert.equal(rain.V[6],0);assert.equal(rain.V[8],10000000);
assert.equal(scan(Array.from(rain.V)).kind[8],2);

// Cross-check the display with an independent search on the original
// mesh. A trial or a changed camera cannot mutate the live stage.
for(const d of [...approaches(false),approaches(true)[1]]){
 const ditch=mountDitch(new T.Group(),d);
 ditch.update(.0901,2100);
 const original=Array.from(ditch.water.geometry.getAttribute("head").array);
 for(const depth of [0,.001,.003,.006,.012,.04,.09,.105]){
  const {points,faces,values,kind,joined,isolated}=ditch.inspect(depth);
  const link=new Set<number>();
  for(let i=0;i<points.length;i++)if(values[i]>0&&Math.abs(Math.abs(points[i].easting-X)-8)<1e-7)link.add(i);
  let last=-1;
  while(last!==link.size){
   last=link.size;
   for(const {a,b,c} of faces)if(link.has(a)||link.has(b)||link.has(c)){
    for(const i of [a,b,c])if(values[i]>0)link.add(i);
   }
  }
  for(let i=0;i<kind.length;i++)assert.equal(kind[i],values[i]<=0?0:link.has(i)?1:2);
  if(depth===0)assert.equal(joined+isolated,0);
  if(depth===.003)assert(isolated>0);
  if(depth===.09)assert.equal(isolated,0);
 }
 assert.equal(ditch.inspect().level,.0901);
 assert.deepEqual(Array.from(ditch.water.geometry.getAttribute("head").array),original);
}
console.log("Saddle, volume, runoff and all North Road masks passed.");
