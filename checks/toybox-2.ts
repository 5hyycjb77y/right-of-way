// zsh heavy.sh zsh checks/run.sh toybox-2
import assert from "node:assert/strict";
import {Match} from "../royale/match";
import {Driven,Input} from "../royale/driven";
import {R} from "../royale/rules";
import {nodes} from "../royale/roads";
import {encode,decode,checkpoint} from "../spine/history";
import {newMatch} from "../spine/match";
import {Button} from "../spine/contract";
import {rollingAction,rollingKeys,yardAction} from "../web/actions";
import {ROLLING_TOY_NODES,ROLLING_TOY_SPECS} from "../toybox/rolling";
import {CROSSDOCK_TOY_SPECS,crossdockToyTargets,type CrossdockToyboxState} from "../toybox/crossdock";
import {toyboxRollingPlan,validateToyboxRollingPlan,type ToyboxRollingPlan,type ToyboxRule} from "../toybox/rules";

const wire=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const validRollingKey=(k:number)=>Number.isInteger(k)&&k>=0&&k<=63;

async function main(){
 // 1. Omitted toys field is strictly today's game; invalid rule throws.
 {
  const a=new Match(11200,[],true,false,"fast");
  const b=new Match(11200,[],true,false,"fast",undefined);
  assert.equal(a.toybox,undefined);
  assert.equal(b.toybox,undefined);
  assert.throws(()=>new Match(11200,[],true,false,"fast","bad-pack" as ToyboxRule),/Incompatible/);
  while(!a.finished){a.step();b.step()}
  assert.equal(a.hash(),b.hash());

  const d1=new Driven(11200,[0],true,"fast");
  const d2=new Driven(11200,[0],true,"fast",undefined);
  assert.equal(d1.toybox,undefined);
  for(let f=0;f<600&&!d1.finished;f++){d1.tick([Input.Gas]);d2.tick([Input.Gas])}
  assert.equal(d1.hash(),d2.hash());
 }

 // 2. One A button contract for all 4 Rolling toys.
 {
  const m=new Driven(11201,[0],true,"fast","toybox-2");
  const c=m.crews[0];
  assert.equal(ROLLING_TOY_SPECS.length,4);
  const cases:[string,string,number,()=>void][]=[
   ["toy-road-train","FLAG",ROLLING_TOY_NODES.trainA,()=>{m.toybox!.trainWarn=true;m.toybox!.trainReady=0;m.t=40}],
   ["toy-floodgate","OPEN",ROLLING_TOY_NODES.floodA,()=>{m.toybox!.floodOpen=false;m.t=40}],
   ["toy-turntable","SPIN",ROLLING_TOY_NODES.turnNode,()=>{m.toybox!.turnReady=0;m.t=40}],
   ["toy-refuge-pad","ANCHOR",ROLLING_TOY_NODES.refugeNode,()=>{m.wave=2;m.toybox!.refugeUsed[0]=false;m.t=100}],
  ];
  for(const [actionId,label,nodeId,prep] of cases){
   const spec=ROLLING_TOY_SPECS.find(s=>s.actionId===actionId)!;
   assert(/^[A-Z]+$/.test(spec.label));
   assert(spec.decisionSec<=2.0);
   c.at=nodeId;c.trip=null;c.job=null;c.ko="";
   m.toybox!.anchorUntil[0]=-1;
   prep();
   const act=rollingAction(m,0,R.driven.stockWindow);
   assert.equal(act.actionId,actionId);
   assert.equal(act.label,label);
   const bit=rollingKeys[act.code];
   assert.equal(bit,Input.Cab);
   assert(validRollingKey(Input.Gas|bit));
   m.order(0,bit);
  }
  assert.equal(m.toybox!.uses["road-train"],1);
  assert.equal(m.toybox!.uses["floodgate"],1);
  assert.equal(m.toybox!.uses["turntable-junction"],1);
  assert.equal(m.toybox!.uses["refuge-pad"],1);
  assert.equal(m.toybox!.anchorUntil[0],105,"Refuge Pad must lock crew for 5 s");
  assert(c.extra>=6,"Refuge Pad must grant +6 s close shelter");
 }

 // 3. Room agreement for row-rolling/3 (2 peers + mid-match snapshot/restore).
 {
  const plan=wire(toyboxRollingPlan({seed:11202,seats:[0,1],limit:R.end*R.driven.hz},"toybox-2","fast"));
  validateToyboxRollingPlan(plan);
  assert.equal(plan.version,"row-rolling/3");
  assert.equal(plan.rules.toys,"toybox-2");
  for(const bad of [
   {...plan,rules:{toys:"wrong"}},
   {...plan,rules:{}},
   {...plan,rules:{toys:"toybox-2",extra:1}},
   {...plan,version:"row-rolling/2"},
  ]){
   assert.throws(()=>validateToyboxRollingPlan(bad),/Incompatible/);
  }

  class RollingToyPeer{
   readonly match:Driven;
   constructor(readonly p:ToyboxRollingPlan){
    validateToyboxRollingPlan(p);
    this.match=new Driven(p.seed,p.seats.slice(),true,p.rules.bots,p.rules.toys);
   }
   play(frame:{seq:number;keys:[number,number,number][]}){
    const hashes:string[]=[];
    for(let k=0;k<3;k++){
     for(let j=0;j<this.p.seats.length;j++){
      const key=frame.keys[j][k];
      assert(validRollingKey(key));
      for(const bit of [Input.Left,Input.Right,Input.Cab,Input.Safe]){
       if(key&bit)this.match.order(this.p.seats[j],bit);
      }
     }
     this.match.tick(frame.keys.map(row=>row[k]&(Input.Gas|Input.Brake)));
     hashes.push(this.match.hash());
    }
    return hashes;
   }
   snapshot(){
    return {tick:this.match.frame,body:JSON.stringify(this.match,encode),lanes:this.match.laneOrder()};
   }
   restore(s:{tick:number;body:string;lanes:ReturnType<Driven["laneOrder"]>}){
    const state:Driven=JSON.parse(s.body,decode);
    Object.assign(this.match,state);
    this.match.restoreLanes(s.lanes);
   }
  }

  const peerA=new RollingToyPeer(wire(plan));
  const peerB=new RollingToyPeer(wire(plan));
  let restored:RollingToyPeer|undefined;
  let seq=0;
  while(!peerA.match.finished&&seq<7000){
   const keys:[number,number,number][]=[0,1].map(j=>{
    const s=plan.seats[j];
    const act=rollingAction(peerA.match,s,R.driven.stockWindow);
    const k0=Input.Gas|(act.actionId?Input.Cab:0);
    return [k0,Input.Gas,Input.Gas] as [number,number,number];
   });
   const frame=wire({seq:seq++,keys});
   const hA=peerA.play(frame);
   const hB=peerB.play(frame);
   assert.deepEqual(hA,hB,"Rolling toy peers diverged at frame "+frame.seq);
   if(restored){
    const hR=restored.play(frame);
    assert.deepEqual(hR,hA,"Restored Rolling toy peer diverged at frame "+frame.seq);
   }
   if(seq===600){
    restored=new RollingToyPeer(wire(plan));
    restored.restore(wire(peerA.snapshot()));
    assert.equal(restored.match.hash(),peerA.match.hash());
   }
  }
  assert(peerA.match.finished&&peerB.match.finished&&restored?.match.finished);
  assert.equal(peerA.match.hash(),peerB.match.hash());
  assert.equal(peerA.match.hash(),restored!.match.hash());
 }

 // 4. Crossdock 8 toys (Toy 5 Dock Leveller DROP + Toy 6 Container Stack Shuffle SHIFT).
 let crossdockUses={leveller:0,shuffle:0};
 let crossdockCaught={leveller:0,shuffle:0};
 {
  assert.equal(CROSSDOCK_TOY_SPECS.length,2);
  const gA=await newMatch(11200,undefined,undefined,undefined,{map:"crossdock",mode:"capture-the-beacon",toys:"toybox-2"});
  const gB=await newMatch(11200,undefined,undefined,undefined,{map:"crossdock",mode:"capture-the-beacon",toys:"toybox-2"});
  const gCtrl=await newMatch(11200,undefined,undefined,undefined,{map:"crossdock",mode:"capture-the-beacon"});
  try{
   assert.equal(gCtrl.m.state.crossdockToybox,undefined);
   const tbA=gA.m.state.crossdockToybox as CrossdockToyboxState;
   assert(tbA&&tbA.version==="toybox-2");

   // Verify A-button prompts via yardAction() for both Crossdock 8 toys.
   const targets=crossdockToyTargets(gA.m);
   assert.equal(targets.length,2);
   const aLev=yardAction({x:0,y:1.5,boarding:false,canBoard:false,canExit:false,pouring:false,nearby:targets});
   assert.equal(aLev.actionId,"toy-dock-leveller");
   assert.equal(aLev.label,"DROP");
   const aShuf=yardAction({x:tbA.shuffleX/1000,y:-25.5,boarding:false,canBoard:false,canExit:false,pouring:false,nearby:targets});
   assert.equal(aShuf.actionId,"toy-stack-shuffle");
   assert.equal(aShuf.label,"SHIFT");

   // Trigger both manually via crew 0 action + step 480 ticks on both gA and gB to prove determinism.
   const c0A=gA.m.crews[0],c0B=gB.m.crews[0];
   c0A.pose={...c0A.pose,x:0,y:0};c0B.pose={...c0B.pose,x:0,y:0};
   const levInput={[c0A.id]:{throttle:0,steer:0,buttons:Button.Use,action:{elementId:"toy-dock-leveller"}}};
   await gA.step(levInput);await gB.step(levInput);
   assert(tbA.uses["dock-leveller"]>=1,"Manual dock leveller DROP failed");
   assert(tbA.levellerOpenUntil>0);

   const c1A=gA.m.crews[1],c1B=gB.m.crews[1];
   c1A.pose={...c1A.pose,x:tbA.shuffleX,y:-24000};c1B.pose={...c1B.pose,x:tbA.shuffleX,y:-24000};
   const slotBefore=tbA.shuffleSlot;
   const shufInput={[c1A.id]:{throttle:0,steer:0,buttons:Button.Use,action:{elementId:"toy-stack-shuffle"}}};
   await gA.step(shufInput);await gB.step(shufInput);
   assert.notEqual(tbA.shuffleSlot,slotBefore,"Manual container SHIFT did not toggle slot");

   for(let t=0;t<450;t++){await gA.step();await gB.step()}
   assert.deepEqual(checkpoint(gA.m),checkpoint(gB.m),"Crossdock toybox-2 diverged");
   crossdockUses.leveller+=tbA.uses["dock-leveller"];
   crossdockUses.shuffle+=tbA.uses["stack-shuffle"];
   crossdockCaught.leveller+=tbA.caught["dock-leveller"];
   crossdockCaught.shuffle+=tbA.caught["stack-shuffle"];
  }finally{
   gA.close();gB.close();gCtrl.close();
  }

  // Run 4 additional pure-bot Crossdock 8 seeds (11201-11204) for 600 ticks each to confirm bots cope cleanly.
  for(let seed=11201;seed<=11204;seed++){
   const g=await newMatch(seed,undefined,undefined,undefined,{map:"crossdock",mode:"capture-the-beacon",toys:"toybox-2"});
   try{
    for(let t=0;t<600;t++)await g.step();
    const tb=g.m.state.crossdockToybox as CrossdockToyboxState;
    assert(Number.isFinite(tb.shuffleX)&&Number.isFinite(tb.levellerAngle));
    crossdockUses.leveller+=tb.uses["dock-leveller"];
    crossdockUses.shuffle+=tb.uses["stack-shuffle"];
    crossdockCaught.leveller+=tb.caught["dock-leveller"];
    crossdockCaught.shuffle+=tb.caught["stack-shuffle"];
   }finally{
    g.close();
   }
  }
 }

 // 5. 200-seed Rolling sweep (11200-11399): control vs toybox-2, survival & wins by seat.
 const ctrlSurv=Array<number>(8).fill(0),toySurv=Array<number>(8).fill(0);
 const ctrlWins=Array<number>(8).fill(0),toyWins=Array<number>(8).fill(0);
 const uses:Record<string,number>={"road-train":0,"floodgate":0,"turntable-junction":0,"refuge-pad":0};
 const caught:Record<string,number>={"road-train":0,"floodgate":0,"turntable-junction":0,"refuge-pad":0};
 let drivenFinished=0;

 for(let seed=11200;seed<=11399;seed++){
  const ctrl=new Match(seed,[],true,false,"fast");
  while(!ctrl.finished)ctrl.step();
  assert(ctrl.finished,"control Rolling did not finish "+seed);
  for(let i=0;i<8;i++)if(!ctrl.crews[i].ko)ctrlSurv[i]++;
  if(ctrl.winner>=0)ctrlWins[ctrl.winner]++;

  const toy=new Match(seed,[],true,false,"fast","toybox-2");
  while(!toy.finished)toy.step();
  assert(toy.finished,"toybox-2 Rolling did not finish "+seed);
  for(let i=0;i<8;i++)if(!toy.crews[i].ko)toySurv[i]++;
  if(toy.winner>=0)toyWins[toy.winner]++;
  for(const k of Object.keys(uses)){
   uses[k]+=toy.toybox!.uses[k]??0;
   caught[k]+=toy.toybox!.caught[k]??0;
  }

  // Also run Driven (60 Hz human seat 0) on 25 seeds (11200-11224).
  if(seed<11225){
   const drv=new Driven(seed,[0],true,"fast","toybox-2");
   while(!drv.finished&&drv.frame<=R.end*R.driven.hz){
    const act=rollingAction(drv,0,R.driven.stockWindow);
    if(act.actionId&&drv.frame%60===0)drv.order(0,Input.Cab);
    drv.tick([Input.Gas]);
   }
   assert(drv.finished,"toybox-2 Driven did not finish "+seed);
   drivenFinished++;
  }
 }

 for(const k of Object.keys(uses)){
  assert(uses[k]>0,"Rolling toy never used across 200 seeds: "+k);
  assert(caught[k]>0,"Rolling toy never encountered/caught across 200 seeds: "+k);
 }

 const pct=(n:number)=>Number((n/2).toFixed(1));
 console.log(JSON.stringify({
  check:"toybox-2",
  seeds:"11200-11399",
  rollingFinished:200,
  drivenFinished,
  crossdockSeedsTested:5,
  rollingUses:uses,
  rollingCaught:caught,
  crossdockUses,
  crossdockCaught,
  survivalPctBySeat:{
   control:ctrlSurv.map(pct),
   toybox2:toySurv.map(pct),
   delta:toySurv.map((v,i)=>Number(((v-ctrlSurv[i])/2).toFixed(1))),
  },
  winsBySeat:{control:ctrlWins,toybox2:toyWins},
  roomAgreement:"row-rolling/3 verified (2 peers + mid-match snapshot restore) + Crossdock checkpoint parity",
 }));
}

main().catch(e=>{console.error(e);process.exitCode=1});
