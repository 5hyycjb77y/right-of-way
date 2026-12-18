// D19 terrain test via the actual Civil script runner, outside the game build.
// The native surface here is serialized directly by the Works rig test.
import fs from "node:fs";
import assert from "node:assert/strict";
import {PackSet,bindModelPacks} from "@permitzip/bim-kernel/packs";
import {CIVIL_PACK} from "@permitzip/bim-pack-civil";
import {civil,defineScript,runScript,sliceModel} from "@permitzip/bim-script";
import {PROTOCOL_FEATURES} from "@permitzip/bim-sync";
import {createHash} from "node:crypto";

const {model,surfaceId,centrelineMm}=JSON.parse(fs.readFileSync("checks/out/haul-model.json","utf8"));
const surface=model.elements[surfaceId];
assert.equal(surface.kind,"civil.grading_surface");
const rows:any[]=[];
const features=Object.values(PROTOCOL_FEATURES),packs=PackSet.create([CIVIL_PACK]);
const scoped={...model,modelId:"works-d19-actual-haul",elements:{[surfaceId]:surface,
 "gs-worksdig":model.elements["gs-worksdig"]}};
assert(scoped.elements["gs-worksdig"]);
bindModelPacks(scoped.modelId,packs);
const presets=["fire_apparatus","su_30","refuse_truck","wb_50","wb_67"];
const route=centrelineMm.map(([x,y]:number[])=>({xFt:x/304.8,yFt:y/304.8}));
const cases=[
 ...presets.map(vehicle=>({vehicle,route,surfaceId,maxGradePct:10,kind:"loaded ramp"})),
 ...presets.map(vehicle=>({vehicle,route:[...route].reverse(),surfaceId,maxGradePct:10,kind:"reverse"})),
 {vehicle:"su_30",route,surfaceId,maxGradePct:5,kind:"low limit control"},
 {vehicle:"su_30",route,surfaceId:"gs-worksdig",maxGradePct:10,kind:"wrong surface control"}
];
const script=defineScript({kind:"layout",reads:{levels:true,kinds:["civil.grading_surface"],calc:["civil.swept_path"]},parameters:{},run(ctx){
 for(const c of cases){
  const answer=civil.sweptPath(ctx,{vehicle:c.vehicle as any,centerlineFt:c.route,clearanceBufferFt:0,
   terrain:{surfaceId:c.surfaceId,maxGradePct:c.maxGradePct}});
  assert(answer.ok,JSON.stringify(answer).slice(0,360));
  const r=answer.run as any,terrain=r.detail.terrain;
  const item=(key:string)=>r.values.find((v:any)=>v.key===key)?.value??null;
  const stations=terrain.stations;
  rows.push({kind:c.kind,vehicle:c.vehicle,maxGradePct:c.maxGradePct,status:item("status"),
   terrainStatus:terrain.status,selectedSurface:terrain.surfaceId,sampleCount:stations.length,
   evaluated:stations.filter((s:any)=>s.evaluated).length,peakGradePct:item("terrain_peak_grade_pct"),
   firstConflict:terrain.conflicts[0]??null});
 }
 ctx.report("BIG-3 haul ramp",rows.length);
}});
async function main(){
 await runScript(script,{slice:sliceModel(scoped,script.manifest.reads,[],features),values:{},packs,scriptHash:"sha256:works-d19-haul"});
 assert.equal(rows.length,cases.length);
 const report={engine:process.argv[2],basis:"Sampled Civil terrain screen on game geometry, pending R17",surfaceId,
  surfaceSHA256:createHash("sha256").update(JSON.stringify(surface)).digest("hex"),centrelineMm,rows};
 console.log(JSON.stringify(report,null,2));
 assert(rows.slice(0,10).every(r=>r.selectedSurface===surfaceId&&r.evaluated>0));
 assert.equal(rows[10].terrainStatus,"CONFLICT");
 assert.equal(rows[11].terrainStatus,"NOT_EVALUATED");
}
main().catch(err=>{console.error(err);process.exitCode=1});
