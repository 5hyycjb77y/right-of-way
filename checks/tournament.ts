import assert from "node:assert/strict";
import {newMatch,type MapId} from "../spine/match";
import {garage} from "../garage";
import type {CrewState,Pose} from "../spine/contract";

const pairs=garage.flatMap((a,i)=>garage.slice(i+1).map(b=>[a,b] as const));
const args=process.argv.slice(2),smoke=args.includes("--smoke"),enforceTarget=args.includes("--enforce-target");
const mapArg=args.find(x=>x.startsWith("--map="))?.slice(6),only=args.find(x=>x.startsWith("--pair="))?.slice(7);
const seedStart=Number(args.find(x=>x.startsWith("--seed-start="))?.slice(13)??0);
const seedCount=smoke?1:Number(args.find(x=>x.startsWith("--seed-count="))?.slice(13)??2);
const maxTicks=smoke?1200:18000,deliveryTarget=1;
const maps:MapId[]=mapArg?[mapArg as MapId]:["crossdock","works"];

assert(maps.every(map=>map==="crossdock"||map==="works"),"--map must be works or crossdock");
assert(Number.isSafeInteger(seedStart)&&seedStart>=0,"--seed-start must be a non-negative integer");
assert(Number.isSafeInteger(seedCount)&&seedCount>0,"--seed-count must be a positive integer");
assert.equal(garage.length,5,"tournament must cover all five canonical machines");
assert.equal(new Set(garage.map(m=>m.type)).size,garage.length,"duplicate tournament machine type");
assert.equal(new Set(maps).size,maps.length,"duplicate tournament map");

function crossdockStarts(seed:number):readonly [Pose,Pose]{
 const amberY=seed%2===0?-18_000:-22_000,tealY=-40_000-amberY;
 return [
  {x:-25_000,y:amberY,z:0,h:0,level:"yard"},
  {x:25_000,y:tealY,z:0,h:180,level:"yard"},
 ];
}
function makeCrew(def:any,team:number,id:string,pose:Pose):CrewState{
 return {id,team,def,human:false,zones:[pose.level],pose:{...pose},v:0,steer:0,mast:def.mast?.loweredTop??0,holdUntil:0,pinnedSince:null,carrying:false};
}
const avg=(values:number[])=>values.reduce((sum,value)=>sum+value,0)/(values.length||1);
const copyBoard=(value:unknown)=>value===undefined?null:JSON.parse(JSON.stringify(value));

async function race(map:MapId,a:any,b:any,seed:number,swap:boolean){
 const [amber,teal]=map==="crossdock"?crossdockStarts(seed):[
  {x:0,y:0,z:0,h:0,level:"yard" as const},
  {x:0,y:0,z:0,h:180,level:"yard" as const},
 ];
 const amberDef=swap?b:a,tealDef=swap?a:b;
 const crews=[makeCrew(amberDef,0,"amber-1",amber),makeCrew(tealDef,1,"teal-1",teal)];
 const options={boarding:true,map,mode:"capture-the-beacon" as const,scriptId:"tournament",...(map==="crossdock"?{customGrid:true}:{})};
 const g=await newMatch(seed,crews,undefined,undefined,options);
 let ticks=0;
 try{
  assert.equal(g.m.state.options.map,map,`${map}: match initialized the requested map`);
  assert.equal(g.m.state.options.scriptId,"tournament",`${map}: match uses the authored event bot`);
  g.warmup();
  while(g.m.tick<maxTicks&&Math.max(...g.m.scores)<deliveryTarget){await g.step();ticks++}
  assert.equal(ticks,g.m.tick,"race step counter diverged from match tick");
  assert.equal(g.m.scores.length,2,"race must retain both team scores");
  assert(g.m.scores.every(n=>Number.isSafeInteger(n)&&n>=0),"invalid delivery score");
  assert(ticks>0&&ticks<=maxTicks,"race exceeded its tick limit or never advanced");
  const winner=g.m.scores[0]===g.m.scores[1]?0:g.m.scores[0]>g.m.scores[1]?1:2;
  const runtimeRigs=g.m.crews.map(c=>{
   const def=c.def as any;
   return {id:c.id,type:def.type,maxSpeed:def.maxSpeed,accel:def.accel,maxSteerDeg:def.maxSteerDeg,
    turnRadiusMm:def.turnRadiusMm,laserReachMm:def.laserReachMm};
  });
  return {winner,deliveries:[...g.m.scores],ticks,seed,swap,map,amberRig:amberDef.type,tealRig:tealDef.type,
   starts:(g.m.state.spawn as Pose[]).map(p=>({...p})),endPoses:g.m.crews.map(c=>({...c.pose})),
   board:copyBoard(g.m.modeState.config.beaconBoard),runtimeRigs};
 }finally{g.close()}
}

async function tournament(map:MapId){
 const pairResults=[];
 for(let pi=0;pi<pairs.length;pi++){
  const [a,b]=pairs[pi]!,key=`${a.type}-vs-${b.type}`;
  if(only&&only!==String(pi)&&only!==key)continue;
  const rows=[];
  for(let offset=0;offset<seedCount;offset++){
   const sample=seedStart+offset,mapIndex=map==="crossdock"?0:1;
   const seed=(0x524f5700+mapIndex*1_000_000+sample)>>>0;
   rows.push(await race(map,a,b,seed,false));
   rows.push(await race(map,a,b,seed,true));
  }
  const wins=rows.filter(r=>r.winner===(r.swap?2:1)).length;
  const losses=rows.filter(r=>r.winner===(r.swap?1:2)).length;
  const draws=rows.filter(r=>r.winner===0).length;
  const deltas=Array.from({length:seedCount},(_,i)=>{
   const first=rows[i*2]!,second=rows[i*2+1]!;
   assert.equal(first.swap,false,`${key}: first race must use base sides`);
   assert.equal(second.swap,true,`${key}: second race must swap sides`);
   assert.equal(first.seed,second.seed,`${key}: side swap must reuse its paired seed`);
   assert.deepEqual(first.board,second.board,`${key}: side swap must reuse its paired map objective`);
   assert.deepEqual(first.starts,second.starts,`${key}: side swap must reuse its paired spawn points`);
   return (first.deliveries[0]!-first.deliveries[1]!)+(second.deliveries[1]!-second.deliveries[0]!);
  });
  const mean=avg(deltas),sd=seedCount>1?Math.sqrt(deltas.reduce((n,x)=>n+(x-mean)**2,0)/(seedCount-1)):0;
  assert.equal(rows.length,seedCount*2,`${key}: paired race count`);
  assert.equal(wins+losses+draws,rows.length,`${key}: win/loss/draw accounting`);
  for(const row of rows){
   assert.equal(row.amberRig,row.swap?b.type:a.type,`${key}: amber rig changed unexpectedly`);
   assert.equal(row.tealRig,row.swap?a.type:b.type,`${key}: teal rig changed unexpectedly`);
   assert.equal(row.winner,row.deliveries[0]===row.deliveries[1]?0:row.deliveries[0]!>row.deliveries[1]!?1:2,`${key}: winner disagrees with score`);
   if(smoke)assert(row.ticks<=maxTicks,`${key}: smoke tick limit`);
  }
  pairResults.push({pair:key,rigA:a.type,rigB:b.type,seeds:seedCount,seedStart,races:rows.length,wins,losses,draws,
   deliveriesA:rows.reduce((n,r)=>n+r.deliveries[r.swap?1:0]!,0),deliveriesB:rows.reduce((n,r)=>n+r.deliveries[r.swap?0:1]!,0),
   timeouts:rows.filter(r=>r.ticks===maxTicks).length,pairedMean:mean,
   paired95:seedCount>1?[mean-1.96*sd/Math.sqrt(seedCount),mean+1.96*sd/Math.sqrt(seedCount)]:null,rows});
 }
 assert(pairResults.length>0,"Unknown pairing "+only);
 assert.equal(pairResults.length,only?1:pairs.length,"missing tournament pair result");
 const byRig=Object.fromEntries(garage.map(m=>[m.type,{games:0,wins:0,losses:0,draws:0,points:0}]));
 for(const pair of pairResults){
  const a=byRig[pair.rigA]!,b=byRig[pair.rigB]!;
  a.games+=pair.races;b.games+=pair.races;
  a.wins+=pair.wins;b.losses+=pair.wins;
  a.losses+=pair.losses;b.wins+=pair.losses;
  a.draws+=pair.draws;b.draws+=pair.draws;
  a.points+=pair.wins+pair.draws/2;b.points+=pair.losses+pair.draws/2;
 }
 const totalPoints=Object.values(byRig).reduce((n,r)=>n+r.points,0);
 const totalDecisions=Object.values(byRig).reduce((n,r)=>n+r.wins,0);
 const perRig=Object.fromEntries(Object.entries(byRig).map(([type,r])=>[type,{
  ...r,winSharePct:totalDecisions?r.wins/totalDecisions*100:null,pointsSharePct:totalPoints?r.points/totalPoints*100:0,matchPointPct:r.games?r.points/r.games*100:0,
  tiePct:r.games?r.draws/r.games*100:0,
 }]));
 const completeMap=pairResults.length===pairs.length&&seedStart===0&&seedCount===2;
 return {map,scriptId:"tournament",mode:"capture-the-beacon",tickLimit:maxTicks,deliveryTarget,seedsPerPair:seedCount,seedStart,
  races:pairResults.reduce((n,r)=>n+r.races,0),decisions:totalDecisions,ties:pairResults.reduce((n,r)=>n+r.draws,0),noDecisions:totalDecisions===0,
  machines:garage.map(m=>m.type),tuning:garage.map(({type,maxSpeed,accel,maxSteerDeg,turnRadiusMm,laserReachMm})=>({type,maxSpeed,accel,maxSteerDeg,turnRadiusMm,laserReachMm})),pairResults,perRig,
  winShareTargetPct:30,winShareTargetMet:completeMap&&totalDecisions>0?Object.values(perRig).every(r=>r.winSharePct!==null&&r.winSharePct<=30+1e-9&&r.pointsSharePct<=30+1e-9):false,
  method:{pairing:"Every unordered rig pair; same seeded board is replayed after swapping rigs between amber and teal",sideBalance:"1 base-side and 1 swapped-side race per seed",scoring:"Capture the Beacon reducer unchanged; tournament stops at the first delivery (1 point) or 18,000 ticks (5 min)",points:"Win=1, tie=0.5 per rig; outright win share excludes ties and divides each rig's wins by all decisive wins; points share includes half-points for ties",bot:"scriptId=tournament; newMatch.step() with no injected human controls",crossdockStarts:"Two mirrored southern-apron lines at x=±25m, y=−18/−22m; paired seeds rotate which team gets each line while keeping the same Beacon board",worksStarts:"Integrated setupWorks uses deterministic team starts at the Dock/Forge gates, with the translated W3 home-pad board; no old compact W2 spawns"}};
}

async function main(){
 assert(!smoke||seedCount===1,"smoke mode must run one paired seed");
 const results=[];
 for(const map of maps)results.push(await tournament(map));
 const output={mode:smoke?"smoke":"tournament",tickLimit:maxTicks,deliveryTarget,machines:garage.map(m=>m.type),results,
  winShareTargetMet:maps.length===2&&results.every(r=>r.winShareTargetMet===true)};
 assert.equal(output.tickLimit,smoke?1200:18000);
 assert.equal(output.machines.length,5);
 if(enforceTarget){
  assert(maps.length===2&&results.every(r=>r.winShareTargetMet===true),"Complete tournament must cover both maps, all 10 rig pairs, and 2 side-swapped seeds per pair.");
  for(const result of results){
   assert(result.decisions>0,`${result.map}: all tournament results are ties; zero decisive games cannot pass the balance target`);
   for(const [rig,stat] of Object.entries(result.perRig)){
    assert((stat as any).winSharePct!==null,`${result.map}/${rig}: win share unavailable with no decisive matches`);
    assert((stat as any).winSharePct<=30+1e-9,`${result.map}/${rig} outright win share ${((stat as any).winSharePct).toFixed(2)}% exceeds 30%`);
    assert((stat as any).pointsSharePct<=30+1e-9,`${result.map}/${rig} points share ${((stat as any).pointsSharePct).toFixed(2)}% exceeds 30%`);
   }
  }
 }
 console.log(JSON.stringify(output,null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
