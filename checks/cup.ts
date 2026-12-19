import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from "node:fs";
import {points,plan,nextGrid,record,standings,verify,type DriverResult,type Leg,type RaceSpec,type Round} from "../cup";
import {Race,elapsed} from "../prix/race";
import {survey} from "../prix/course";
import {garage} from "../garage";
import {Match,rank} from "../royale/match";
import {R} from "../royale/rules";
import {digest} from "../spine/history";

const cap=36000, sample=7500, spec:RaceSpec[]=[
 {kind:"gp",course:"works",items:false},{kind:"gp",course:"first-bell",items:true},
 {kind:"gp",course:"works",items:true},{kind:"gp",course:"first-bell",items:false},
];
const mixed:RaceSpec[]=[...spec.slice(0,3),{kind:"royale"}];
let courses:ReturnType<typeof survey>[]|undefined;
function fit(bell:boolean){return (courses??=[survey(false),survey(true)])[+bell]!;}
function native(seed:number){
 const run=(leg:Leg,grid:readonly number[],round:number)=>{
  assert.equal(grid.length,8,"native harness has eight bot entries");
  if(leg.kind==="royale"){
   const m=new Match(leg.seed,[],true,true,"fast");
   const at=m.crews.map(c=>c.at);
   for(const c of m.crews)c.at=at[grid.indexOf(c.i)]!;
   while(!m.finished&&m.t<=R.end)m.step();
   assert(m.finished);
   const live=m.live.sort(rank);
   const results=m.crews.map(c=>{
    const i=live.indexOf(c);
    // A native tie is not assigned a fictitious classified place.
    const solo=i>=0&&!(i>0&&!rank(live[i-1]!,c))&&!(i+1<live.length&&!rank(c,live[i+1]!));
    return {id:c.i,place:solo?i+1:null,assisted:false,dropped:false};
   });
   const tape={kind:"royale",seed:leg.seed,grid,ticks:m.t,winner:m.winner,final:m.hash(),events:digest(m.log),results};
   return {tape,results,tapeDigest:digest(tape), machines:m.crews.map(c=>R.roles[c.role]!)};
  }
  const bell=leg.course==="first-bell",f=fit(bell);
  // Align seed modulo to keep the unmodified Race roster fixed through the cup.
  const raceSeed=leg.seed-leg.seed%garage.length+seed%garage.length;
  const race=new Race({seed:raceSeed,bell,round:round+1,human:false,pick:"flatbed",items:leg.items,bots:"fast"},f);
  for(const r of race.runners){
   r.slot=grid.indexOf(r.i);r.priority=r.slot;
   r.startLane=bell?r.slot%2:0;
   r.c.pose={...f.gates[0]!.routes[r.startLane]!.start};
  }
  while(!race.done&&race.tick<cap){race.step();race.sync();}
  const classified=race.standings().filter(c=>c.finish>0);
  assert(classified.every(c=>c.verified===f.gates.length),"finish without all gates");
  const results=race.runners.map(r=>{
   const i=classified.indexOf(r);
   return {id:r.i, place:i<0?null:i+1, assisted:false,dropped:false};
  });
  const tape={kind:"gp",course:leg.course,grid,seed:raceSeed,items:leg.items,ticks:race.tick,done:race.done,
   final:race.fingerprint(),events:digest(race.events),results,elapsed:race.runners.map(r=>r.finish?elapsed(r):null)};
  return {tape,results,tapeDigest:digest(tape), machines:race.runners.map(r=>r.entry)};
 };
 const tapes:ReturnType<typeof run>[]=[];
 return {tapes,run(leg:Leg,grid:readonly number[],round:number){
  const data=run(leg,grid,round);tapes.push(data);
  return {tapeDigest:data.tapeDigest,results:data.results};
 }};
}
const samplePlan=plan(sample,mixed,{ranked:false,reverseGrid:true});
const expected="221da8b0cecd79deb67f82d1926fca4064d039e7a59f2a4009dc62bb789cd318";

function policy(){
 assert.deepEqual([...points],[8,6,5,4,3,2,1,0]);
 const q=plan(123,spec.slice(0,2),{ranked:true,reverseGrid:false,initialGrid:[0,1,2,3]});
 const result=(id:number,place:number|null,assisted=false,dropped=false):DriverResult=>({id,place,assisted,dropped});
 const first=[result(0,1,true),result(1,2),result(2,null,false,true),result(3,null)];
 const tapeDigest="0".repeat(64), r:Round={grid:[0,1,2,3],tapeDigest,results:first};
 assert.deepEqual(nextGrid(q,[r]).slice(0,1),[1]);assert(!nextGrid(q,[r]).includes(2));
 assert.equal(standings(q,[r]).find(x=>x.id===0)!.points,0);
 assert.equal(standings({...q,ranked:false},[r]).find(x=>x.id===0)!.points,8);
 assert.equal(standings(q,[r]).find(x=>x.id===3)!.best,null);
 assert.throws(()=>record(q,()=>({tapeDigest,results:[first[0]!,first[0]!,first[2]!,first[3]!]})),/bad driver/);
 assert.throws(()=>record(q,()=>({tapeDigest,results:[result(0,2),result(1,2),first[2]!,first[3]!]})),/duplicate finish/);
 const two=plan(1,spec.slice(0,2),{ranked:false,reverseGrid:false,initialGrid:[0,1]});
 const closed=record(two,()=>({tapeDigest,results:[result(0,1),result(1,null,false,true)]}));
 assert.equal(closed.rounds.length,1);assert.equal(closed.champion,0);verify(closed);
 const abandoned=record(two,()=>({tapeDigest,results:[result(0,null,false,true),result(1,null,false,true)]}));
 assert.equal(abandoned.champion,null);verify(abandoned);
 assert.throws(()=>verify({...closed,champion:1}),/champion differs/);
 const reverse=plan(123,spec.slice(0,2),{ranked:true,reverseGrid:true,initialGrid:[0,1,2,3]});
 assert.deepEqual(nextGrid(reverse,[r]),nextGrid(q,[r]).reverse());
 // Equal total points, wins and best finish. 0 beats 1 in two of three shared finishes.
 const tm=plan(2,[...spec,...spec],{ranked:false,reverseGrid:false,initialGrid:[0,1,2,3,4,5,6,7]});
 const h=(a:number,b:number):Round=>({grid:tm.initialGrid,tapeDigest,results:[result(0,a),result(1,b)]});
 const st=standings(tm,[h(2,3),h(2,3),h(4,2)]);
 assert.equal(st[0]!.id,0);assert.equal(st[0]!.points,st[1]!.points);assert.equal(st[0]!.head,2);assert.equal(st[1]!.head,1);
}
function sampleGate(print:boolean){
 policy();
 const a=native(sample),r=record(samplePlan,a.run),b=native(sample);
 verify(r,b.run);
 assert.deepEqual(a.tapes,b.tapes);
 const pin=digest(r.standings);
 assert.equal(pin,expected,"standings pin");
 const bad=JSON.parse(JSON.stringify(r));
 bad.rounds[0].tapeDigest="f".repeat(64);
 if(!print){
  // Different receipts also refuse at the native replay boundary.
  let i=0;
  assert.throws(()=>verify(bad,()=>{const t=a.tapes[i++]!;return {tapeDigest:t.tapeDigest,results:t.results};}),/native replay differs/);
 }
 console.log(JSON.stringify({standingsDigest:pin,record:r,tapes:a.tapes.map(t=>t.tape)},null,2));
}
const summary=(era:ReturnType<typeof native>["tapes"][number],id:number)=>({id,slot:era.tape.grid.indexOf(id),machine:era.machines[id]});
function cohort(dir:string,start:number,end:number){
 assert(start>=7500&&end<=7600&&start<end);
 mkdirSync(dir,{recursive:true});
 for(let seed=start;seed<end;seed++){
  const path=dir+"/"+seed+".json";
  if(existsSync(path))continue; // Existing seeds are validated below by aggregate().
  const q=plan(seed,spec,{ranked:false,reverseGrid:true}),ctx=native(seed),r=record(q,ctx.run),a=ctx.tapes[0]!;
  verify(r);
  const initial=q.initialGrid, winner=a.results.find(x=>x.place===1);
  const standings=r.standings;
  assert.equal(r.champion,standings[0]!.id,"cohort produced no eligible champion");
  const row={seed,first:winner?summary(a,winner.id):null,cup:summary(a,standings[0]!.id),roster:initial.map(id=>summary(a,id)),
   gates:r.rounds.map((x,i)=>({course:q.schedule[i]!.kind==="gp"?(q.schedule[i] as Extract<Leg,{kind:"gp"}>).course:"royale",
   grid:x.grid,digest:x.tapeDigest,finish:x.results.filter(y=>y.place!==null).length,ticks:ctx.tapes[i]!.tape.ticks})), standings:digest(standings)};
  writeFileSync(path+".tmp",JSON.stringify(row)+"\n");
  renameSync(path+".tmp",path); console.error("sealed",seed,row.gates.map(x=>x.ticks).join("/"));
 }
}
function aggregate(dir:string){
 const rows=[];
 for(let seed=7500;seed<7600;seed++){
  const path=dir+"/"+seed+".json";
  if(existsSync(path)){const row=JSON.parse(readFileSync(path,"utf8"));
   assert(row.seed===seed&&row.gates.length===4&&row.roster.length===8&&row.gates.every((g: {digest:string})=>/^[a-f0-9]{64}$/.test(g.digest)));
   rows.push(row);}
 }
 const empty=()=>({slots:Array(8).fill(0) as number[],machines:{} as Record<string,number>,withoutWinner:0});
 const cup=empty(),first=empty(),exposure:Record<string,number>={};let winnerChanges=0,dnf=0;
 for(const r of rows){
  for(const x of r.roster)exposure[x.machine]=(exposure[x.machine]??0)+1;
  for(const [x,table] of [[r.first,first],[r.cup,cup]]){
   if(!x){table.withoutWinner++;continue}
   table.slots[x.slot]++;table.machines[x.machine]=(table.machines[x.machine]??0)+1;
  }
  if(r.first?.id!==r.cup.id)winnerChanges++;
  for(const g of r.gates)dnf+=8-g.finish;
 }
 console.log(JSON.stringify({complete:rows.length,planned:100,rounds:rows.length*4,seedFirst:rows[0]?.seed,seedLast:rows.at(-1)?.seed,
  reverseGrid:true,exposure,first,cup,winnerChanges,dnf},null,2));
}
const [cmd,dir,start,end]=process.argv.slice(2);
if(cmd==="cohort"){assert(dir);cohort(dir,+(start??7500),+(end??7600));}
else if(cmd==="aggregate"){assert(dir);aggregate(dir);}
else sampleGate(cmd==="pin");
