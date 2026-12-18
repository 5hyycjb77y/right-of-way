import { installFirstPartyAddOns } from "../../../moves-answer/packages/bim-first-party/src/index";
installFirstPartyAddOns();
import { DEFAULT_SETTINGS, type ModelState, type Revision, type Wall } from "../../../moves-answer/packages/bim-kernel/src/index";
import { exportIfc, importIfc } from "../../../moves-answer/packages/bim-ifc/src/index";
import { buildWorld, obstaclesFromModel, transmittance } from "../world";

const model = buildWorld();
const host: ModelState = { modelId:"ifc-host", revision:0 as Revision, elements:{}, connections:[], settings:DEFAULT_SETTINGS };
const ex=exportIfc({model,project:{id:"crossdock8",name:"CROSSDOCK 8"},timeStamp:"2026-12-18T00:00:00Z",fileName:"crossdock8.ifc",author:"MutinyBIM"});
const plan=importIfc(ex.text,{model:host,referenceId:"crossdock8",sourceKey:"crossdock8",sourceId:"crossdock8",label:"CROSSDOCK 8",disciplines:["architecture"]});
const back:ModelState={...host,elements:Object.fromEntries(plan.records.map((e:any)=>[e.id,e]))} as ModelState;
const geom=(m:ModelState)=>Object.values(m.elements).filter((e)=>e.kind==="wall").map((e)=>{const w=e as Wall;const ends=[[w.start.x,w.start.y],[w.end.x,w.end.y]].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);return [...ends[0]!,...ends[1]!,w.thickness,w.height].map(v=>Math.round(v)).join("|")}).sort();
const aa=geom(model),bb=geom(back),bset=new Set(bb);
const missing=aa.filter(x=>!bset.has(x));
const openings=(m:ModelState)=>Object.values(m.elements).filter(e=>e.kind==="opening").length;
const shots:number[][]=[[ -38000,-32100,-38000,-31900], [38000,-32100,38000,-31900],[-38100,32000,-37900,32000],[37900,32000,38100,32000]];
for(const e of Object.values(model.elements))if(e.kind==="wall"&&/^stack-.*-[ns]$/.test(e.id)){
 for(const x of [e.start.x,e.end.x])for(const dy of [5,25,50,75,100,150]){
 const y=e.start.y+(e.id.endsWith("-s")?dy:-dy);
 shots.push([x-400,y,x+400,y]);
 }}
 if(transmittance(model,{x:0,y:-4000,z:1400},{x:1500,y:-4000,z:1400})!==1)throw Error("Open control failed");
let leaks=0;
for(const [x1,y1,x2,y2] of shots) if(transmittance(model,{x:x1,y:y1,z:1500},{x:x2,y:y2,z:1500})>0.001) leaks++;
const ids=obstaclesFromModel(model).map(o=>o.id);
const result={ifcBytes:ex.bytes.length,exportReport:ex.report,importKinds:plan.records.reduce((o:any,e:any)=>(o[e.kind]=(o[e.kind]||0)+1,o),{}),wallsBuilt:aa.length,wallsRoundTripped:bb.length,wallGeometryMissing:missing.slice(0,8),openingsBuilt:openings(model),openingsRoundTripped:openings(back),cornerRays:shots.length,cornerLeaks:leaks,obstacles:ids.length,uniqueObstacleIds:new Set(ids).size};
console.log(JSON.stringify(result,null,2));
if(JSON.stringify(aa)!==JSON.stringify(bb)||missing.length||aa.length!==bb.length||openings(model)!==openings(back)||leaks||ids.length!==new Set(ids).size) throw new Error("CROSSDOCK P3 check failed");
