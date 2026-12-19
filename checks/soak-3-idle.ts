/** SOAK-3: zero driver input is not a disconnected seat. Test the live
 * constructors and exact ticks; no browser, actual network, or timer changes. */
import assert from "node:assert/strict";
import {startingGrid} from "../seats";
import {chair} from "../chair";
import {walker} from "../garage";
import {idle,newMatch,type MatchOptions} from "../spine/match";
import {modeResult,MODE_OPTIONS} from "../mode-host";
import {Race,soloEnd} from "../prix/race";
import {survey} from "../prix/course";
import {Match} from "../royale/match";
import {Driven} from "../royale/driven";
import {R} from "../royale/rules";
import {Heat,HEAT_IDLE_TICKS,data} from "../works-xl/track";
import {Contraction} from "../works-xl/contraction";
import {DemoGame,planFor} from "../modes/demo-day/game";
import {rivalPlan,verdict} from "../modes/demo-day/rivals";
import {Lockstep} from "../server/lockstep";
import {Grid} from "../net/race";
import {Rolling,rollingLimit} from "../net/rolling";
import {reportTicks,roomPlan,type Member,type Plan} from "../net/protocol";
import {signature} from "../net/signature";
import {digest} from "../spine/history";

let failures=0,ticks=0,cases=0;
const baseSeed=5308;
const raceCap=36000;
const block=process.argv[2]??"all";
const at=(name:string)=>block==="all"||block===name;
const surface=(match:MatchOptions)=>match.map==="works"?"Works":"Crossdock";
const result=(scope:string,mode:string,seed:number,kind:string,tick:number,fields:Record<string,unknown>={})=>{
 cases++;ticks+=tick;if(kind==="failure")failures++;
 console.log(JSON.stringify({scope,mode,seed,kind,tick,...fields}));
};

async function yard(){
 const windows:Record<string,number>={"capture-the-beacon":18000,"yard-tag/classic":16200,"yard-tag/infection":14400,"the-pour":25200,"commissioning":18000,"certified-time-trial":10800};
 const entries=[
  ...(["works","crossdock"] as const).flatMap(map=>MODE_OPTIONS.filter(o=>map==="works"?o.id!=="commissioning":!["the-pour","certified-time-trial"].includes(o.id)).map(o=>{
   const name=o.id+(o.variant?"/"+o.variant:"");
   return {options:{map,mode:o.id,variant:o.variant,boarding:true} as MatchOptions,name,expected:windows[name],watch:false};
  })),
  {options:{map:"works",mode:"capture-the-beacon",scriptId:"lift-run",boarding:true} as MatchOptions,name:"cab-relay",expected:18000,watch:true},
 ];
 for(const {options,name,expected,watch} of entries){
  if(process.argv[3]&&process.argv[3]!==surface(options).toLowerCase())continue;
  const selected=process.argv[4];
  if(selected&&selected!=="all"&&selected!==name)continue;
  const allIdle=process.argv[5]==="all-seats";
  // Split launch: both human controls explicitly idle; other slots preserve normal AI.
  // Cab relay is watch-only and therefore has no human seats to send keys.
  const {crews,ids}=startingGrid(watch?[]:["flatbed","tender"],options.map);
  if(watch){crews[0].def=walker;crews[1].def=chair;crews[2].def=walker}
  if(name==="certified-time-trial")options.trip=1; // stock 376 m menu selection
  if(allIdle&&!watch)for(const c of crews)c.human=true;
  const game=await newMatch(baseSeed,crews,undefined,undefined,options), frame=Object.fromEntries((allIdle&&!watch?crews.map(c=>c.id):ids).map(id=>[id,idle]));
  try{
   game.warmup();
   const screenCap=options.mode==="the-pour"?25200:18000;
   while(!modeResult(game.m).over&&game.m.tick<screenCap)await game.step(frame);
   const now=modeResult(game.m);
   assert(game.m.scores.every(Number.isFinite));
   assert.equal(game.m.tick,game.m.inputs.length);
   const ok=now.over&&game.m.tick<=expected;
   result(surface(options),name,baseSeed,ok?"native end":"failure",game.m.tick,{screenCap,expectedMaximum:expected,allIdle:allIdle&&!watch,result:now,scores:game.m.scores,receipt:digest(game.m.hashes.at(-1))});
  }finally{game.close()}
 }
}
function prix(){
 for(const [name,bell,cup,chief] of [["Main Event",false,false,false],["First Bell",true,false,false],["Yard Cup race 1",false,true,false],["Yard Cup race 2",true,true,false],["Yard Cup race 3",false,true,false],["Driver + chief",false,false,true],["Watch bots",false,false,false]] as const){
  const human=name!=="Watch bots";
  const round=name.startsWith("Yard Cup")?Number(name.at(-1)):1;
  const seed=human?5307+round:5323;
  const game=new Race({seed,round,pick:"flatbed",human,grid:0,bell,chief,items:!cup,cup,bots:"fast",...(human?{soloEnd}:{})},survey(bell));
  for(let i=0;!game.done&&i<raceCap;i++)game.step(0);
  const drivers=game.runners.map(r=>({seat:r.i,finish:r.finish,gate:r.gate}));
  assert(game.done,"Solo race reached the guard without a result");
  if(human)assert.equal(game.runners[0].finish,0,"A parked driver cannot finish");
  result("Works",name,seed,game.done?"native end":"failure",game.tick,{human,guard:raceCap,firstMissedGuard:game.done?null:raceCap,
   reason:!game.done?"No terminal state before soak guard":human?"Parked driver DNF":undefined,drivers});
 }
}
function rolling(){
 for(const n of [1,2,3,4]){
  const game=new Match(baseSeed,Array.from({length:n},(_,i)=>i),true,false,"fast");
  let pausedAt:number|undefined;
  let nextOrderAt:number|undefined;
  // The Dispatch UI explicitly stops for orders when pending becomes true.
  // Capture that boundary, then continue the rules with neutral orders as a separate clock observation.
  while(!game.finished&&game.t<R.end){
   if(game.pending){pausedAt??=game.t;if(game.t>0)nextOrderAt??=game.t;}
   game.step();
  }
  assert(game.finished);result("Works","Rolling Dispatch "+n,baseSeed,"intentional order pause; native clock finite once resumed",game.t*60,{pausedAtTick:pausedAt===undefined?null:pausedAt*60,nextOrderAtTick:nextOrderAt===undefined?null:nextOrderAt*60,winner:game.winner});
 }
 for(const n of [1,2]){
  const game=new Driven(baseSeed,Array.from({length:n},(_,i)=>i),true,"fast");
  while(!game.finished&&game.frame<rollingLimit)game.tick(Array(n).fill(0));
  assert(game.finished);result("Works","Rolling Driven "+n,baseSeed,"native end",game.frame,{winner:game.winner});
 }
}
function xl(){
 const safe={d17Trench:"off"};
 for(const [courseIndex,course] of data.courses.entries())for(let mask=0;mask<8;mask++){
  const game=new Heat(courseIndex,mask,safe);
  for(let i=1;i<HEAT_IDLE_TICKS;i++)game.step(0);
  assert.equal(game.done,false,"early XL finish on "+course.name+"/"+mask);
  game.step(0);assert(game.done&&game.dnf);assert.equal(game.drivers[0]?.finish,0);
  assert.deepEqual(game.events.at(-1),[HEAT_IDLE_TICKS,0,"dnf"]);
  game.step(0);assert.equal(game.tick,HEAT_IDLE_TICKS);
  assert.equal(game.events.filter(e=>e[2]==="dnf").length,1);
  result("Works XL",course.name+" mask="+mask,baseSeed,"idle DNF",game.tick);
 }
 for(const [role,pilot] of [
  ["walker",undefined],["chair",undefined],["driver",undefined],
  ["walker",{seed:baseSeed,near:true,kiosk:true}],["chair",{seed:baseSeed,near:true,kiosk:true,chairOnly:true}],
 ] as const){
  const game=new Contraction(safe,false,role,pilot);
  const end=data.royale.matchEndS*60;
  while(!game.done&&game.tick<end)game.step(0);
  assert(game.done);assert.equal(game.tick,end);
  game.step(0);assert.equal(game.tick,end);
  result("Works XL","Royale "+role+(pilot?" pilot":""),baseSeed,"native end",game.tick,{winner:game.winner});
 }
}
function demo(){
 for(const game of [new DemoGame(planFor(baseSeed)),new DemoGame(rivalPlan(baseSeed)),new DemoGame(rivalPlan(baseSeed,[0,1,2,3,4,5,6,7]))]){
  // Solo missing slots use native AI; a full rival grid has explicit zero in all eight seats.
  while(!game.done&&game.tick<game.plan.limit)game.play({seq:game.tick/3,keys:game.plan.seats.map(()=>[0,0,0]),idle:0});
  assert(game.done);assert(game.tick<=game.plan.limit);
  result("Quay 04","Demo "+(game.pair?"rivals":"single")+" "+game.plan.seats.length,baseSeed,"native end",game.tick,{declaredLimit:game.plan.limit,verifiedWinner:game.pair?verdict(game.pair).winner:undefined,
   quayFinished:game.pair?.map(q=>q.finished)??[game.state.finished]});
 }
}
function rooms(){
 const sig=signature();
 const roster=Array.from({length:8},(_,seat):Member=>({seat,id:seat+1,engine:"V8",signature:sig}));
 const seats=roster.map(m=>m.seat);
 const plans:[string,Plan][]=[
  ...([["Dash",720],["Sprint",1800],["Grand Prix",36000]] as const).map(([name,limit]):[string,Plan]=>[name,roomPlan(false,{seed:baseSeed,seats,limit},"steady")]),
  ["Last Crew Rolling",roomPlan(true,{seed:baseSeed,seats,limit:rollingLimit},"steady")],
  ["Demo Day Rival Quays",rivalPlan(baseSeed,seats)],
 ];
 for(const [name,plan] of plans){
  const room=new Lockstep(plan,roster,roster);
  while(!room.ended&&room.seq*3<plan.limit){
   for(const m of roster)assert(room.input(m,room.seq,[0,0,0]));
   assert(room.advance());const end=room.seq*3;
   if(end%reportTicks===0)for(const m of roster)assert(room.report(m,end,room.tape.hashes.slice(-reportTicks)));
  }
  assert.equal(room.tape.reason,"finish");assert.equal(room.tape.transfers.length,0);
  assert.equal(room.tape.resyncs.length,0);assert.equal(room.tape.split,undefined);
  assert(room.tape.frames.every(f=>f.idle===0&&f.keys.every(k=>k.every(v=>v===0))));
  assert(room.race.done||room.seq*3===plan.limit);
  result("local room referee",name,baseSeed,room.race.done?"native end":"room plan cap",room.seq*3,{gameTick:room.race.tick,planLimit:plan.limit,seats:seats.length,
   finishers:room.race instanceof Grid?room.race.runners.filter(r=>r.finish).length:undefined,
   winner:room.race instanceof Rolling?room.race.match.winner:undefined,receipt:room.tape.hashes.at(-1)});
 }
}
async function main(){
 assert(["all","yard","prix","rolling","xl","demo","rooms"].includes(block));
 if(at("prix"))prix();
 if(at("rolling"))rolling();
 if(at("xl"))xl();
 if(at("demo"))demo();
 if(at("rooms"))rooms();
 if(at("yard"))await yard();
 console.log(JSON.stringify({summary:block,cases,totalTicks:ticks,findings:failures,expectation:"findings are printed and do not conceal the completed cases"}));
}
main().catch(e=>{console.error(e);process.exitCode=1});
