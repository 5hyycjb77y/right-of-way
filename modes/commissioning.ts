import {advance,clock,HZ,open,roster,substantiated,teamIds,validEvent,type Clock,type CommissionItem,type CrewInfo,type Mode} from "./contract";
export interface CommissionState extends Clock {
 readonly crews:readonly CrewInfo[]; readonly team:string;
 readonly stamps:readonly CommissionItem[];
}
const core=["hand-crank","breakers","low-bridge","crane-pick","step-free","photo-eye"] as const;
const pending:readonly CommissionItem[]=["breakers","emergency-lighting","cut-door","step-free"];
function age(s:CommissionState):CommissionState {
 return !s.end&&s.tick>=300*HZ ?
  {...s,end:{over:true,reason:"shift whistle; full commissioning not established"}}:s;
}
export const commissioning:Mode<CommissionState>={
 id:"commissioning",
 init(_seed,crews){
  const cc=roster(crews),teams=teamIds(cc); if(teams.length!==1)throw new Error("Commissioning requires one co-op squad");
  return {...clock(),team:teams[0]!,crews:cc,stamps:[]};
 },
 onEvent(s,e){
  if(!validEvent(s,e))return s;
  const n=age({...s,tick:e.tick,seq:e.seq});
  if(n.end||e.kind!=="commission"||!n.crews.some(c=>c.id===e.crew)||n.stamps.includes(e.item)||
     pending.includes(e.item)||!core.some(x=>x===e.item))return n;
  const game=e.item==="hand-crank"||e.item==="photo-eye";
  if(game ? e.basis!=="game rule":e.basis!=="certified"||typeof e.receipt!=="string"||!substantiated(e as typeof e & {receipt:string}))return n;
  const stamps=[...n.stamps,e.item];
  return {...n,stamps,end:core.every(x=>stamps.includes(x))?{over:true,winner:n.team,reason:"all six commissioning items"}:null};
 },
 onTick(s,tick){return advance(s,tick)?age({...s,tick}):s;},
 score:s=>({[s.team]:s.stamps.length}),result:s=>open(s,"partial checklist; full commissioning pending"),
 rules:()=>[
  {rule:"Hand-crank and photo-eye authored challenge results can stamp the game checklist.",basis:"game rule"},
  {rule:"Low Bridge and crane pick require accepted certified receipts.",basis:"certified"},
  {rule:"Breaker sequence, emergency-lighting, cut-door and complete step-free traversal have no enabled scoring producer in this slice.",basis:"pending"},
  {rule:"Win requires all six before the five-minute whistle; no Gold Stamp while dependencies are pending.",basis:"game rule"},
 ],
};
