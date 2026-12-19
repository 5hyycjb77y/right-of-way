// Cup aggregation is pure. Round adapters own simulation and tape validation.
export const version="cup/v1" as const;
export const points=[8,6,5,4,3,2,1,0] as const;
export type Course="works"|"first-bell";
export type RaceSpec={kind:"gp";course:Course;items:boolean}|{kind:"royale"};
export type Leg=RaceSpec&{seed:number};
export type Plan={version:typeof version;seed:number;ranked:boolean;reverseGrid:boolean;initialGrid:number[];schedule:Leg[]};
export type DriverResult={id:number;place:number|null;assisted:boolean;dropped:boolean};
export type Round={grid:number[];tapeDigest:string;results:DriverResult[]};
export type Standing={id:number;points:number;wins:number;best:number|null;head:number;dropped:boolean};
export type Record={plan:Plan;rounds:Round[];standings:Standing[];champion:number|null};
export type RunLeg=(leg:Leg,grid:readonly number[],round:number)=>Omit<Round,"grid">;

function need(ok:unknown,message:string):asserts ok{if(!ok)throw Error("Cup: "+message);}
function mix(n:number){
 n=Math.imul(n^(n>>>16),0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 return (n^(n>>>16))>>>0;
}
const key=(seed:number,id:number)=>mix((seed^Math.imul(id+1,0x9e3779b9))>>>0);
export function plan(seed:number, specs:readonly RaceSpec[],options:{ranked:boolean;reverseGrid:boolean;initialGrid?:readonly number[]}):Plan{
 need(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,"bad seed");
 need(specs.length>0&&specs.length<=16,"bad schedule length");
 need(specs.filter(s=>s.kind==="royale").length<=1,"only one Royale round");
 for(const s of specs)need(s.kind==="royale"||s.kind==="gp"&&(s.course==="works"||s.course==="first-bell")&&typeof s.items==="boolean","bad race spec");
 const ids=options.initialGrid?.slice()??Array.from({length:8},(_,i)=>i).sort((a,b)=>key(seed,a)-key(seed,b)||a-b);
 need(ids.length>=2&&ids.length<=8&&new Set(ids).size===ids.length&&ids.every(i=>Number.isInteger(i)&&i>=0&&i<8),"bad initial grid");
 need(typeof options.ranked==="boolean"&&typeof options.reverseGrid==="boolean","bad format");
 return {version,seed,ranked:options.ranked,reverseGrid:options.reverseGrid,initialGrid:ids,
   schedule:specs.map((s,i)=>s.kind==="gp"?{kind:"gp",course:s.course,items:s.items,seed:mix(seed+i*0x9e3779b9)}:{kind:"royale",seed:mix(seed+i*0x9e3779b9)})};
}
function verifyPlan(p:Plan){
 need(p.version===version,"incompatible version");
 const rebuilt=plan(p.seed,p.schedule,p);
 need(p.schedule.every((s,i)=>s.seed===rebuilt.schedule[i].seed),"forged schedule seed");
}
function scoring(r:DriverResult,p:Plan){return r.place!==null&&!r.dropped&&!(p.ranked&&r.assisted)?r.place:null;}
export function standings(p:Plan,rounds:readonly Round[]):Standing[]{
 const ids=p.initialGrid, results=ids.map(id=>({id,points:0,wins:0,best:null as number|null,head:0,dropped:false}));
 const meetings=new Map<number,Map<number,number>>(ids.map(i=>[i,new Map()]));
 for(const round of rounds){
  const classified=new Map<number,number>();
  for(const r of round.results){
   const row=results.find(s=>s.id===r.id)!;
   if(r.dropped)row.dropped=true;
   const place=scoring(r,p);
   if(place!==null){row.points+=points[place-1];row.wins+=Number(place===1);row.best=Math.min(row.best??9,place);classified.set(r.id,place);}
  }
  // Head-to-head only when both have an eligible classified result.
  for(const [a,pa] of classified)for(const [b,pb] of classified)if(pa<pb){
   const row=meetings.get(a)!;row.set(b,(row.get(b)??0)+1);
  }
 }
 const best=(r:Standing)=>r.best??9;
 const tied=(a:Standing,b:Standing)=>a.points===b.points&&a.wins===b.wins&&best(a)===best(b);
 // Mini-table wins within each tied group, not a potentially cyclic comparator.
 for(const r of results){
  r.head=results.filter(s=>s.id!==r.id&&tied(s,r)).reduce((n,s)=>n+(meetings.get(r.id)!.get(s.id)??0),0);
 }
 return results.sort((a,b)=>b.points-a.points||b.wins-a.wins||best(a)-best(b)||b.head-a.head||key(p.seed,a.id)-key(p.seed,b.id)||a.id-b.id);
}
export function nextGrid(p:Plan,rounds:readonly Round[]):number[]{
 if(!rounds.length)return p.initialGrid.slice();
 const g=standings(p,rounds).filter(r=>!r.dropped).map(r=>r.id);
 return p.reverseGrid?g.reverse():g;
}
function checkRound(p:Plan,round:Round,grid:readonly number[]){
 need(JSON.stringify(round.grid)===JSON.stringify(grid),"grid differs from preceding standings");
 need(typeof round.tapeDigest==="string"&&/^[a-f0-9]{64}$/.test(round.tapeDigest),"missing tape digest");
 need(Array.isArray(round.results)&&round.results.length===grid.length,"missing or extra result");
 const ids=new Set<number>(),places=new Set<number>();
 for(const r of round.results){
  need(grid.includes(r.id)&&!ids.has(r.id)&&typeof r.assisted==="boolean"&&typeof r.dropped==="boolean","bad driver result");
  ids.add(r.id);
  if(r.place!==null){
   need(!r.dropped&&Number.isInteger(r.place)&&r.place>=1&&r.place<=p.initialGrid.length&&!places.has(r.place),"bad or duplicate finish");
   places.add(r.place);
  }
 }
}
export function record(p:Plan,run:RunLeg):Record{
 verifyPlan(p);
 const rounds:Round[]=[];
 for(const [i,leg] of p.schedule.entries()){
  const grid=nextGrid(p,rounds);
  if(grid.length<2)break;
  const result=run(leg,grid.slice(),i);
  const round={grid,tapeDigest:result.tapeDigest,results:result.results.slice().sort((a,b)=>a.id-b.id)};
  checkRound(p,round,grid);rounds.push(round);
 }
 const table=standings(p,rounds);
 return {plan:p,rounds,standings:table,champion:table.find(r=>r.points>0&&!r.dropped)?.id??null};
}
// Validate standings and grids, and optionally replay the real tapes/sim through the supplied adapter.
export function verify(r:Record,run?:RunLeg):Standing[]{
 verifyPlan(r.plan);
 need(Array.isArray(r.rounds)&&r.rounds.length<=r.plan.schedule.length,"bad record length");
 const prefix:Round[]=[];
 for(const round of r.rounds){
  const grid=nextGrid(r.plan,prefix);
  need(grid.length>=2,"round after fewer than two active entries");
  checkRound(r.plan,round,grid);prefix.push(round);
 }
 need(prefix.length===r.plan.schedule.length||nextGrid(r.plan,prefix).length<2,"missing round");
 const result=standings(r.plan,prefix);
 need(JSON.stringify(result)===JSON.stringify(r.standings),"standings differ");
 need((result.find(s=>s.points>0&&!s.dropped)?.id??null)===r.champion,"champion differs");
 if(run)need(JSON.stringify(record(r.plan,run))===JSON.stringify(r),"native replay differs");
 return result;
}
