import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {Race,Key,elapsed,leg,type Config,type Event} from "../../prix/race";
import {survey,type Survey} from "../../prix/course";
import {paddock,tools} from "../../prix/pit";
import {garage} from "../../garage";
import {digest} from "../../spine/history";

type Course="works"|"first-bell";
type Candidate={choices:number[];pit:number[];est:number};
type Profile={ticks:number;clock:number;penalty:number;splits:number[];gates:number[];finish:number;misses:number;verified:number};
const range=[7000,7100] as const, cap=36000;
const controls=[Key.One,Key.Two,Key.Three];
class Refused extends Error{}
function seal(path:string, value:unknown){
 writeFileSync(path+".partial",JSON.stringify(value)+"\n");
 renameSync(path+".partial",path);
}
const machines=garage.map(m=>m.type);
const _courses:Course[]=["works","first-bell"];
const [command,selected,dir="par"]=process.argv.slice(2);
const courses=selected==="both"?_courses:_courses.filter(c=>c===selected);
assert(courses.length,"usage: run.ts search|bots|replay works|first-bell|both output-dir");

function profile(events:readonly Event[],i:number,fit:Survey,start:number,finish:number,penalty:number):Profile{
 const mine=events.filter(e=>e.i===i);
 const gates=mine.filter(e=>e.kind==="gate").map((e,g)=>{
  assert.equal(e.gate,g);
  assert.equal(e.proof?.state,"clear");
  assert(e.proof?.id);
  return e.tick+1;
 });
 assert.equal(gates.length,fit.gates.length);
 assert.equal(gates.at(-1),finish);
 const split=[start,...[1,2].map(k=>gates.findLast((_,g)=>leg(g,fit.bell)===k)!),finish];
 const splits=split.slice(1).map((t,k)=>t-split[k]);
 for(const e of mine)if(e.kind==="contact")splits[leg(e.gate,fit.bell)-1]+=180;
 assert.equal(splits.reduce((a,b)=>a+b,0),finish-start+penalty);
 return {ticks:finish-start+penalty,clock:finish-start,penalty,splits,gates,finish,misses:mine.filter(e=>e.kind==="miss").length,verified:gates.length};
}
function candidates(fit:Survey,type:string){
 const shop=paddock(fit)[type];
 const after=fit.bell?3:1;
 const variants:Candidate[]=[];
 for(const [mask,row] of shop.rows.entries()){
  const pit=tools[type].flatMap((_,i)=>mask&(1<<i)?[i]:[]);
  let paths:Candidate[]=[{choices:[],pit,est:pit.length*84}];
  for(const [g,gate] of fit.gates.entries()){
   const proofs=(g<after?shop.base:row).table[g];
   paths=paths.flatMap(p=>gate.routes.flatMap((r,i)=>{
    if(proofs[i].state!=="clear"||g===0&&i!==0)return [];
    const factor=g===fit.fork?(i?1:fit.bell?.80:.76):(fit.bell?.705:1)*(g&&i===1?.87:1);
    return [{...p,choices:[...p.choices,i],est:p.est+r.length/factor/8000*60}];
   }));
  }
  variants.push(...paths);
 }
 // Finite search of all legal lines in the initial configuration and the best
 // four estimated routes in each permitted one-/multi-tool service setup.
 // Estimator only ranks candidates; all returned times come from real step().
 return variants.filter(x=>x.pit.length===0).concat(
  [...new Set(variants.filter(x=>x.pit.length).map(x=>x.pit.join(",")))].flatMap(key=>
   variants.filter(x=>x.pit.join(",")===key).sort((a,b)=>a.est-b.est||a.choices.join("").localeCompare(b.choices.join(""))).slice(0,4)),
 );
}
function run(fit:Survey,course:Course,type:string,seed:number,c:Candidate,solo:boolean,record=false,absent=false){
 const config:Config={seed,human:true,pick:type,round:1,grid:0,stagger:true,bell:fit.bell,off:true,items:false};
 const race=new Race(config,fit),r=race.runners[0];
 // Keep every other untouched racer parked before entering the course, using
 // only its existing start gate. No receipt, geometry or rule mutation.
 if(absent){assert(solo&&!record);race.runners.splice(1);race.pitMatch.crews.splice(1)}
 else if(solo)for(const bot of race.runners.slice(1))bot.start=cap+1;
 let doneTools=0;
 const inputs:number[]=[];
 while((solo?!r.finish:!race.done)&&race.tick<cap){
  let k: number=Key.Gas;
  if(!race.tick&&c.pit.length)k|=Key.Box;
  if(r.service){
   // A turntable/swap hold precedes First Bell service. Do not burn a one-shot
   // toggle until the native step can actually consume it.
   k=r.job||r.held>race.tick?0:doneTools<c.pit.length?controls[c.pit[doneTools++]]:Key.Gas|Key.Leave;
  }else if(!r.finish&&r.route===-1&&fit.gates[r.gate].routes.length===2){
   k|=c.choices[r.gate]===1?Key.Wide:Key.Inside;
  }
  if(record)inputs.push(k);
  race.step(k);
  if(record)race.sync();
 }
 if(!r.finish)throw new Refused(JSON.stringify({kind:"tick cap",tick:race.tick,gate:r.gate,tail:race.events.filter(e=>e.i===0).slice(-2).map(e=>[e.kind,e.text])}));
 assert.equal(r.verified,fit.gates.length);
 assert.equal(r.entry,type);
 assert.equal(r.c.def.type,type);
 if(r.penalty)throw new Refused(JSON.stringify({kind:"certified contact",penaltyTicks:r.penalty,events:race.events.filter(e=>e.i===0&&e.kind==="contact").map(e=>({tick:e.tick,gate:e.gate,contact:e.proof?.contact,text:e.text}))}));
 assert.equal(doneTools,c.pit.length);
 assert(race.signals.every(s=>s.by===-1),"no signal orders");
 if(absent)assert.equal(race.runners.length,1);
 else if(solo)assert(race.runners.slice(1).every(p=>p.gate===0&&p.route<0&&p.mm===0&&p.finish===0));
 const pilot=race.events.filter(e=>e.i===0);
 assert.equal(pilot.filter(e=>e.kind==="adjust").length,c.pit.length,"all toggles accepted");
 assert.equal(pilot.filter(e=>e.kind==="inspected").length,c.pit.length,"all toggles inspected");
 const p=profile(race.events,0,fit,r.start,r.finish,r.penalty);
 if(!record)return {p,pilot};
 assert(!solo&&race.done);
 // Stock tape, not a new replay format. Run to full-field done; the actual par
 // is the ghost pilot's own finish marker, not the background field's.
 const tape={format:"row/works-pit-1",config,course:fit.id,inputs,events:race.events,final:race.fingerprint()};
 const again=new Race(tape.config,fit);
 for(const k of tape.inputs){again.step(k);again.sync()}
 assert(again.done);
 assert.deepEqual(again.events,tape.events);
 assert.equal(again.fingerprint(),tape.final);
 return {p,pilot,tape};
}
function search(fit:Survey,course:Course){
 const rows=[];
 for(const type of machines){
  const tp=join(dir,`${course}-${type}.json`),sp=join(dir,`${course}-${type}-search.json`);
  if(existsSync(tp)&&existsSync(sp)){
   const {candidates:replayed,rejected:storedRejects,...row}=JSON.parse(readFileSync(sp,"utf8"));
   assert.equal(row.type,type);assert.equal(row.course,course);
   assert.equal(row.tapeDigest,digest(JSON.parse(readFileSync(tp,"utf8"))));
   rows.push(row);console.error(course,type,"resumed verified checkpoint",replayed.length,"schedules",storedRejects?.length??0,"rejections");continue;
  }
  const cs=candidates(fit,type), rejected:{c:Candidate,reason:string}[]=[];
  assert(cs.length);
  const tries=cs.flatMap(c=>{
   try{return [{c,p:run(fit,course,type,range[0],c,true).p}]}
   catch(error){if(!(error instanceof Refused))throw error;rejected.push({c,reason:error.message});return []}
  });
  assert(tries.length,"no legal candidate "+course+" "+type);
  tries.sort((a,b)=>a.p.ticks-b.p.ticks||a.c.pit.length-b.c.pit.length||a.c.choices.join("").localeCompare(b.c.choices.join("")));
  const winner=tries[0];
  const isolated=run(fit,course,type,range[0],winner.c,true);
  const full=run(fit,course,type,range[0],winner.c,false,true);
  assert.deepEqual(full.p,isolated.p);
  assert.deepEqual(full.pilot,isolated.pilot,"traffic/no-traffic pilot event identity");
  const controls=[7001,7049,7099].map(seed=>{
   const solo=run(fit,course,type,seed,winner.c,true);
   const full=run(fit,course,type,seed,winner.c,false);
   assert.deepEqual(solo.p,full.p);
   assert.deepEqual(solo.pilot,full.pilot);
   assert.deepEqual(solo.p,isolated.p);
   return {seed,pilotTicks:full.p.ticks,pilotEventsDigest:digest(full.pilot)};
  });
  const tape=full.tape!;
  const row={type,course,seed:range[0],tries:cs.length,verifiedSchedules:tries.length,rejectedSchedules:rejected.length,stockTries:tries.filter(t=>!t.c.pit.length).length,stockBestTicks:Math.min(...tries.filter(t=>!t.c.pit.length).map(t=>t.p.ticks)),winner,fullTicks:tape.inputs.length,final:tape.final,tapeDigest:digest(tape),isolatedPilotEventsDigest:digest(isolated.pilot),controls};
  seal(tp,tape);
  seal(sp,{...row,candidates:tries,rejected});
  rows.push(row);console.error(course,type,"complete",winner.p.ticks,"ticks",tries.length,"verified of",cs.length,"candidates");
 }
 return rows;
}
type BotRow=Profile&{seed:number;type:string;i:number;slot:number;pace:"fast"|"steady";course:Course};
function botRuns(fit:Survey,course:Course){
 const rows:BotRow[]=[];
 for(const pace of ["fast","steady"] as const)for(let seed=range[0];seed<range[1];seed++){
  const race=new Race({seed,bell:fit.bell,round:1,human:false,pick:machines[0],stagger:true,off:true,items:false,bots:pace},fit);
  while(!race.done&&race.tick<cap)race.step(0);
  assert(race.done,JSON.stringify({seed,course,pace}));
  assert(race.signals.every(s=>s.by===-1));
  for(const r of race.runners){
   assert.equal(r.verified,fit.gates.length);
   assert.equal(r.c.def.type,r.entry);
   const p=profile(race.events,r.i,fit,r.start,r.finish,r.penalty);
   rows.push({...p,course,seed,type:r.entry,i:r.i,slot:r.slot,pace});
  }
  if((seed+1)%10===0)console.error(course,pace,"sealed through",seed);
 }
 writeFileSync(join(dir,course+"-bots.json"),JSON.stringify(rows)+"\n");
 return rows.length;
}
function verify(fit:Survey,course:Course){
 for(const type of machines){
  const path=join(dir,`${course}-${type}.json`);
  const t=JSON.parse(readFileSync(path,"utf8")) as NonNullable<ReturnType<typeof run>["tape"]>;
  assert.equal(t.format,"row/works-pit-1");
  assert.equal(t.course,fit.id);
  assert.equal(t.config.pick,type);
  assert(t.config.stagger&&t.config.off&&!t.config.items);
  const race=new Race(t.config,fit);
  for(const k of t.inputs){race.step(k);race.sync()}
  assert(race.done);
  assert.deepEqual(race.events,t.events);
  assert.equal(race.fingerprint(),t.final);
  const r=race.runners[0];
  assert.equal(r.verified,fit.gates.length);assert.equal(r.penalty,0);
  const ledger=JSON.parse(readFileSync(join(dir,`${course}-${type}-search.json`),"utf8"));
  const alone=run(fit,course,type,t.config.seed,ledger.winner.c,true,false,true);
  assert.deepEqual(alone.p,profile(t.events,0,fit,r.start,r.finish,0));
  assert.deepEqual(alone.pilot,t.events.filter(e=>e.i===0),"pilot-only event identity with other seats absent");
  const firstAdjust=alone.pilot.find(e=>e.kind==="adjust");
  if(firstAdjust&&fit.bell)assert(firstAdjust.tick>=alone.pilot.find(e=>e.kind==="gate"&&e.gate===2)!.tick+105);
  console.log(JSON.stringify({course,type,ticks:r.finish,tapeDigest:digest(t),final:t.final,alonePilotEventsDigest:digest(alone.pilot),alonePilotTicks:alone.p.ticks}));
 }
}
mkdirSync(dir,{recursive:true});
for(const course of courses){
 const fit=survey(course==="first-bell");
 if(command==="search")writeFileSync(join(dir,course+"-par-table.json"),JSON.stringify(search(fit,course),null,2)+"\n");
 else if(command==="bots")console.log(JSON.stringify({course,rows:botRuns(fit,course)}));
 else if(command==="replay")verify(fit,course);
 else assert.fail("unknown command");
}
