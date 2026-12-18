import {actuatorFixture,ACTUATOR_RECORD} from "../../../moves-answer/packages/bim-lint/src/geometry/elastic-valves-fixtures";
import {proveValve} from "../../../moves-answer/packages/bim-lint/src/geometry/elastic-valves";
import {checkValveWitness} from "../../../moves-answer/packages/bim-lint/src/geometry/elastic-valves-witness";
import {Seat} from "../toys/seat";
import {site,prepare,bound} from "../toys/plant";
import {pressure,locks} from "../toys/second";
import assert from "node:assert/strict";
async function main(){
 const target=pressure()!;assert.deepEqual(target.band,[8,12.5]);target.w.fixture.signal[0].tol=.01;assert(!checkValveWitness(target.w).ok);
 assert.notEqual(proveValve(actuatorFixture({supply:[.08,.25]})).verdict,"clear");
 assert.equal(proveValve(actuatorFixture({stroke:30})).stop,"refused");
 const record={...ACTUATOR_RECORD,curves:ACTUATOR_RECORD.curves.filter(c=>c.direction!=="unloading")};
 assert.notEqual(proveValve(actuatorFixture({diaphragm:{...actuatorFixture().diaphragm,record}})).verdict,"clear");
 assert.deepEqual(locks("T12"),[]);assert.deepEqual(locks("T02"),locks("T09"));
 const s=await site(8),shadow=await site(8),b=new Seat(s.m);
 b.request("T09");b.request("T02");assert(b.acquire(b.pending[0]));assert(!b.acquire(b.pending[1]));
 b.withdraw(1);assert(b.acquire(b.pending[0]));b.withdraw(2);
 b.request("T07");const o=b.pending[0],p=await prepare(shadow,bound(shadow.m,o));
 assert(!b.receive(o.n,{...p,job:{...p.job,binding:"bad"}}));assert(b.receive(o.n,p));
 for(let i=0;i<400;i++)b.step();assert(!b.release);b.control("reserve");b.step();assert.equal(b.release,1);
 b.control("power");b.step();b.control("power");for(let i=0;i<50;i++)b.step();assert.equal(b.release,1);b.control("brake");
 b.m.crews[1].pose.x++;for(let i=0;i<60;i++)b.step();assert.equal(b.release,1);b.m.crews[1].pose.x--;
 for(let i=0;i<600;i++)b.step();assert.equal(b.done.length,1);assert(!b.request("T07"));
 s.m.state.worksWindMps=undefined;await assert.rejects(prepare(s,{id:"T07"}),/Spotter/);
 s.game.close();shadow.game.close();console.log("M212 refusal, unloading, low supply, tamper, shared locks, wind, power, occupancy, single release passed");
}
main().catch(e=>{console.error(e);process.exit(1)});
