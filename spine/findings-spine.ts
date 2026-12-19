// FINDINGS-1 in-game hook (proposed): the spine adapter moves here from checks/findings-collect.ts so the
// match screen's Findings button can write findings/v1. It only reads Match.log after the fact; nothing here
// runs during a tick or changes a match. Element ids come only from what a call carries, never guessed.
import type {Match,LogEntry,Call} from "./contract";
import {FindingsLog,type CallRecord,type FindingElement,type WitnessNumber} from "./findings";

type Rec=Omit<CallRecord,"tick"|"crew">;
export const SWEPT="bim-lint/src/geometry/swept-path.ts:1040";

/** An obstacle or element id as a call carries it, resolved against the match's own model. Never invented. */
export function resolveElement(m:Match,raw:string,hint="not a model element"):FindingElement{
 if(raw.startsWith("[")){
  try{const a=JSON.parse(raw);if(Array.isArray(a)&&a[0]==="crew"&&typeof a[1]==="string"){
   const c=m.crews.find(c=>c.id===a[1]);return {id:"machine:"+a[1],kind:c?"machine · "+c.def.name:"machine",inModel:false};
  }}catch{}
 }
 const crew=m.crews.find(c=>c.id===raw);
 if(crew)return {id:"machine:"+raw,kind:"machine · "+crew.def.name,inModel:false};
 const id=raw.replace(/^door:/,"").replace(/#\d+$/,"");
 const el:any=m.model.elements[id];
 if(!el)return {id,kind:hint,inModel:false};
 const t:any=el.kind==="part"?m.model.elements[el.typeId]:undefined;
 const type=el.kind==="part"?t?.definition?.name??t?.definition?.typeName??el.typeId:undefined;
 return {id,kind:el.kind+(type?" · "+type:""),inModel:true};
}
const machine=(m:Match,crew?:string)=>m.crews.find(c=>c.id===crew)?.def.name??"machine";

/** One spine call, recognised by site. Returns undefined for a call this collector has no rule for. */
function spineCall(m:Match,e:LogEntry,c:Call):Rec{
 const d:any=c.detail??{};
 const basis=c.basis,ref=c.ref;
 // spine/referee.ts:64-65, the drive lane. Blocked is certified, Not proven and the buffer are game rules.
 if(ref===SWEPT&&/^(Blocked|Not proven) · /.test(c.text)&&d.witness){
  const w=d.witness,el=resolveElement(m,String(w.obstacle??d.id));
  return {basis,ref,site:"spine/referee.ts:65",outcome:d.state??"blocked",elements:[el],
   claim:`${machine(m,e.crew)} ${w.layer} meets it on a checked move`,
   witness:[{name:"contact along the move",value:w.at,unit:"mm",worse:"min"}]};
 }
 if(/ mm buffer · /.test(c.text))return {basis,site:"spine/referee.ts:64",outcome:"clear",elements:[],claim:c.text};
 // mech/safety.ts:95, the bay photo-eye while a powered door closes.
 if(c.text==="Photo-eye interrupted"){
  const els=[resolveElement(m,String(d.door),"bay door portal (its leaves, eyes and switch are model parts)")];if(d.crew)els.push(resolveElement(m,String(d.crew)));
  const witness:WitnessNumber[]=d.contact?.at!==undefined?[{name:"contact along the move",value:d.contact.at,unit:"mm",worse:"min"}]:[];
  return {basis,ref,site:"mech/safety.ts:95",outcome:"interrupted",elements:els,witness,
   claim:`Photo-eye saw a ${machine(m,d.crew)} in the opening while the door closed`};
 }
 // mech/door.ts:459, a folding leaf stopped on a contact.
 if(/^door stopped by /.test(c.text)&&d.door){
  const els=[resolveElement(m,String(d.door),"folding door rig")];if(d.contact?.obstacleId)els.push(resolveElement(m,String(d.contact.obstacleId)));
  return {basis,ref,site:"mech/door.ts:459",outcome:"stopped",elements:els,claim:`Door stopped on a ${c.text.slice(16)}`,
   witness:[{name:"stopped at",value:d.stoppedAt,unit:"°"},{name:"moving from",value:d.from,unit:"°"}]};
 }
 if(/^door stopped because/.test(c.text))return {basis,ref,site:"mech/door.ts:462",outcome:"not-proven",elements:[],claim:c.text};
 if(c.text==="survey beam stopped by a door leaf")
  return {basis,ref,site:"mech/door.ts:353",outcome:"stopped",elements:d.elementId?[resolveElement(m,String(d.elementId))]:[],claim:"Survey beam stopped by this door leaf"};
 // mech/glass.ts:18. The pane that dimmed the beam is not in the call: a gap.
 if(/^Through glass/.test(c.text))return {basis,ref,site:"mech/glass.ts:18",outcome:"dimmed",elements:[],claim:"Beam passed through glass",
  witness:[{name:"transmittance",value:d.transmittance,unit:"ratio"}]};
 // mech/boxedin.ts:87 (sampled escape check) and :141 (certified trap proof, about the trapped machine).
 if(/^(Escape check|Boxed): /.test(c.text))return {basis,ref,site:"mech/boxedin.ts:87",outcome:"sampled",elements:[],claim:c.text};
 if(/^Proven boxed in/.test(c.text))return {basis,ref,site:"mech/boxedin.ts:141",outcome:"trapped",elements:e.crew?[resolveElement(m,e.crew)]:[],
  claim:"Proven boxed in: cannot move 3 m away while blockers hold still",witness:[{name:"escape radius",value:d.proof?.radiusMm,unit:"mm"}]};
 if(/^Trap not proven/.test(c.text))return {basis,site:"mech/boxedin.ts:143",outcome:"not-proven",elements:[],claim:c.text};
 // mech/bridge.ts:421 (raised or lowered, a pass with no element) and :431 (stopped, names its contact).
 if(ref==="bim-lint/src/moves.ts:291"&&/ (raised|lowered)$/.test(c.text))return {basis,ref,site:"mech/bridge.ts:421",outcome:"clear",elements:[],claim:c.text};
 if(ref==="bim-lint/src/moves.ts:291"&&/ stopped: /.test(c.text)){
  const id=d.answer?.contacts?.[0]?.obstacleId;
  return {basis,ref,site:"mech/bridge.ts:431",outcome:d.answer?.state??"blocked",elements:basis==="certified"&&id?[resolveElement(m,String(id))]:[],claim:c.text};
 }
 // mech/dig.ts:132 names its contact only in the words, never in a field: a gap.
 if(ref==="packages/bim-lint/src/move-pave.ts")return {basis,ref,site:"mech/dig.ts:132",outcome:"blocked",elements:[],claim:"Bucket motion refused"};
 if(basis==="certified")return {basis,ref,site:"unrecognised certified call · "+(ref??"no ref"),outcome:"unknown",elements:[],claim:c.text};
 return {basis,ref,site:basis==="sampled"?"sampled · "+(ref??"no ref"):"game-rule calls (spine)",outcome:basis,elements:[],claim:c.text};
}

const MODE_SITES:Record<string,string>={gate:"mode-host.ts:308",travel:"mode-host.ts:332","mast-scan":"mode-host.ts:349","path-verified":"mode-host.ts:361",tag:"spine/match.ts:253",pour:"works-yard.ts:419"};
/** Spine match: every LogEntry with a call or a mode event. */
export function collectSpine(m:Match,meta:Record<string,unknown>){
 const log=new FindingsLog(meta);
 for(const e of m.log){
  if(e.call)log.add({tick:e.tick,crew:e.crew,...spineCall(m,e,e.call)});
  const me:any=e.modeEvent;
  if(me){
   const basis=me.basis==="certified"?"certified":me.basis==="sampled"?"sampled":"game-rule";
   // Mode receipts carry a receipt string and a gate number, never an element id.
   log.add({tick:e.tick,crew:me.crew,basis,site:basis==="certified"?MODE_SITES[me.kind]??"mode-host.ts · "+me.kind:"mode events ("+me.basis+")",
    outcome:me.kind,elements:[],claim:"mode event "+me.kind});
  }
 }
 return log;
}
