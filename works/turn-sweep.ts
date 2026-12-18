import {checkTurnMove,type TurnMoveAnswer} from "../../../moves-answer/packages/bim-lint/src/moves";

/** A local report, never an engine certificate with a synthesized basis. Every
 * accepted answer covers a closed interval, including both joining endpoints.
 * Only refinement-budget failures can trigger another full swept check. */
export function checkContinuousTurn(...[model,spec,links]:Parameters<typeof checkTurnMove>){
  const spans:{fromDeg:number;toDeg:number;state:TurnMoveAnswer["state"]}[]=[];
  const leaves:TurnMoveAnswer[]=[];
  function visit(fromDeg:number,toDeg:number,depth:number){
    const result=checkTurnMove(model,{...spec,fromDeg,toDeg},links);
    if(result.state==="not-proven"&&depth<8&&result.unresolvedEvidence.length&&
      result.unresolvedEvidence.every(e=>e.reason==="turn-step-budget")){
      const mid=(fromDeg+toDeg)/2;
      visit(fromDeg,mid,depth+1);
      visit(mid,toDeg,depth+1);
    }else{
      spans.push({fromDeg,toDeg,state:result.state});
      leaves.push(result);
    }
  }
  visit(spec.fromDeg,spec.toDeg,0);
  const state:TurnMoveAnswer["state"]=leaves.some(r=>r.state==="blocked")?"blocked":
    leaves.every(r=>r.state==="clear")?"clear":"not-proven";
  const bounds=leaves.map(r=>r.minimumClearance).filter(r=>r!==null);
  const best=bounds.slice().sort((a,b)=>(a.upperMm??Infinity)-(b.upperMm??Infinity))[0];
  const minimumClearance=state==="clear"&&bounds.length===leaves.length&&best?
    {...best,lowerMm:Math.min(...bounds.map(b=>b.lowerMm))}:null;
  return {state,minimumClearance,spans,contacts:leaves.flatMap(r=>r.contacts),
    unresolved:[...new Set(leaves.flatMap(r=>r.unresolved))],
    unresolvedEvidence:leaves.flatMap(r=>r.unresolvedEvidence)};
}
