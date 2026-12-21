// Standalone grading study. No ranked map, saved model or replay is changed.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {apply,start,yard} from "../works/author";
import {station9 as site,station9Grade,station9LandXml} from "../works-xl/station-9-grade";
import {gradingSurfaceQuery} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import type {Command} from "../../../moves-answer/packages/bim-kernel/src/index";
import {isWheel,vehicle} from "../machines/rig";
import {partBoxes,responseTypes} from "../machines/spec";

const mesh=station9Grade(), xml=station9LandXml(mesh);
function query(landXml:string){
  const base=apply(start("xl-station9-study"),{type:"create_level",levelId:yard,name:"XL",elevationMm:0});
  const model=apply(base,{type:"civil.import_landxml_surfaces",landXml,levelId:yard,
    roles:{[site.name]:"proposed"}} as unknown as Command);
  // Pack-defined kinds extend the closed core union at runtime.
  const surface=Object.values(model.elements).find(e=>String(e.kind)==="civil.grading_surface");
  assert(surface);
  const evaluator=gradingSurfaceQuery(surface);
  assert(evaluator?.slopeAt);
  return {elevationAt:evaluator.elevationAt.bind(evaluator),slopeAt:evaluator.slopeAt.bind(evaluator)};
}
const native=query(xml);
function same(x:number,y:number){
  const z=mesh.heightM(x,y), civil=native.elevationAt(x*1000,y*1000);
  assert(z!==null && civil!==null,"Missing coverage at "+[x,y]);
  assert(Math.abs(z*1000-civil)<1e-5,"Civil/XL disagreement at "+[x,y]);
  return z;
}

let area=0, maxSlope=0;
const edges=new Map<string,number>();
for(const [i,j,k] of mesh.faces){
  const [a,b,c]=[mesh.points[i],mesh.points[j],mesh.points[k]];
  const twice=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  assert(twice>0);
  area+=twice/2;
  const x=(a[0]+b[0]+c[0])/3, y=(a[1]+b[1]+c[1])/3;
  same(x,y);
  maxSlope=Math.max(maxSlope,native.slopeAt(x*1000,y*1000)!.magnitude);
  for(const [u,v] of [[i,j],[j,k],[k,i]]){
    const key=[Math.min(u,v),Math.max(u,v)].join(",");
    edges.set(key,(edges.get(key)??0)+1);
  }
}
assert(Math.abs(area-((128-21)*(88-15)+(140-15)*10))<1e-6);
for(const [edge,count] of edges){
  if(count===2) continue;
  assert.equal(count,1);
  const [a,b]=edge.split(",").map(id=>mesh.points[+id]);
  assert.equal(a[2],0); assert.equal(b[2],0);
  assert((a[0]===b[0] && [15,21,128,140].includes(a[0])) ||
         (a[1]===b[1] && [5,15,88].includes(a[1])));
}
for(const [x,y,z] of mesh.points) assert(Math.abs(same(x,y)-z)<1e-9);
for(const [x,y] of [[14.9,10],[141,10],[35,4.99],[20,16],[126,89],[129,16]]){
  assert.equal(mesh.heightM(x,y),null);
  assert.equal(native.elevationAt(x*1000,y*1000),null);
}
assert.equal(mesh.heightM(NaN,30),null);
assert.equal(mesh.heightM(73,Infinity),null);
for(const x of site.bays) for(const y of [site.slabY,site.doorY,55.823,64]) assert.equal(same(x,y),0);
for(const x of [52.7825,60.7073,85.2955,90.782]) assert.equal(same(x,43.1855),0);
for(let x=15;x<=140;x+=.25) for(const y of [5,8.4,10,12.5,15]) assert.equal(same(x,y),0);

// Verify the retained apron control elevations independently against the
// proposed benchmark surface. The benchmark itself has gaps along both exits.
const archive=readFileSync("../../moves-answer/benchmarks/station-9/model/station9-c44-public.json.gz");
assert.equal(createHash("sha256").update(archive).digest("hex"),
  "52aeeba5097acfb22135ae50e7b125a05cd3912a2061cbd833e7b753f31f9b87");
const raw=JSON.parse(gunzipSync(archive).toString()).elements["gs-s9cb-proposed-grade-c001-r0"];
assert.equal(raw.role,"proposed");
const original=gradingSurfaceQuery(raw)!;
const former=(x:number,y:number)=>original.elevationAt((x-49.43)*1000,(y-43)*1000);
for(const x of [...site.bays,74.677]) for(const y of [site.lowY,30,34,38,40.07,43.1855]){
  const z=former(x,y);
  assert(z!==null && Math.abs(z-1000*same(x,y))<=.501,"Spot mismatch at "+[x,y]);
}

// Actual XL study paths, anchored at the rear axle. Reverse the heading as
// well as station order for a nose-first return. Metres and radians.
const routes=[
  {to:"Lift Bridge",sign:-1,r:15,straight:28.323,end:[28,12.5]},
  {to:"Forge Bay",sign:1,r:21,straight:26.423,end:[124,8.4]},
];
function path(route:typeof routes[number]){
  const {straight,r,sign}=route, arc=r*Math.PI/2, total=straight+arc+30;
  const count=Math.ceil(total/.1);
  return Array.from({length:count+1},(_,i)=>{
    const s=total*i/count, angle=Math.min(arc,Math.max(0,s-straight))/r;
    const x=73+sign*(r*(1-Math.cos(angle))+Math.max(0,s-straight-arc));
    const y=55.823-Math.min(s,straight)-r*Math.sin(angle);
    return {s,x,y,dx:sign*Math.sin(angle),dy:-Math.cos(angle)};
  });
}
const report=routes.map(route=>{
  const poses=path(route), end=poses.at(-1)!;
  assert(Math.hypot(end.x-route.end[0],end.y-route.end[1])<1e-8);
  const section=poses.map(({s,x,y,dx,dy})=>{
    const z=same(x,y), slope=native.slopeAt(1000*x,1000*y)!;
    return {s,x,y,z,gradePct:100*(dx*slope.riseX+dy*slope.riseY),oldMm:former(x,y)};
  });
  assert(section.some(p=>p.y>15 && p.y<site.lowY && p.oldMm===null));
  const runs=responseTypes.flatMap(type=>{
    const layers=vehicle(type,{}).layers, boxes=partBoxes(type);
    // Steer pivots sit on tyre centres. Rear duals rotate about a shared
    // centreline, so use each side's band midpoint, including both tandems.
    const wheels=layers.filter(l=>isWheel(l.id)).map(l=>[
      boxes[l.id][0][0]/1000,(l.y[0]+l.y[1])/2000,
    ]);
    assert.equal(wheels.length,type==="hazmat"?6:4);
    const corners=layers.flatMap(l=>l.x.flatMap(a=>l.y.map(b=>[a/1000,b/1000])));
    return [1,-1].map(dir=>{
      let peakAlong=0, peakAcross=0;
      for(const p of dir===1?poses:[...poses].reverse()){
        const dx=p.dx*dir, dy=p.dy*dir;
        for(const [f,l] of wheels){
          const x=p.x+dx*f-dy*l, y=p.y+dy*f+dx*l;
          same(x,y);
          const {riseX,riseY}=native.slopeAt(x*1000,y*1000)!;
          peakAlong=Math.max(peakAlong,Math.abs(riseX*dx+riseY*dy));
          peakAcross=Math.max(peakAcross,Math.abs(riseY*dx-riseX*dy));
        }
        for(const [f,l] of corners){
          const x=p.x+dx*f-dy*l, y=p.y+dy*f+dx*l;
          assert(mesh.heightM(x,y)!==null,"Off patch at "+[type,dir,p.s,x,y]);
        }
      }
      return {type,direction:dir===1?"out":"in",wheelSamples:wheels.length*poses.length,
        cornerSamples:corners.length*poses.length,alongPct:100*peakAlong,acrossPct:100*peakAcross};
    });
  });
  return {to:route.to,section,runs};
});

// Diagnostic controls on copies, independent of the pending swept-path PRs.
const index=mesh.points.findIndex(([x,y])=>x===73 && y===site.lowY);
assert(index>=0);
const rear=vehicle("pumper",{}).layers.find(l=>l.id==="rearBL")!;
const offset=(rear.y[0]+rear.y[1])/2000;
const wheelX=73+offset;
const cut=query(station9LandXml({...mesh,faces:mesh.faces.filter(f=>{
  const x=f.map(i=>mesh.points[i][0]), y=f.map(i=>mesh.points[i][1]);
  return wheelX<Math.min(...x)||wheelX>Math.max(...x)||site.lowY<Math.min(...y)||site.lowY>Math.max(...y);
})}));
assert.equal(cut.elevationAt(wheelX*1000,28171),null);
assert.notEqual(cut.elevationAt((73-offset)*1000,28171),null);
const spike=structuredClone(mesh.points);
spike[index][2]+=1;
const raised=query(station9LandXml({...mesh,points:spike}));
// 10% is a synthetic positive control, never a vehicle limit.
assert(raised.slopeAt(73000,28171)!.magnitude>.1 && maxSlope<.1);
console.log("XL Station 9",mesh.points.length,"points",mesh.faces.length,"faces",Math.round(area),
  "m². Steepest facet",(maxSlope*100).toFixed(2)+"%. Hole and spike controls passed.");
for(const {to,section,runs} of report) console.log(to,section.length,"stations, low point",
  Math.round(1000*Math.min(...section.map(p=>p.z))),"mm",runs);
if(process.argv.includes("--export")){
  writeFileSync("checks/out/station-9-xl.xml",xml);
  writeFileSync("checks/out/station-9-xl.json",JSON.stringify({site,report,maxSlope}));
}
