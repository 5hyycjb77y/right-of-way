// FINDINGS-1 check-only collector. Reads what a finished match already logged and feeds FindingsLog.
// Nothing here runs during play or changes a match: it only reads Match.log (spine), Race.events (Grand Prix)
// and the Royale log. Each certified call site is recognised by its ref and wording and given its file:line.
// Element ids come only from what the call carries (or a lookup of that id in Match.model / the course survey).
// A certified call whose site carries no element id is passed on with no elements, so FindingsLog counts it as a gap.
import {FindingsLog} from "../spine/findings";
export {resolveElement,collectSpine} from "../spine/findings-spine";
import {SWEPT} from "../spine/findings-spine";
import type {Race} from "../prix/race";
import type {Match as RoyaleMatch} from "../royale/match";

/** Grand Prix: Race.events, classified exactly as prix/score.ts caption() does (read, not changed). */
export function collectRace(r:Race,meta:Record<string,unknown>){
 const log=new FindingsLog(meta),gates=r.fit.gates;
 const crew=(i:number)=>r.runners[i]?.c.id;
 const name=(i:number)=>r.runners[i]?.c.def.name??"machine";
 for(const e of r.events){
  const p=e.proof,base={tick:e.tick,crew:crew(e.i)};
  const gate=gates[e.gate];
  if(p&&(e.kind==="hold"||p.state==="not proven")){log.add({...base,basis:"not-proven",site:"prix/race.ts:199",outcome:"not-proven",elements:[],claim:e.text});continue}
  if(p&&p.state==="blocked"&&p.contact&&p.witness){
   const w:any=p.witness;
   log.add({...base,basis:"certified",ref:SWEPT,site:"prix/race.ts:199",outcome:"blocked",
    elements:[{id:p.contact.replace(/#\d+$/,""),kind:"course solid",inModel:false}],claim:`${name(e.i)} ${w?.layer??""} meets it on the chosen route`.replace(/  +/g," "),
    witness:w?.at!==undefined?[{name:"contact along the move",value:w.at,unit:"mm",worse:"min"}]:[]});
   continue;
  }
  if(p&&p.state==="clear"&&(e.kind==="gate"||e.kind==="shortcut"||e.kind==="outside")){
   if(!gate)throw Error("Event names a gate the course does not have: "+e.gate);
   const route=e.kind==="gate"?"":e.kind==="shortcut"?"/inside":"/bypass";
   log.add({...base,basis:"certified",ref:SWEPT,site:e.kind==="gate"?"prix/race.ts:284":"prix/race.ts:202",outcome:"clear",
    elements:[{id:"gate:"+gate.name+route,kind:e.kind==="gate"?"course gate":"course route",inModel:false}],
    claim:e.kind==="gate"?`${name(e.i)} path verified through the gate`:`${name(e.i)} route checked clear before entry`});
   continue;
  }
  // A flip and a pit inspection carry proofs but no route or element id in the event: gaps.
  if(e.kind==="flip"){log.add({...base,basis:"certified",ref:SWEPT,site:"prix/race.ts:145",outcome:"clear",elements:[],claim:"route verdict changed after a pit change"});continue}
  if(e.kind==="inspected"){for(const q of e.proofs??[])log.add({...base,basis:q.state==="not proven"?"not-proven":"certified",ref:SWEPT,site:"prix/race.ts:143",outcome:q.state,elements:[],claim:"pit inspection route verdict"});continue}
  // A foam wall is placed only with a proven passage beside it. The event carries the site and proof id, not the box id.
  if(e.kind==="wall"&&e.proofId){log.add({...base,basis:"certified",ref:SWEPT,site:"items/dispatch.ts:114",outcome:"clear",elements:[],claim:"foam passage proven"});continue}
  log.add({...base,basis:"game-rule",site:"prix game rules · "+e.kind,outcome:e.kind,elements:[],claim:e.text});
 }
 return log;
}

/** Royale: its log has no basis and no checker; every entry is a game rule (the cockpit radios them as "Game rule"). */
export function collectRoyale(m:RoyaleMatch,meta:Record<string,unknown>){
 const log=new FindingsLog(meta);
 for(const e of m.log)log.add({tick:e.t,crew:String(e.i),basis:"game-rule",site:"royale/match.ts:49 · "+e.action,outcome:e.action,elements:[],claim:e.action});
 return log;
}
