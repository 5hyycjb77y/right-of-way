import {advance,clock,highest,HZ,open,roster,seed32,teamIds,validEvent,zeros,type Clock,type CrewInfo,type Mode} from "./contract";
export const tagBasis={laser:"game rule",confinement:"certified"} as const;
type Variant="classic"|"infection";
interface Swap {readonly next:string;readonly at:number;}
export interface TagState extends Clock {
 readonly crews:readonly CrewInfo[]; readonly seekers:readonly string[]; readonly points:Record<string,number>;
 readonly swap:Swap|null; readonly overtime:boolean;
}
export function createYardTag(variant:Variant):Mode<TagState>{
 const deadline=240*HZ, overtimeEnd=270*HZ,limit=10;
 const team=(s:TagState,id:string)=>s.crews.find(c=>c.id===id)?.team;
 function age(s:TagState):TagState {
  if(s.end) return s;
  const n=s.swap && s.tick>=s.swap.at ? {...s,seekers:[s.swap.next],swap:null} : s;
  if(n.tick<deadline)return n;
  if(variant==="classic") {
   const end=highest(n.points,n.tick>=overtimeEnd?"classic overtime buzzer":"four-minute classic buzzer");
   if(n.tick<overtimeEnd&&(n.overtime||end.draw))return {...n,overtime:true};
   return {...n,end};
  }
  const surviving=teamIds(n.crews.filter(c=>!n.seekers.includes(c.id)));
  return {...n,end:surviving.length===1 ? {over:true,winner:surviving[0]!,reason:"runner team survived the buzzer"} :
   {over:true,draw:true,reason:"multiple runner teams survived the buzzer"}};
 }
 return {id:"yard-tag",init(seed,crews){
  const cc=roster(crews);
  if(cc.length<2||cc.length>8)throw new Error("Yard Tag needs two to eight crews");
  const declared=cc.filter(c=>c.role==="surveyor").map(c=>c.id), ordered=cc.map(c=>c.id).sort();
  const count=variant==="classic"?1:Math.min(2,cc.length-1);
  if(declared.length && declared.length!==count)throw new Error("Wrong number of declared Surveyors");
  const start=seed32(seed)%ordered.length;
  const pool=ordered.filter(id=>cc.find(c=>c.id===id)?.role!=="runner");
  const ranked=[...ordered.slice(start),...ordered.slice(0,start)].filter(id=>pool.includes(id));
  const seekers=declared.length?declared:ranked.slice(0,count);
  if(seekers.length!==count)throw new Error("Not enough eligible Surveyors");
  return {...clock(),crews:cc,seekers,points:zeros(teamIds(cc)),swap:null,overtime:false};
 },onEvent(s,e){
  if(!validEvent(s,e))return s;
  const n=age({...s,tick:e.tick,seq:e.seq});
  if(n.end||n.swap||e.kind!=="tag"||(e.method!=="laser"&&e.method!=="confinement")||e.basis!==tagBasis[e.method]||!n.seekers.includes(e.by)||
    n.seekers.includes(e.victim)||team(n,e.victim)===undefined||
    (e.method==="laser" && !(Number.isFinite(e.transmission) && e.transmission!>=0.5 && e.transmission!<=1)))return n;
  const by=team(n,e.by)!;
  const points={...n.points,[by]:n.points[by]!+1};
  if(variant==="classic")return {...n,points,swap:{next:e.victim,at:e.tick+2*HZ},
   end:points[by]!>=limit?{over:true,winner:by,reason:"ten accepted tags"}:null};
  const seekers=[...n.seekers,e.victim];
  return {...n,points,seekers,
   end:seekers.length===n.crews.length?{over:true,winner:"surveyors",reason:"all runners tagged"}:null};
 },onTick(s,tick){return advance(s,tick)?age({...s,tick}):s;},
 score:s=>({...s.points}),result:s=>open(s,"surveyors chase runners"),rules:()=>[
  {rule:"Laser tags use the game sight test at transmission ≥ 0.5.",basis:"game rule"},
  {rule:"Confinement tags require an accepted native verdict.",basis:"certified"},
  {rule:variant==="classic"?"Classic swaps It after a two-second hold; ten tags or the four-minute score decides; tied Classic gets 30 seconds.":"Infection converts runners immediately; all-infected or remaining runners at four minutes decides.",basis:"game rule"},
  {rule:"Dark-yard breaker, work light/glare and cut-door behavior do not score.",basis:"pending"},
  {rule:"Sampled Boxed In feedback never counts as a tag.",basis:"sampled"},
 ]};
}
