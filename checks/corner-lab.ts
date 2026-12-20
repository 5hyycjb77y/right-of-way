import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import inputs from "./corner-lab-inputs.json";
import {routeAdapter} from "./corner-route";
import {cornerLab,cornerSessions} from "../physics/corner-lab";

const replay=cornerLab(inputs);
type Name=keyof typeof inputs.runs;
const names=Object.keys(inputs.runs) as Name[];
const runs={} as Record<Name,ReturnType<typeof replay>>;
const summary=[];
const csv:string[]=[];
for(const name of names){
 const tape=inputs.runs[name];
 const result=runs[name]=replay(tape);
 assert.deepStrictEqual(result,replay(tape),name+" repeat");
 const {rows,gate,exit,exitSpeed,closest,calls,wheelbase}=result;
 assert.equal(wheelbase,4990);
 assert.equal(rows.length,inputs.ticks);
 assert.equal(gate,rows.find(r=>r.innerX!==null)?.tick??null);
 assert.equal(exit,rows.find(r=>r.exitX!==null)?.tick??null);
 assert.ok(rows.every(r=>r.route===(gate!==null&&r.tick>=gate?"inner":"open")));
 assert.ok(rows.every(r=>Number.isFinite(r.gap)&&r.gap>=60));
 if(name!=="blocked"){
  assert.equal(calls.length,0,name);
  assert.ok(rows.every(r=>r.verdict!=="held"));
 }
 if(name!=="parked"&&name!=="blocked"){
  assert.ok(exit!==null&&Math.abs(rows[exit].h-90)<1,name+" exit");
  if(name!=="recovery")assert.ok(gate!==null&&gate<exit);
 }
 summary.push({name,gate,exit,exitSpeed,closest,calls});
 if(!csv.length)csv.push("run,"+Object.keys(rows[0]).join(","));
 for(const row of rows)csv.push([name,...Object.values(row)].join(","));
}
const {early,late,wide,lift,brake,recovery,blocked,parked}=runs;
const lines=[early,late,wide];
for(const line of lines){
 assert.deepEqual(line.rows.map(r=>r.throttle),early.rows.map(r=>r.throttle));
 assert.equal(line.exitSpeed,early.exitSpeed);
}
const xs=lines.map(line=>line.rows[line.exit!].exitX!);
assert.ok(xs[1]-xs[0]>1000&&xs[2]-xs[1]>1000,"separate lines at exit");
for(const variation of [lift,brake]){
 assert.deepEqual(variation.rows.map(r=>r.steer),late.rows.map(r=>r.steer));
 assert.ok(variation.exit!>late.exit!);
}
assert.equal(lift.exitSpeed,late.exitSpeed);
assert.ok(brake.exitSpeed!<late.exitSpeed!);
assert.equal(recovery.gate,null);
assert.ok(recovery.rows.some(r=>r.rearX>inputs.inner.right&&r.h>100));
assert.ok(recovery.rows.some(r=>r.cut<0));
assert.equal(blocked.gate,null);
assert.equal(blocked.exit,null);
const stop=blocked.rows.findIndex(r=>r.verdict==="held");
assert.ok(stop>0);
assert.equal(blocked.calls[0].tick,stop);
assert.equal(blocked.calls[0].call!.basis,"certified");
assert.match(blocked.calls[0].call!.text,/closure/);
assert.ok(blocked.rows.slice(stop).every(r=>r.v===0&&r.rearX===blocked.rows[stop-1].rearX));
assert.ok(parked.rows.every(r=>r.verdict==="stationary"&&r.rearX===inputs.start.x&&
 r.rearY===inputs.start.y&&r.h===inputs.start.h));
const start=cornerSessions(inputs);
for(const name of ["parked","late"] as const){
 const session=start(inputs.runs[name]),route=routeAdapter();
 for(const row of runs[name].rows){
  if(row.tick===120){
   const before=route.read(),pose={...session.driver.pose};
   const after=route.next();
   assert.notEqual(after.target,before.target);
   assert.notEqual(after.nodes[1],before.nodes[1]);
   assert.equal(after.nodes.at(-1),after.target);
   assert.equal(after.heading,before.heading);
   assert.ok(!after.trip);
   assert.deepEqual(session.driver.pose,pose);
  }
  // The same input override used by the browser must reproduce every sample.
  assert.deepEqual(session.advance({steer:row.steer,throttle:row.throttle}),row);
 }
}
writeFileSync("checks/out/corner-lab.csv",csv.join("\n")+"\n");
writeFileSync("checks/out/corner-lab.json",JSON.stringify({hz:inputs.hz,wheelbase:early.wheelbase,summary},null,2)+"\n");
console.table(summary.map(({name,gate,exit,exitSpeed,closest})=>({name,gate,exit,exitSpeed,gapMm:closest.mm.toFixed(1)})));
