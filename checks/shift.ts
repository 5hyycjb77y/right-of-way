import assert from "node:assert/strict";
import {newMatch,idle,type MatchOptions} from "../spine/match";
import {Button} from "../spine/contract";
import {roster} from "../spine/bots";
import {saveRecord} from "../spine/record";
import {checkpoint,encode,decode,digest} from "../spine/history";

async function switches(){
 const make=()=>roster().map(c=>({...c,human:true}));
 const game=await newMatch(5308,make()),m=game.m;
 const bridge="d10-bridge-leaf",platform="d10-scissor-platform",gate="d10-scissor-gate";
 const use=(elementId:string)=>game.step({[m.crews[0].id]:{...idle,buttons:Button.Use,action:{elementId}}});
 const wait=async (count:number)=>{for(let n=0;n<count;n++)await game.step({[m.crews[0].id]:idle})};
 try{
  game.warmup();
  assert.equal(m.mech.get(bridge)?.value,0);assert.equal(m.mech.get(platform)?.value,0);
  await use(bridge);await wait(97);
  const witness=(match:RegExp)=>JSON.stringify(m.log.filter(e=>e.call&&match.test(e.call.text)).at(-1)?.call)?.slice(0,1050);
  assert.equal(m.mech.get(bridge)?.value,90,"bridge must lift through live referee · "+witness(/Bridge/));
  assert(game.obstaclesFor(m.crews[0]).some(o=>o.id.startsWith(bridge)));
  await use(gate);await wait(30);
  assert.equal(m.mech.get(gate+"-yard")?.value,1);
  await use(platform);await wait(30);
  assert.equal(m.mech.get(platform)?.value,0,"open gate interlock");
  await use(gate);await wait(30);await use(platform);await wait(160);
  assert.equal(m.mech.get(platform)?.value,5200,"scissor lift must reach the landing · "+witness(/Lift/));
  await use(bridge);await wait(100);
  assert.equal(m.mech.get(bridge)?.value,0);
  assert.ok(!game.obstaclesFor(m.crews[0]).some(o=>o.id.startsWith(bridge)));
  assert(m.log.some(e=>e.call?.basis==="certified"&&/Bridge/.test(e.call.text)));
  assert(m.log.some(e=>e.call?.basis==="certified"&&/Lift/.test(e.call.text)));
  const saved=JSON.parse(JSON.stringify(saveRecord(m),encode),decode);
  const replay=await newMatch(saved.seed,make(),undefined,saved.worker,saved.options);
  try{
   for(const frame of saved.inputs)await replay.step(frame,true);
   assert.deepEqual(replay.m.hashes,saved.hashes);assert.deepEqual(checkpoint(replay.m),saved.final);
   assert.equal(digest(replay.m.log),digest(saved.events));
  }finally{replay.close()}
  console.log("Checked bridge up/hold/return, lift interlock and landing, all live switch receipts and replay.",m.tick,"ticks");
 }finally{game.close()}
}
async function liveTag(){
 const make=()=>{
  const base=roster(),pair=[base[0],base[4]];
  pair.forEach((c,i)=>{c.human=true;c.pose={...c.pose,x:i?-13700:-33000,y:-10500,h:i?180:0}});
  return pair;
 };
 const game=await newMatch(5308,make(),undefined,undefined,{mode:"yard-tag"});
 try{
  const [a,b]=game.m.crews;
  await game.step({[a.id]:{...idle,buttons:Button.Laser,aimPitch:Math.atan2(1450-a.def.cab,19500)*180/Math.PI}});
  const accepted=game.m.log.find(e=>e.modeEvent?.kind==="tag");
  assert.equal(accepted?.modeEvent?.basis,"game rule","the sight label must survive scoring");
  assert.equal(game.m.log.find(e=>e.shot?.tagged)?.call?.basis,"game-rule");
  assert.equal(accepted?.ordinal,accepted?.modeEvent?.seq);
  assert.equal(game.m.scores[0],1);
  for(let i=0;i<120;i++)await game.step({[a.id]:idle});
  assert.deepEqual(game.m.modeState.state.seekers,[b.id],"the Surveyor role must switch after two seconds");
  const replay=await newMatch(5308,make(),undefined,game.m.workerResults,game.m.state.options);
  try{
   for(const f of game.m.inputs)await replay.step(f,true);
   assert.deepEqual(checkpoint(replay.m),checkpoint(game.m));
   assert.equal(digest(replay.m.log),digest(game.m.log));
  }finally{replay.close()}
  console.log("Live game-rule sight result, ordinal, classic tag, 120-tick role change and replay verified.");
 }finally{game.close()}
}
async function shifts(){
 await liveTag();
 for(const options of [{mode:"capture-the-beacon"},{mode:"yard-tag"},{mode:"yard-tag",variant:"infection"},{mode:"commissioning"},{mode:"the-pour"},{mode:"certified-time-trial"},
  {map:"works",mode:"capture-the-beacon"},{map:"works",mode:"yard-tag"},{map:"works",mode:"yard-tag",variant:"infection"},
  {map:"works",mode:"the-pour"},{map:"works",mode:"certified-time-trial",trip:1}] as MatchOptions[]){
  const live=await newMatch(5308,undefined,undefined,undefined,options);
  try{
   live.warmup();
   for(let i=0;i<65;i++)await live.step();
   const {m}=live;
   assert.equal(m.modeState.mode,options.mode);
   const saved=JSON.parse(JSON.stringify(saveRecord(m),encode),decode);
   assert.ok(saved.events.every((e:any,i:number)=>e.ordinal>(saved.events[i-1]?.ordinal??0)&&(!e.modeEvent||e.modeEvent.seq===e.ordinal)));
   const r=await newMatch(saved.seed,undefined,undefined,saved.worker,saved.options);
   try{
    for(const f of saved.inputs)await r.step(f,true);
    assert.deepEqual(checkpoint(r.m),saved.final);assert.equal(digest(r.m.log),digest(saved.events));
    console.log(options.map??"crossdock",options.mode,options.variant??"default","initialized, advanced and replayed",m.tick,"ticks ·",saved.events.length,"ordered events");
   }finally{r.close()}
  }finally{live.close()}
 }
}
(process.argv.includes("--modes")?Promise.resolve():switches()).then(shifts).catch(e=>{console.error(e);process.exitCode=1});
