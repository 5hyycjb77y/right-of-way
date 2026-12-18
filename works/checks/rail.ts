import assert from "node:assert/strict";
import {buildWorks} from "../world";
import {seedWorksToys,createWorksToys} from "../toys";
import {readRailDatum,railFit,trainIntersectsRoad} from "../mech/toys/rail";
import type {CrossingEvent} from "../mech/toys/crossing";
import {checkSweptPath} from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {r2Vehicle,obstaclesFromModel} from "../drive";
import {MIXER} from "../mech/toys/pour";

const {model:base,map}=buildWorks(),datum=readRailDatum(map),fit=railFit(datum);
assert.deepEqual([datum.crossingX,datum.y,datum.startX,datum.endX,datum.laneWidth],[-204000,-164000,-288000,-134000,7000]);
assert.equal(datum.approachEndY,-180000);
assert.equal(fit.addedEastRunoutMm,0);assert.equal(fit.consistSpanMm,61000);assert(fit.homeClear);
const host=createWorksToys(seedWorksToys(base),false,{seed:20261218});
const {match,crossing}=host;
const records=()=>host.events.filter((e):e is CrossingEvent=>"type" in e);
const road=(length=28000)=>checkSweptPath({vehicle:r2Vehicle("flatbed"),
  start:{x:datum.crossingX,y:datum.y-14000,headingDeg:90},
  segments:[{kind:"straight",length}],obstacles:[...obstaclesFromModel(base),...host.obstacles()]});
assert.equal(road().state,"clear");
const frames=[{tick:match.tick,...crossing.state()}];
assert(crossing.request(match,"through").accepted);
assert(!crossing.request(match,"through").accepted);
const c={id:"truck",team:0,def:MIXER,pose:{x:datum.crossingX,y:datum.y+6000,h:90},
  v:0,steer:0,mast:0,holdUntil:0,pinnedSince:null,carrying:false,human:false};
match.crews.push(c);
while(host.advance().scheduled!==crossing.rig.id)assert(match.tick<6);
assert.deepEqual(crossing.state().angles,[90,90]);
assert(records().some(e=>e.type==="crossing.refused"&&e.basis==="certified"&&e.witnessIds.some(id=>id.includes("truck"))),JSON.stringify(records().map(e=>[e.type,e.reason,e.witnessIds])));
match.crews.length=0;
let occupied=0,steps=0,roadDown="",sensorTested=false;
while(crossing.state().phase!=="idle"&&steps++<1500){
  const prior=crossing.state();
  if(prior.phase==="go-east"&&!sensorTested){
    const r2=road();assert.equal(r2.state,"not-proven");assert(r2.touchPossible.some(p=>p.obstacle==="d13-arm-south"));
    roadDown=road(2525).state;
    assert.equal(roadDown,"blocked");
    match.crews.push({...c,pose:{...c.pose,y:datum.y,h:0}});
    while(host.advance().scheduled!==crossing.rig.id)assert(match.tick<60);
    assert.equal(crossing.state().offsetMm,0);assert.equal(records().at(-1)?.type,"crossing.refused");
    sensorTested=true;match.crews.length=0;
  }
  const step=host.advance();assert.equal(step.capacityRefused.length,0);
  const now=crossing.state();
  if(step.scheduled===crossing.rig.id)frames.push({tick:step.tick,...now});
  if(step.scheduled&&step.logs.some(l=>l.call))assert.fail(JSON.stringify(step.logs.map(l=>l.call?.text)));
  if(trainIntersectsRoad(match.model,datum,now.offsetMm)){
    assert.deepEqual(now.angles,[0,0]);occupied++;
  }
  assert(now.offsetMm>=prior.offsetMm&&now.offsetMm-prior.offsetMm<=300);
}
assert(steps<1500&&occupied>0&&sensorTested);
assert.deepEqual(crossing.state().angles,[90,90]);
assert.equal(crossing.state().offsetMm,fit.throughStrokeMm);
assert.equal(trainIntersectsRoad(match.model,datum,crossing.state().offsetMm),false);
assert(!crossing.request(match,"through").accepted);
const rear=fit.rear+fit.throughStrokeMm,front=rear+fit.consistSpanMm;
assert.equal(rear-datum.crossingX-datum.laneWidth/2,500);
assert(datum.endX-front>=500);
const clear=road();assert.equal(clear.state,"clear");
const events=records();
assert.deepEqual(events.map(e=>e.type),["crossing.refused","crossing.down","crossing.refused","train.depart","train.clear","crossing.up"]);
assert(events.every((e,i)=>e.ordinal===i&&e.basis===(e.type==="train.clear"?"game-rule":"certified")));
assert(events.filter(e=>e.basis==="certified").every(e=>e.receipt));
assert.equal(frames.length,297);
console.log(JSON.stringify({map:"v3",datum,fit,steps,frames,occupiedTicks:occupied,releaseMm:rear-datum.crossingX-datum.laneWidth/2,
  eastMarginMm:datum.endX-front,initial:"clear",roadDown,roadDownFull28m:"not-proven",roadDownProbeMm:2525,final:clear.state,events:events.map(({receipt,...e})=>e),stats:host.stats()},null,2));
