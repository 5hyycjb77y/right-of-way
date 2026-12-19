import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import {building} from "./index";
import {footprint,readPose,writePose} from "./codec";
import type {Baked} from "./generate";
import {scenarios,trace} from "./scenarios";

const sha=(bytes:string|Buffer)=>createHash("sha256").update(bytes).digest("hex");
for(const id of ["silo","deck","portal"] as const){
 const file=readFileSync("modes/demo-day/buildings/"+id+".json");
 const data:Baked=JSON.parse(file.toString());
 const b=building(id,5308),{count,frames,clips,pieces}=b;
 const gzip=gzipSync(JSON.stringify(clips)).length;
 assert.equal(pieces.length,b.length*count);assert(pieces.length<=120&&gzip<=60000);
 assert.equal(new Set(pieces.map(p=>p.id)).size,pieces.length);
 assert(b.supports().every(p=>p.connected&&p.load<=p.capacity));
 for(const [i,s] of data.spans.entries()){
  const group=pieces.slice(i*count,(i+1)*count);
  assert.equal(group.slice(1).reduce((sum,p)=>sum+p.mass,0),s.mass);
  assert(group.every(p=>p.mass>0&&p.bay===i));
  for(const k of ["foundation","column","beam","slab","brace","anchor"])assert(group.some(p=>p.kind===k));
  assert.deepEqual(new Set([0,1,2].map(seed=>building(id,seed)[i].variant)),new Set(s.variants));
  for(const options of [s.variants,s.outward].filter(v=>v.length)){
   assert([3,4].includes(new Set(options).size));
   for(const v of options)for(const p of group){
    const first=b.pose(v,0,p.part),last=b.pose(v,2*(frames-1),p.part);
    assert(Math.abs(first.x+b.bayX(i)-p.x)<1e-8&&Math.abs(first.y-p.y)<1e-8&&Math.abs(first.z-7-p.z)<1e-8);
    assert.deepEqual(footprint(p,last),data.boxesAtRest[v][p.part]);
    const plan=footprint(p,first),standing=b.bayBox(i);
    assert(Math.abs(b.bayX(i)+plan.x-standing.x)+plan.l<=standing.l+1e-8);
    assert(Math.abs(plan.z-7-standing.z)+plan.w<=standing.w+1e-8);
    assert.deepEqual(last,b.pose(v,2*(frames-2),p.part),"Unsettled final frame");
   }
  }
 }
 for(const clip of clips){
  const raw=Buffer.from(clip,"base64"),copy=Buffer.alloc(raw.length);
  assert.equal(raw.length,frames*count*10);
  const source=new DataView(raw.buffer,raw.byteOffset,raw.length),dest=new DataView(copy.buffer,copy.byteOffset,copy.length);
  for(let at=0;at<raw.length;at+=10){
   const {x,y,z,q}=readPose(source,at);
   assert(Math.abs(q.reduce((s,n)=>s+n*n,0)-1)<1e-12);
   writePose(dest,at,x,y,z,q);
  }
  assert(raw.equals(copy),"Pose did not round-trip");
 }
 // Include a real cut and the full failure traversal on every timed event.
 const times:number[]=[];
 for(let i=0;i<5500;i++){
  const run=building(id,i);
  const start=performance.now();
  run.remove(0,id==="silo"?6:1,3);run.fail(0);
  const elapsed=performance.now()-start;
  assert.equal(run[0].start,0);
  if(i>=500)times.push(elapsed);
 }
 times.sort((a,b)=>a-b);
 const mean=times.reduce((s,t)=>s+t,0)/times.length,p99=times[4949];
 assert(mean<.2&&p99<.2,"Failure pass over budget");
 console.log({id,parts:pieces.length,clips:clips.length,poses:clips.length*frames*count,
  clipGzip:gzip,fileGzip:gzipSync(file).length,sha256:sha(file),meanMs:mean,p99Ms:p99});
}
for(const {name,id,cuts,starts} of scenarios){
 const b=building(id,5308);
 assert(!b.remove(0,0,7)&&!b.remove(0,b.count,7)&&!b.remove(0,1.5,7));
 const revisions:number[]=[];
 for(let tick=0;tick<=210;tick++){
  for(const [t,i,j] of cuts)if(t===tick){assert(b.remove(i,j,7));assert(!b.remove(i,j,7))}
  if(b.fail(tick))revisions.push(tick);
  if(tick===34&&name==="domino")assert(b.pose(b[0].variant,tick,22).x>1);
  if(tick===40){
   const restored=building(id,5308);
   JSON.parse(JSON.stringify(b)).forEach((s:object,i:number)=>Object.assign(restored[i],s));
   for(let j=tick+1;j<=210;j++)restored.fail(j);
   assert.deepEqual(restored.map(s=>s.start),starts);
  }
 }
 assert.deepEqual(b.map(s=>s.start),starts);
 assert.deepEqual(revisions,starts.filter(t=>t>=0).map(t=>t+2*(b.frames-1)));
 assert(b.every(s=>s.start<0?!s.settled:s.settled&&s.owner===7));
 const boxes=b.rubble();
 assert.equal(new Set(boxes.map(r=>r.id)).size,boxes.length);
 assert.equal(boxes.length,b.reduce((n,s)=>n+(s.settled?
  b.pieces.filter(p=>p.bay===s.id&&p.part&&!(s.removed&(1<<p.part))).length:1),0));
 const final=(j:number)=>b.pose(b[0].variant,999,j);
 if(name==="outward")assert(final(14).x< -5);
 if(name==="inward")assert(final(14).x>0);
 if(name==="pancake")assert(final(14).y<final(17).y&&final(17).y<final(8).y&&final(8).y<3);
 console.log(name,"starts",JSON.stringify(starts),"referee updates",JSON.stringify(revisions));
}
const tied=building("deck",0);
tied.remove(1,4,2);tied.fail(0);assert.equal(tied[1].start,-1);
tied.remove(2,18,2);tied.fail(1);assert.equal(tied[1].start,1);
const transcript=()=>{const rows:string[]=[];trace(row=>rows.push(row));return sha(rows.join("\n")+"\n")};
const digest=transcript();assert.equal(transcript(),digest);
console.log("PASS repeated trace",digest);
