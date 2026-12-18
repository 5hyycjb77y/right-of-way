import {advance,clock,HZ,open,roster,seed32,substantiated,teamIds,validEvent,zeros,type Clock,type CrewInfo,type Mode,type ModeResult} from "./contract";
const LIMIT=180*HZ,PENALTY=3*HZ;
interface Run {
 readonly coveredTo:number; readonly lastMotionSeq:number; readonly gates:number;
 readonly invalid:boolean; readonly gateTick:number; readonly scanned:boolean; readonly penaltyTicks:number;
 readonly contacts:readonly {tick:number;id:string;receipt:string}[];
 readonly finishedAt:number|null; readonly verifiedTicks:number|null; readonly witness:string|null;
}
export interface TrialState extends Clock {
 readonly seed:number; readonly crews:readonly CrewInfo[]; readonly runs:Record<string,Run>;
}
const blank=():Run=>({coveredTo:0,lastMotionSeq:-1,gates:0,gateTick:-1,invalid:false,scanned:false,penaltyTicks:0,contacts:[],finishedAt:null,verifiedTicks:null,witness:null});
export function trialLeaderboards(s:TrialState) {
 const classes=[...new Set(s.crews.map(c=>c.machine))].sort();
 return Object.fromEntries(classes.map(k=>[k,s.crews.filter(c=>c.machine===k)
   .flatMap(c=>{const r=s.runs[c.id]!;return r.verifiedTicks===null?[]:[{crew:c.id,team:c.team,ticks:r.verifiedTicks,witness:r.witness!}];})
   .sort((a,b)=>a.ticks-b.ticks || (a.crew<b.crew?-1:a.crew>b.crew?1:0))]));
}
function conclude(s:TrialState):ModeResult {
 const tables=Object.values(trialLeaderboards(s));
 if (tables.length!==1) return {over:true,reason:"separate machine-class leaderboards; no pooled winner"};
 const rows=tables[0]!,best=rows[0];
 if(!best)return {over:true,reason:"no verified finish"};
 const tied=rows.filter(r=>r.ticks===best.ticks).map(r=>r.team);
 return new Set(tied).size>1 ? {over:true,draw:true,reason:"equal certified elapsed time"}:
  {over:true,winner:best.team,reason:"lowest certified elapsed time"};
}
export function createTimeTrial(scanGate:number):Mode<TrialState>{
 if(!Number.isInteger(scanGate)||scanGate<1||scanGate>10)throw Error("Authored mast-scan gate required (1 to 10)");
 const expire=(s:TrialState):TrialState=>!s.end&&s.tick>=LIMIT?{...s,end:conclude(s)}:s;
 return {
  id:"certified-time-trial",
  init(seed,crews){
   const cc=roster(crews); if(cc.length<1||cc.length>8) throw new Error("Time trial needs one to eight crews");
   return {...clock(),seed:seed32(seed),crews:cc,runs:Object.fromEntries(cc.map(c=>[c.id,blank()]))};
  },
  onEvent(s,e){
   if(!validEvent(s,e))return s;
   const n=expire({...s,tick:e.tick,seq:e.seq});
   if(n.end||e.basis!=="certified"||!(e.kind==="travel"||e.kind==="mast-scan"||e.kind==="gate"||e.kind==="path-verified"))return n;
   const r=Object.hasOwn(n.runs,e.crew) ? n.runs[e.crew] : undefined;
   if(!r||r.invalid||r.verifiedTicks!==null||!substantiated(e))return n;
   let next=r;
   if(e.kind==="travel" && r.finishedAt===null){
    // Reject a gap, overlap or unverified motion; never silently grant trial completion.
    if(e.fromTick!==r.coveredTo||e.tick<=e.fromTick||e.verdict==="not-proven"||
       (e.verdict==="clear"&&(!Number.isFinite(e.marginMm)||e.marginMm!<60))||
       (e.verdict==="blocked"&&!e.firstContact))next={...r,invalid:true};
    else if(e.verdict==="blocked") next={...r,coveredTo:e.tick,lastMotionSeq:e.seq,penaltyTicks:r.penaltyTicks+PENALTY,
     contacts:[...r.contacts,{tick:e.tick,id:e.firstContact!,receipt:e.receipt}]};
    else next={...r,coveredTo:e.tick,lastMotionSeq:e.seq};
   }
   if(e.kind==="mast-scan" && e.parked&&e.gate===scanGate&&r.gates===scanGate-1&&r.coveredTo===e.tick)next={...r,scanned:true};
   if(e.kind==="gate"&&e.gate===r.gates+1&&e.gate<=10&&r.coveredTo===e.tick&&e.tick>r.gateTick&&
      (e.gate!==scanGate||r.scanned))next={...r,gates:e.gate,gateTick:e.tick,finishedAt:e.gate===10?e.tick:null};
   if(e.kind==="path-verified"&&r.finishedAt!==null&&r.lastMotionSeq===e.lastMotionSeq)next={...r,witness:e.receipt,verifiedTicks:r.finishedAt+r.penaltyTicks};
   if(next===r)return n;
   const runs={...n.runs,[e.crew]:next};
   return {...n,runs,end:Object.values(runs).every(x=>x.verifiedTicks!==null||x.invalid)?conclude({...n,runs}):null};
  },
  onTick(s,tick){return advance(s,tick)?expire({...s,tick}):s;},
  score(s){
   const scores=zeros(teamIds(s.crews));
   // D11 interface is numeric team points, not elapsed time; expose ordered gate count
   // only once the path is verified. Leaderboards/results use certified elapsed time.
   for(const c of s.crews)if(s.runs[c.id]?.verifiedTicks!==null)scores[c.team]=Math.max(scores[c.team]!,10);
   return scores;
  },
  result:s=>open(s,"ten ordered gates, certified path and time"),
  rules:()=>[
   {rule:"Ten ordered gates; class-specific times and 180-second deadline.",basis:"game rule"},
   {rule:"Host receipts must cover uninterrupted motion; Clear requires ≥60 mm margin. The stationary Blocked trial step retains named contact.",basis:"certified"},
   {rule:"A named certified Blocked touch adds 180 ticks (+3 seconds).",basis:"game rule"},
   {rule:"Mast receipt is parked-only; independently checked whole path is required before scoring a finish.",basis:"certified"},
  ],
 };
}
