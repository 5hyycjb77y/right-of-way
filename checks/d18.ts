import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { newMatch, idle } from "../spine/match";
import { roster } from "../spine/bots";
import { Button, type CrewState, type Input } from "../spine/contract";
import type { WorksYard } from "../works-yard";
import { boxPart, snapshot } from "../works/mech/toys/parts";
import { asWorksMatch } from "../works-patches/yard-delivery";
import { CARGO, D18_DIMENSIONS, D18_ID, HEAD, SIZE_BASIS, transferBoxes } from "../works-patches/d18";

type Game=Awaited<ReturnType<typeof newMatch>>;
type D18Game=Game&{yard:WorksYard};

const park=(crews:readonly CrewState[])=>crews.forEach((c,i)=>{
  c.human=true;
  c.pose={x:50000+i*15000,y:80000,z:0,h:0,level:"works-yard"};
  c.zones=["works-yard"];
});
const starts=(m:{log:readonly {call?:{text:string;detail?:unknown}}[]},needle:string)=>
  m.log.filter(e=>e.call?.text.includes(needle));

async function make(){
  const game=await newMatch(5308,roster(),undefined,undefined,{map:"works"});
  if(!game.yard||!("transfer" in game.yard))throw Error("Works host did not install D18");
  park(game.m.crews);
  return game as D18Game;
}
async function timed(game:D18Game,input:Record<string,Input>={}):Promise<number>{
  const start=performance.now();await game.step(input);return performance.now()-start;
}
async function request(game:D18Game,crew:CrewState){
  const start=await timed(game,{[crew.id]:{...idle,buttons:Button.Use,action:{elementId:D18_ID}}});
  const release=await timed(game,{[crew.id]:idle});
  return [start,release];
}
async function transferToTruck(game:D18Game){
  const crew=game.m.crews[0]!,times=await request(game,crew);
  assert.equal(game.yard.transfer.state().stage,"lift");
  const lock=game.yard.transfer.requestTrain("shuttle");
  assert.deepEqual(lock,{accepted:false,reason:"transfer-owns-rail"});
  for(let i=0;i<30&&game.yard.transfer.state().stage!=="delivered";i++)times.push(await timed(game));
  assert.equal(game.yard.transfer.state().stage,"delivered",JSON.stringify(starts(game.m,"D18")));
  assert.equal(starts(game.m,"D18 transfer begin").length,1);
  assert.equal(starts(game.m,"D18 transfer delivered").length,1);
  assert.equal(game.m.crews.length,8);
  assert.equal(game.m.model.elements[CARGO]?.kind,"part");
  assert.equal(game.m.model.elements[HEAD]?.kind,"part");
  assert(!game.m.log.some(entry=>entry.modeEvent?.kind==="pour"),"D18 must not emit a fictitious D11 pour");
  return times;
}

async function main(){
  const fixture=await make();
  try{
    const boxes=transferBoxes(fixture.m.model),head=boxes.raised.find(b=>b.id===HEAD)!;
    const reach=boxes.reach.find(b=>b.id==="d18-rig-undercarriage")!,truck=boxes.truck.find(b=>b.id==="d18-truck-undercarriage")!;
    assert.equal(reach.size[0],D18_DIMENSIONS.reach.widthMm);
    assert.equal(reach.size[1],D18_DIMENSIONS.reach.lengthMm);
    assert.equal(truck.size[0],D18_DIMENSIONS.flatbed.lengthMm);
    assert.equal(truck.size[1],D18_DIMENSIONS.flatbed.widthMm);
    assert.equal(head.size[0],D18_DIMENSIONS.reach.spreader20FtMm);
    assert.match(SIZE_BASIS,/game-rule container/);
  }finally{fixture.close();}

  // No D18 action: the source consist must still complete its scheduled
  // shuttle with the synthetic load parked on the flatcar.
  const stock=process.argv.includes("--skip-stock")?undefined:await make();
  let stockTicks=0;
  try{if(stock){
    while(stockTicks<5000&&!(stock.yard.state.recentEvents.some(e=>e.type==="train.clear")&&
      stock.yard.state.recentEvents.some(e=>e.type==="crossing.up")&&stock.yard.crossing.state().phase==="idle")){
      await timed(stock);stockTicks++;
    }
    assert.equal(stock.yard.transfer.state().stage,"parked");
    assert(stock.yard.state.recentEvents.some(e=>e.type==="train.depart"),"automatic D13 departure missing: "+JSON.stringify({tick:stock.m.tick,rail:stock.yard.crossing.state(),events:stock.yard.state.recentEvents.slice(-12),logs:starts(stock.m,"D13").slice(-10)}));
    assert(stock.yard.state.recentEvents.some(e=>e.type==="train.clear"),"automatic D13 arrival missing: "+JSON.stringify({tick:stock.m.tick,rail:stock.yard.crossing.state(),events:stock.yard.state.recentEvents.slice(-12),logs:starts(stock.m,"D13").slice(-10)}));
    assert.equal(stock.yard.crossing.state().phase,"idle");
  }}finally{stock?.close();}

  const active=await make();
  let transferTimes:number[]=[];
  try{
    transferTimes=await transferToTruck(active);
    // Simulate a committed, disjoint D17 map addition. D18 must revalidate the
    // released terminal solids against this new snapshot before D13 departs.
    active.m.model=snapshot(active.m.model,[boxPart("d17-d18-rebase-control",[300000,300000,1000],[500,500,500],0,"works-yard")]);
    active.yard.bank.onModelChange(asWorksMatch(active.m));
    const accepted=active.yard.transfer.requestTrain("shuttle");
    assert.equal(accepted.accepted,true,JSON.stringify(starts(active.m,"D18 release")));
    assert(active.m.log.some(e=>e.call?.text.includes("sourced blue-flag lockout")&&e.call.detail),
      "the active-transfer departure refusal must carry its sourced blue-flag tag");
    const ordinals=active.m.log.map(e=>e.ordinal).filter((n):n is number=>Number.isSafeInteger(n));
    assert(ordinals.every((n,i)=>i===0||n>ordinals[i-1]!),"visible ordered log must be strictly increasing");
    for(const entry of active.m.log.filter(e=>e.call?.text.startsWith("D18 "))){
      const detail=entry.call?.detail as {ordinal?:number}|undefined;
      if(detail?.ordinal!==undefined)assert.equal(entry.ordinal,detail.ordinal,"D18 receipt ordinal must match the ordered log");
    }
  }finally{active.close();}

  // A changed terminal solid is never carried forward onto a new map.
  const blocked=await make();
  try{
    await transferToTruck(blocked);
    const cargo=blocked.yard.transfer.boxes().find(b=>b.id===CARGO)!;
    blocked.m.model=snapshot(blocked.m.model,[boxPart("d17-blocked-terminal",cargo.centre,cargo.size,0,"works-yard")]);
    blocked.yard.bank.onModelChange(asWorksMatch(blocked.m));
    const refused=blocked.yard.transfer.requestTrain("shuttle");
    assert.deepEqual(refused,{accepted:false,reason:"transfer-scene-unresolved"});
    const refusal=starts(blocked.m,"sourced blue-flag lockout").at(-1);
    assert(refusal,"D18 sourced lockout call missing");
    assert(JSON.stringify(refusal.call?.detail).includes("sourced"));
  }finally{blocked.close();}

  const sorted=[...transferTimes].sort((a,b)=>a-b);
  console.log(JSON.stringify({status:"passed",stockTrain:stock?{untouchedTransfer:"parked",completionTicks:stockTicks}:{skipped:true},
    dimensions:D18_DIMENSIONS,sizeBasis:SIZE_BASIS,transferTicks:{n:sorted.length,maxMs:sorted.at(-1),over4:sorted.filter(x=>x>4).length},
    dynamicMap:{disjointEdit:"departure accepted after D18 terminal revalidation",overlap:"held"},
    blueFlag:{basis:"sourced",rules:D18_DIMENSIONS.blueFlag.rules}},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
