// Right of Way: synthetic gameplay, not a physical excavation or road approval.
import { executeCommand, withUpgradePolicy, type Command, type ModelState } from "../../../moves-answer/packages/bim-kernel/src/index";
import { CIVIL_PACK } from "../../../moves-answer/packages/bim-pack-civil/src/pack";
import { PackSet, withPackSet } from "../../../moves-answer/packages/bim-kernel/src/packs";
import { buildConstrainedTin, compositeSurfaces, type BuildGradingSurfaceCommand } from "../../../moves-answer/packages/bim-pack-civil/src/tin-builder";
import { readGradingSurfaces } from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import { cutFillBetween } from "../../../moves-answer/packages/bim-pack-civil/src/tin-volume";
import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call, Match, Spine } from "../spine/contract";

import { biteFootprint, nativeDig } from "./excavator";
import type { PaveMove } from "../../../moves-answer/packages/bim-lint/src/move-pave";
import type { MoveLink } from "../../../moves-answer/packages/bim-lint/src/moves";

const civil = PackSet.create([CIVIL_PACK]);
export const inDigCivil = <T>(fn: () => T): T => withPackSet(civil, fn);
export const PAD = "d9-yard-grade";
export const NO_GROUND: Call = { basis:"game-rule", text:"Trench ahead. Ground support not proven. Use the marked detour or backfill." };
type XY = { x:number; y:number };
const rectangle = (x:number,y:number,hx:number,hy:number): XY[] => [{x:x-hx,y:y-hy},{x:x+hx,y:y-hy},{x:x+hx,y:y+hy},{x:x-hx,y:y+hy}];
function command(levelId:string, outline:XY[], points: NonNullable<BuildGradingSurfaceCommand["spotPoints"]>, composite=false): BuildGradingSurfaceCommand {
  return {type:"civil.build_grading_surface", id:PAD, name:"Dig yard · current terrain", role:"proposed", linearUnit:"mm", levelId, featureLineIds:[], spotPoints:points, outerBoundary:outline, ...(composite?{compositeBaseSurfaceId:PAD}:{})};
}
const spots = (outline:XY[], z:number) => outline.map(({x,y})=>({xMm:x,yMm:y,elevationMm:z}));
export function flatPad(levelId:string, x:number, y:number, hx:number, hy:number) {
  const outer=rectangle(x,y,hx,hy);
  return command(levelId,outer,spots(outer,0));
}
/** A shallow grade patch with a flat floor and taper to the undug grade. All dimensions synthetic. */
export function gradeBite(levelId:string,x:number,y:number,length:number,width:number,depth:number) {
  if (![x,y,length,width,depth].every(Number.isFinite)||length<=0||width<=0||depth<=0)
    throw new RangeError("Invalid synthetic bite footprint.");
  const floor=rectangle(x,y,length/2,width/2);
  const rim=rectangle(x,y,length/2+100,width/2+100);
  return command(levelId,rim,[...spots(rim,0),...spots(floor,-depth)],true);
}
export const gradeOf = (model:ModelState) => readGradingSurfaces(model.elements).surfaces.find(x=>x.id===PAD);
function realCommand(model:ModelState,c:BuildGradingSurfaceCommand): ModelState {
  const got=withUpgradePolicy(()=>true,()=>executeCommand(model,c as unknown as Command));
  if(!got.ok) throw new Error(got.error.message);
  return got.model;
}
export function previewGrade(model:ModelState, c:BuildGradingSurfaceCommand) {
  const before=gradeOf(model);
  if(!before) throw new Error("D9 terrain missing.");
  const t0=performance.now();
  const stage=buildConstrainedTin({id:PAD,name:c.name,role:"proposed",linearUnit:"mm",points:c.spotPoints??[],outerBoundary:c.outerBoundary??[],breaklines:[],elements:model.elements});
  const t1=performance.now();
  const expected=c.compositeBaseSurfaceId?compositeSurfaces(before,stage,{id:PAD,name:c.name,role:"proposed",linearUnit:"mm"}):stage;
  const t2=performance.now();
  const volume=cutFillBetween(before, expected);
  const t3=performance.now();
  const candidate=inDigCivil(()=>realCommand(model,c));
  const after=gradeOf(candidate);
  if(!after||JSON.stringify(after.faces)!==JSON.stringify(expected.faces)||
    JSON.stringify(after.points.map(p=>[p.easting,p.northing,p.elevation]))!==JSON.stringify(expected.points.map(p=>[p.easting,p.northing,p.elevation])))
    throw new Error("Grade preview does not match replayed Civil command.");
  return {candidate,volume,ms:{tin:t1-t0,composite:t2-t1,cutFill:t3-t2,commandReplay:performance.now()-t3,total:performance.now()-t0}};
}
export function earthwork(start:ModelState,current:ModelState) {
  const a=gradeOf(start),b=gradeOf(current);
  if(!a||!b) throw new Error("D9 earthwork needs both saved terrain snapshots.");
  return cutFillBetween(a,b);
}
/** Deterministic submit seam; a prepared preview cannot be applied to a different head. The spine owns authoritative commit. */
export async function submitGrade(spine:Pick<Spine,"apply">, match:Match, expectedHead:ModelState, c:BuildGradingSurfaceCommand, crew?:string):Promise<void> {
  if(match.model!==expectedHead) throw new Error("Terrain changed; recheck the bite.");
  await spine.apply([c as unknown as Command],crew);
}
/** Sheet review ink has no physical geometry; it may be committed while a surveyed bite is in progress. */
export function sameDigHeadExceptSheetMarkups(a:ModelState,b:ModelState):boolean {
 if(a.modelId!==b.modelId)return false;
 const comparable=(model:ModelState)=>{
  const {revision:_revision,elements,...rest}=model;
  const physical=Object.fromEntries(Object.entries(elements)
   .filter(([,el])=>!(el.kind==="drawing_item"&&el.shape==="markup"))
   .sort(([x],[y])=>x<y?-1:x>y?1:0));
  return JSON.stringify({...rest,elements:physical});
 };
 return comparable(a)===comparable(b);
}
/** Rebase only over nonphysical sheet markups; every terrain, machine, utility, zone, or setting edit is refused. */
export async function submitGradeRevalidated(spine:Pick<Spine,"apply">, match:Match, expectedHead:ModelState, c:BuildGradingSurfaceCommand, crew?:string):Promise<void> {
 if(match.model!==expectedHead&&!sameDigHeadExceptSheetMarkups(expectedHead,match.model))
  throw new Error("Terrain changed; recheck the bite.");
 await spine.apply([c as unknown as Command],crew);
}
/** Conservative game barricade around every modified facet. Follows actual saved TIN, never an extra hand-placed wall. */
export function pitBarricades(model:ModelState):PathObstacle[] {
  const r=model.elements[PAD];
  if(!r) throw new Error("D9 terrain missing; hold movement.");
  if(String(r.kind)!=="civil.grading_surface") throw new Error("D9 grading id has wrong kind.");
  const stored=r as unknown as {linearUnit:string;points: {easting:number;northing:number;elevation:number}[];faces:{a:number;b:number;c:number}[]};
  if(stored.linearUnit!=="mm") throw new Error("D9 barricade requires authored mm terrain.");
  return stored.faces.flatMap((f,i)=>{
    const ps=[stored.points[f.a],stored.points[f.b],stored.points[f.c]];
    if(ps.some(p=>!p||![p.easting,p.northing,p.elevation].every(Number.isFinite))) throw new Error("D9 terrain unreadable.");
    if(ps.every(p=>p!.elevation===0)) return [];
    const xs=ps.map(p=>p!.easting),ys=ps.map(p=>p!.northing);
    return [{id:`d9-trench-rim-${i}`,kind:"box",x:[Math.min(...xs),Math.max(...xs)],y:[Math.min(...ys),Math.max(...ys)],z:[-5000,5000],grade:"outer"} satisfies PathObstacle];
  });
}

/** Game capacities, modeled as m³ of cut-to-date, not bucket/bed performance claims. */
export const GAME_CAPACITY={bucketM3:0.6, bedM3:8} as const;
export type PreparedGrade=ReturnType<typeof previewGrade>;
export type GradePlanner=(model:ModelState, command:BuildGradingSurfaceCommand)=>Promise<PreparedGrade>;
export const localGradePlanner:GradePlanner=async(m,c)=>previewGrade(m,c);

export type DigPlan = {ok:false;call:Call} | {ok:true;call:Call; prepared:PreparedGrade; command:BuildGradingSurfaceCommand; apply(spine:Pick<Spine,"apply">,m:Match,crew?:string):Promise<void>};
/** Clone-safe result for a worker reply. The apply closure is recreated on the host. */
export type DigPlanWire = {ok:false;call:Call} | {ok:true;call:Call;prepared:PreparedGrade;command:BuildGradingSurfaceCommand};
/** Feature-level decision. The host must provide its worker planner; terrain builds never run on the tick. */
export async function planBite(
  start:ModelState, head:ModelState, levelId:string, spec:PaveMove,
  target:readonly number[], depthMm:number, links:readonly MoveLink[],
  planner:GradePlanner, cap:Readonly<{bucketM3:number;bedM3:number}>=GAME_CAPACITY,
):Promise<DigPlan> {
  const drivers=spec.chain.drivers??[];
  const refuse=(text:string):DigPlan=>({ok:false,call:{...NO_GROUND,text:`${NO_GROUND.text} ${text}`}});
  if(start.modelId!==head.modelId) return refuse("The saved start and current yard do not match.");
  if(!(target.length===3&&drivers.length===3&&target.every((d,i)=>Number.isFinite(d)&&d>=drivers[i]!.from&&d<=drivers[i]!.to))) return refuse("Bucket target lies outside the checked box.");
  if(!(cap.bucketM3>0&&Number.isFinite(cap.bucketM3)&&cap.bedM3>0&&Number.isFinite(cap.bedM3))) return refuse("Invalid game spoil capacity.");
  const p=biteFootprint(target,spec.frame.originMm[0],spec.frame.originMm[1]);
  if(!(depthMm>0&&depthMm<=p.maxDepth)) return refuse("Bite depth is outside this parked bucket's modeled reach.");
  let motion:ReturnType<typeof nativeDig>;
  try { motion=nativeDig(head,spec,links); }
  catch { return refuse("Certified bucket motion could not be checked. Nothing was saved."); }
  if(motion.state!=="clear"||!motion.everyPoseClear) {
    const hit=motion.cells.find(x=>x.verdict==="blocked");
    const outer=motion.coverage.filter(r=>r.grade==="outer").map(r=>r.id);
    return {ok:false,call:{basis:"certified",ref:"packages/bim-lint/src/move-pave.ts",text:`${NO_GROUND.text} ${hit
      ?`Witnessed contact: ${hit.obstacleId}.`
      :`Motion not proven${motion.unresolved.length?": "+motion.unresolved.join(", "):"."}`}`,
      detail:{state:motion.state,summary:motion.summary,count:motion.count,unresolved:motion.unresolved,
        unresolvedEvidence:motion.unresolvedEvidence,cell:hit??motion.cells.find(x=>x.verdict==="not_proven"),outerNotAttributed:outer}}};
  }
  const c=gradeBite(levelId,p.x,p.y,p.length,p.width,depthMm);
  // Restrict composition to this authored rectangle; never extend the yard grade.
  const seed=gradeOf(start), current=gradeOf(head);
  if(!seed||seed.points.length!==4||seed.faces.length!==2||seed.points.some(pt=>Number(pt.elevation)!==0)) return refuse("Only the unchanged rectangular starting pad is supported.");
  if(!current) return refuse("The authored pad is missing from the current yard.");
  const ex=seed.points.map(pt=>Number(pt.easting)*1000), ny=seed.points.map(pt=>Number(pt.northing)*1000);
  if(c.outerBoundary!.some(v=>!(Math.min(...ex)<v.x&&v.x<Math.max(...ex)&&Math.min(...ny)<v.y&&v.y<Math.max(...ny)))) return refuse("Bite falls outside the authored pad.");
  let prepared:PreparedGrade;
  try { prepared=await planner(head,c); }
  catch { return refuse("Terrain preview unavailable. Nothing was saved."); }
  if(!gradeOf(prepared.candidate) || prepared.candidate.modelId!==head.modelId)
    return refuse("Terrain preview did not return this yard.");
  const cut=Number(prepared.volume.cut),fill=Number(prepared.volume.fill),loaded=Number(earthwork(start,head).cut);
  if(!(cut>0)||!(fill<1e-8)||prepared.volume.issues.length) return refuse("Bite would fill, or its cut cannot be read.");
  if(cut>cap.bucketM3||!Number.isFinite(loaded)||loaded+cut>cap.bedM3) return refuse("Spoil cap reached. Backfill or empty the game bed.");
  return {ok:true,call:{basis:"game-rule",text:`Bite ready · ${cut.toFixed(3)} m³ TIN cut · trench closes lane`,detail:prepared.volume},
    prepared,command:c,apply:(spine,m,crew)=>submitGrade(spine,m,head,c,crew)};
}

export function serializeDigPlan(plan:DigPlan):DigPlanWire {
  return plan.ok ? {ok:true,call:plan.call,prepared:plan.prepared,command:plan.command} : plan;
}

/** Rebind a worker's accepted command to the exact host-side model head used for planning. */
export function hydrateDigPlan(wire:DigPlanWire, head:ModelState):DigPlan {
  return wire.ok ? {...wire,apply:(spine,match,crew)=>submitGrade(spine,match,head,wire.command,crew)} : wire;
}

/** Pass the host's dedicated bundled Worker. Request IDs prevent a delayed response from completing a newer bite. */
export type GradeWorkerRequest={id:number; model:ModelState; command:BuildGradingSurfaceCommand};
export type GradeWorkerReply={id:number; result:PreparedGrade}|{id:number; error:string};
export interface GradeWorkerPort {
  postMessage(request:GradeWorkerRequest):void;
  addEventListener(event:"message", cb:(event:{data:GradeWorkerReply})=>void):void;
  addEventListener(event:"error"|"messageerror", cb:()=>void):void;
}
export function gradeWorkerPlanner(port:GradeWorkerPort, timeoutMs=10_000):GradePlanner {
  let seq=0;
  const pending=new Map<number,{ok:(r:PreparedGrade)=>void,fail:(e:Error)=>void,timer:ReturnType<typeof setTimeout>}>();
  let failed=false;
  const settle=(id:number,reply?:GradeWorkerReply)=>{
    const item=pending.get(id); if(!item)return;
    pending.delete(id); clearTimeout(item.timer);
    if(reply&&"result" in reply)item.ok(reply.result);
    else item.fail(new Error(reply?.error??"Dig worker unavailable; ground was not changed."));
  };
  port.addEventListener("message",({data})=>settle(data.id,data));
  const cancel=()=>{failed=true;for(const id of [...pending.keys()])settle(id)};
  port.addEventListener("error",cancel); port.addEventListener("messageerror",cancel);
  return (model,command)=>new Promise((ok,fail)=>{
    if(failed){fail(new Error("Dig worker unavailable; ground was not changed."));return;}
    const id=++seq;
    pending.set(id,{ok,fail,timer:setTimeout(()=>settle(id),timeoutMs)});
    try {port.postMessage({id,model:JSON.parse(JSON.stringify(model)) as ModelState,command});} catch {settle(id);}
  });
}
export function gradeWorkerReply({id,model,command}:GradeWorkerRequest):GradeWorkerReply {
  try { return {id,result:JSON.parse(JSON.stringify(previewGrade(model,command))) as PreparedGrade}; }
  catch(e){ return {id,error:e instanceof Error?e.message:"Dig preview failed."}; }
}
