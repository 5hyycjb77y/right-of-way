import assert from "node:assert/strict";
import {Race,Key,soloEnd,type Config} from "../prix/race";
import {survey} from "../prix/course";

const fit=survey(false);
const base:Config={seed:5308,round:1,grid:0,human:true,pick:"flatbed",items:true,bots:"fast",toys:"toybox-1",props:"props-1"};
const live={...base,soloEnd};
assert.throws(()=>new Race({...live,flag:60},fit),/solo end/);
assert.throws(()=>new Race({...live,human:false},fit),/solo end/);
assert.throws(()=>new Race({...live,soloEnd:"unknown"} as unknown as Config,fit),/solo end/);
const parked=new Race(live,fit),drive=new Race(base,fit),fresh=new Race(live,fit);
const log:number[]=[];
while(!parked.done&&parked.tick<36000){
 parked.step(0);log.push(0);
 if(parked.soloCountdown?.seconds===1)assert(!parked.runners[0].finish);
}
const last=Math.max(...parked.runners.map(r=>r.finish));
assert(last>0&&parked.done&&!parked.runners[0].finish);
assert.equal(parked.tick,last+900);
const rec=JSON.parse(JSON.stringify({config:live,inputs:log,final:parked.fingerprint()}));
const restored=new Race(rec.config,fit),moved=new Race(live,fit);
for(const key of rec.inputs){
 restored.step(key);
 if(moved.tick===log.length-1)assert.equal(moved.soloCountdown?.seconds,1);
 moved.step(moved.tick===log.length-1?Key.Gas:key);
}
assert.equal(restored.fingerprint(),rec.final);assert(restored.done);
assert(!moved.done);assert.equal(moved.soloCountdown,undefined);
while(!moved.done&&moved.tick<36000)moved.step(Key.Brake);
assert(moved.done);assert.equal(moved.tick,36000);
const archive=new Race(base,fit);
for(let i=0;i<36000;i++)archive.step(0);
assert(!archive.done);assert.equal(archive.soloCountdown,undefined);
while(!drive.done&&drive.tick<36000){
 const key=drive.runners[0].miss?Key.Brake:Key.Gas;
 drive.step(key);fresh.step(key);
}
assert(drive.done&&fresh.done);
assert.deepEqual(drive.events,fresh.events);
assert.deepEqual(drive.runners.map(r=>r.finish),fresh.runners.map(r=>r.finish));
console.log(JSON.stringify({archivedIdleStillRunning:archive.tick,newIdleEnd:parked.tick,lastBot:last,hardLimit:moved.tick,normalDriver:fresh.runners[0].finish,normalEnd:fresh.tick,replayed:rec.final}));
