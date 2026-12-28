// zsh heavy.sh zsh checks/run.sh ditch
import assert from "node:assert/strict";
import * as T from "three";
import {approaches,survey,type Ditch} from "../station9/ditch-grade";
import {mountDitch} from "../station9/ditch-view";
import {grade,X} from "../station9/creek-grade";
import {creek,low} from "../station9/creek";
import {ditches,halfBank,northRoad} from "../station9/job-weather";

function verify(d:Ditch){
 const {points,faces,floor,datum}=survey(d);
 const {bank,water,update}=mountDitch(new T.Group(),d);
 const bed=bank.geometry.getAttribute("position"),top=water.geometry.getAttribute("position");
 const depth=water.geometry.getAttribute("head");
 assert.equal(top.count,points.length);assert.equal(bed.count,top.count);
 assert.equal(bank.geometry.index!.count,faces.length*3);
 for(const {a,b,c} of faces){
  const p=points[a],q=points[b],r=points[c];
  assert((q.easting-p.easting)*(r.northing-p.northing)>(q.northing-p.northing)*(r.easting-p.easting));
  const centre=floor((p.easting+q.easting+r.easting)/3,(p.northing+q.northing+r.northing)/3);
  assert(Math.abs(centre-(p.elevation+q.elevation+r.elevation)/3)<1e-8);
 }
 assert.throws(()=>floor(d.east+.1,d.north));
 if(d.endOffset)for(let j=-3;j<=3;j++){
  const x=X+Math.sign(d.west-X)*7.4,n=d.north+j;
  assert(Math.abs(floor(x,n)-grade(x,n))<1e-8);
 }
 function samples(level:number){
  update(level,100);
  assert.equal(water.visible,level>.0001);
  const widths=new Map<number,number>();
  for(let i=0;i<top.count;i++){
   const {easting:x,northing:n}=points[i],h=depth.getX(i);
   if(h<=0)continue;
   assert(Math.abs(top.getY(i)-floor(x,n)-h)<1e-6,"water escapes Civil grade");
   assert(h<=level+1e-6&&Math.abs(n-d.north)<d.half);
   assert(x>d.west&&x<d.east);
   if(d.endOffset){
    assert(Math.abs(x-X)<d.endOffset&&x> -139.5,"wet ring road shoulder");
    if(Math.abs(x-X)>=11.5)assert(Math.abs(top.getY(i)-datum(x)-level)<1e-6);
   }else{
    assert(Math.abs(top.getY(i)-.002-level)<1e-6);
    assert(Math.abs(n)<1.9,"water outside crest");
   }
   widths.set(x,1+(widths.get(x)??0));
  }
  const spans=Array.from(widths.values());
  assert(spans.length>4);
  const tip=d.east<X?spans[0]:spans.at(-1)!;
  assert(tip<Math.max(...spans),"square terminal");
  return spans.reduce((v,s)=>v+s,0);
 }
 assert(!water.visible);
 const thin=samples(.009),wet=samples(d.endOffset?.089:.043);
 assert(thin<wet);assert.equal(samples(.009),thin);
 update(0,6600);assert(!water.visible);
 console.log(d.id,faces.length,"Civil triangles · wet samples",thin,wet,thin);
}
for(const d of approaches(false))verify(d);
verify(approaches(true).find(d=>d.endOffset===17.9)!);
ditches.forEach(({west,east},i)=>verify({west,east,north:0,half:halfBank,id:"Verge water "+(i+1)}));

// Same input with and without a renderer. Compare every store, including
// the small residual film, and require integer conservation on every step.
const a=creek(),b=creek(),s={soak:25,sea:low,blocked:false,boards:true,large:true};
const swale=mountDitch(new T.Group(),approaches(false)[0]);
const read=northRoad(),verge=mountDitch(new T.Group(),{...ditches[0],north:0,half:halfBank,id:"Verge water 1"});
for(let i=0;i<1800;i++){
 a.step(1,i<600,s);b.step(1,i<600,{...s});
 swale.update(a.ditch[4],i);
 const w=read(i*4);
 verge.update(w.depthM[0],i*4);
 assert.equal(w.rainUL,w.soakedUL+w.drainedUL+w.depthM.reduce((v,h)=>v+Math.round(h*1e9),0));
 const m=a.books();
 assert.equal(m.input+m.tide,m.out+m.verge+m.channel+m.soil);
 assert.deepEqual(m,b.books());assert.deepEqual(a.ditch,b.ditch);
}
assert(!swale.water.visible&&!verge.water.visible);
console.log("Storm and drawdown balanced exactly. Dry again.");
