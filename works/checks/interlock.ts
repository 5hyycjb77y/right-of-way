import assert from "node:assert/strict";
import {buildWorks,availableLanes} from "../world";
import {LiftBridge,seedBridge} from "../mech/toys/bridge";
import {ToyBank} from "../mech/toys/rig";
import {MACHINE_SPECS} from "../machines/r2-spec";
import {r2Vehicle,checkBotTick,obstaclesFromModel} from "../drive";
import {StrokeIndex,travelDecision} from "../spatial";
import {dockCrossing} from "../routes";
import type {CrewState,Match} from "../spine/contract";

const {model,map}=buildWorks();
const moving=new LiftBridge(),bank=new ToyBank([moving.rig]);
const solids=obstaclesFromModel(model), index=new StrokeIndex(solids);
const flat=r2Vehicle("flatbed"), spec=MACHINE_SPECS.flatbed;
const held:CrewState={id:"deck-flatbed",team:0,def:{...spec,...flat},pose:{x:-11000,y:10000,h:0},
  v:0,steer:0,mast:0,human:false,carrying:false,pinnedSince:null,holdUntil:0};
const m:Match={seed:0,tick:0,model:seedBridge(model),crews:[held],mech:new Map(),log:[],hashes:[]};
bank.onModelChange(m);
function crossing(phase:string,expectedOpen:boolean){
  const live=moving.obstacles(m);
  const open=moving.crossingOpen(m).open;
  const lanes=availableLanes(map,open).map(l=>l.id);
  assert.equal(open,expectedOpen,phase);
  assert.equal(Boolean(dockCrossing(true,open)),open);
  assert.ok(lanes.includes("lane-south-culvert"));
  assert.ok(map.slots.bridge.downOnly.every(id=>lanes.includes(id)===open));
  const step=(y:number)=>{
    const full=checkBotTick(flat,-26000,y,0,40000,[...solids,...live]);
    const fast=index.check(flat,-26000,y,0,40000,live);
    assert.deepEqual(travelDecision(fast.answer),travelDecision(full));
    return {state:full.state,witness:full.firstContact?.obstacle??full.touchPossible[0]?.obstacle};
  };
  const deck=step(10000),causeway=step(-68000);
  assert.equal(deck.state==="clear",open,phase+" deck "+JSON.stringify(deck));
  assert.equal(causeway.state,"clear");
  return {phase,open,angle:moving.angle(),deck,causeway};
}
const phases=[crossing("down",true)];
moving.request(m,true);
const call=bank.preStep(m)[0]?.call;
assert.equal(moving.angle(),0);
assert.equal(call?.basis,"certified",JSON.stringify(call));
assert.ok(call.text.includes("held/deck-flatbed/"),call.text);
phases.push(crossing("held by flatbed",false));
// Separate unoccupied fixture after a cancelled request and removal of the test rig.
moving.request(m,false);
assert.equal(moving.crossingOpen(m).open,true);
m.crews.splice(0);
moving.request(m,true);
const steps:number[]=[];
const advance=(target:number)=>{
  const before=moving.angle();
  for(let i=0;i<200&&moving.angle()!==target;i++){
    m.tick++;
    const prior=moving.angle();
    const result=bank.preStep(m);
    if(result.length){
      assert.notEqual(moving.angle(),prior,JSON.stringify(result[0].call).slice(0,1400));
      assert.equal(result[0].call?.basis,"certified",result[0].call?.text);
      steps.push(moving.angle());
      if(steps.length===1)phases.push(crossing("lifting",false));
      if(steps.length===16)phases.push(crossing("lowering",false));
    }
  }
  assert.notEqual(moving.angle(),before);
  assert.equal(moving.angle(),target);
};
advance(90);
phases.push(crossing("up",false));
moving.request(m,false);
advance(0);
phases.push(crossing("seated",true));
assert.deepEqual(steps,Array.from({length:30},(_,i)=>i<15?(i+1)*6:(29-i)*6));
console.log(JSON.stringify({hold:call.text,steps,phases},null,2));
