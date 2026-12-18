import assert from "node:assert/strict";
import { DEFAULT_SETTINGS, executeCommand, withUpgradePolicy, type Command, type ModelState, canonicalJson } from "../../../moves-answer/packages/bim-kernel/src/index";
import { checkVehicleMove } from "../../../moves-answer/packages/bim-lint/src/move-vehicle";
import { checkSweptPath, type Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { earthwork, flatPad, gradeBite, gradeOf, inDigCivil, pitBarricades, previewGrade, submitGrade } from "../mech/dig";
import type { Match } from "../spine/contract";

const empty:ModelState={modelId:"synthetic-d9",revision:0 as ModelState["revision"],connections:[],elements:{},settings:DEFAULT_SETTINGS};
function apply(model:ModelState,c:Command) {
 const result=inDigCivil(()=>withUpgradePolicy(()=>true,()=>executeCommand(model,c))); assert(result.ok, result.ok?"":result.error.message); return result.model;
}
const level=apply(empty,{type:"create_level",levelId:"yard",name:"Dig yard",elevationMm:0});
async function main(){
 const pad=flatPad("yard",7500,0,5500,6500);
 const start=apply(level,pad as unknown as Command);
 const bite=gradeBite("yard",7400,0,900,900,350);
 const delta=previewGrade(start,bite);
 const replay:Command[]=[];
 const match={model:start} as Match;
 const spine={async apply(cs:readonly Command[]){
  for(const c of cs){replay.push(c);match.model=apply(match.model,c)}
 }};
 await submitGrade(spine,match,start,bite);
 assert.equal(canonicalJson(match.model),canonicalJson(delta.candidate));
 await assert.rejects(submitGrade(spine,match,start,bite),/Terrain changed/);
 assert(pitBarricades(match.model).length>0);
 const v:Vehicle={wheelbase:900,track:650,maxSteerDeg:40,layers:[{id:"body",x:[0,1700],y:[-450,450],z:[100,1200]}]};
 const route=(y:number)=>({vehicle:v,start:{x:3400,y,headingDeg:0},segments:[{kind:"straight",length:6500}] as const});
 const native=(m:ModelState)=>inDigCivil(()=>checkVehicleMove(m,{...route(0),kind:"vehicle"},[]));
 const flat=native(start),cut=native(match.model);
 console.log("base native vehicle",flat.state,flat.unresolved,"dug",cut.state,cut.unresolved);
 const pass=(y:number)=>checkSweptPath({...route(y),obstacles:pitBarricades(match.model)});
 assert.notEqual(pass(0).state,"clear");
 assert.equal(pass(3200).state,"clear");
 const pedestrian=checkSweptPath({...route(0),vehicle:{wheelbase:250,track:400,maxSteerDeg:40,layers:[{id:"walker",x:[0,500],y:[-250,250],z:[0,1750]}]},obstacles:pitBarricades(match.model)});
 assert.notEqual(pedestrian.state,"clear");
 const blocked=pass(0).state,detour=pass(3200).state;
 const fill=previewGrade(match.model,pad);
 await submitGrade(spine,match,match.model,pad);
 console.log("measured quantities",delta.volume.cut,fill.volume.fill);
 assert.equal(naturalQuantity(fill.volume.fill),naturalQuantity(delta.volume.cut));
 assert(naturalQuantity(delta.volume.cut)>0);
 assert.equal(pitBarricades(match.model).length,0);
 assert.equal(native(match.model).state,flat.state);
 assert.equal(gradeOf(match.model)?.faces.length,gradeOf(start)?.faces.length);
 assert.equal(canonicalJson(replay.reduce(apply,start)),canonicalJson(match.model));
 console.log(JSON.stringify({cut:delta.volume,fill:fill.volume,net:earthwork(start,match.model),timingMs:delta.ms,fillMs:fill.ms,route:{cross:blocked,beside:detour,walker:pedestrian.state},commandCount:replay.length},null,2));
}
function naturalQuantity(q:unknown) { return Math.round(Number(q)*1e9)/1e9; }
main().catch(e=>{console.error(e);process.exitCode=1});
