import {advance,clock,highest,HZ,open,roster,seed32,substantiated,teamIds,validEvent,zeros,type Clock,type CrewInfo,type Mode} from "./contract";
const HALF=180*HZ, OT_HALF=30*HZ, END=2*HALF, OT_END=END+2*OT_HALF;
const legAt=(tick:number)=>tick<HALF?0:tick<END?1:tick<END+OT_HALF?2:3;
export interface PourState extends Clock {
 readonly teams:readonly string[];readonly crews:readonly CrewInfo[];
 readonly points:Record<string,number>;readonly volumes:Record<string,number>;
 readonly ids:readonly string[];readonly legCounts:readonly number[];
}
export function createPour(firstOffense?:string):Mode<PourState> {
 function age(s:PourState):PourState{
  if(s.end||s.tick<END)return s;
  const end=highest(s.points,s.tick>=OT_END?"mirrored overtime":"halftime-swapped regulation");
  return (s.tick<OT_END&&end.draw) || (s.tick>=END&&s.tick<OT_END && s.legCounts.slice(2).some(n=>n>0))
   ? s : {...s,end};
 }
 return {id:"the-pour",init(seed,crews){
  const cc=roster(crews),ts=teamIds(cc);
  if(ts.length!==2 || (firstOffense!==undefined && !ts.includes(firstOffense))) throw new Error("The Pour requires two teams and a valid opening offense");
  const lead=firstOffense??ts[seed32(seed)%2]!,teams=[lead,ts.find(x=>x!==lead)!];
  return {...clock(),teams,crews:cc,points:zeros(teams),volumes:zeros(teams),ids:[],legCounts:[0,0,0,0]};
 },onEvent(s,e){
  if(!validEvent(s,e))return s;
  // Defer final appraisal until both mirrored overtime slots have elapsed.
  const n=s.tick>=END && s.tick<OT_END && e.tick<OT_END ? {...s,tick:e.tick,seq:e.seq} : age({...s,tick:e.tick,seq:e.seq});
  if(n.end||e.kind!=="pour"||!substantiated(e)||!e.pourId||n.ids.includes(e.pourId)||
   !Number.isFinite(e.volumeM3)||e.volumeM3!==8)return n;
  const leg=legAt(e.tick),t=n.teams[leg%2]!;
  if(n.crews.find(c=>c.id===e.crew)?.team!==t||n.legCounts[leg]!>=3)return n;
  return {...n,points:{...n.points,[t]:n.points[t]!+1},volumes:{...n.volumes,[t]:n.volumes[t]!+e.volumeM3},
   ids:[...n.ids,e.pourId],legCounts:n.legCounts.map((x,i)=>i===leg?x+1:x)};
 },onTick(s,tick){return advance(s,tick)?age({...s,tick}):s;},
 score:s=>({...s.points}),result:s=>open(s,s.tick>=END?"mirrored overtime":"offense completes certified pours"),
 rules:()=>[
  {rule:"Only a verified, unique full eight-cubic-metre pour by the active offense scores; three pours per assault leg.",basis:"certified"},
  {rule:"Two 180-second assault legs swap roles; tied regulation gets 60 seconds, split equally between teams.",basis:"game rule"},
  {rule:"Refused motion, heat hold and defensive stalls award no point in this reducer.",basis:"game rule"},
  {rule:"Trench/slope access is pending and does not score.",basis:"pending"},
 ]};
}
