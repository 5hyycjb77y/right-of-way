import assert from "node:assert/strict";
import {roomPlan,validatePlan,pacedRollingVersion,toyboxRolling,pacedVersion,toyboxVersion,type Frame} from "../net/protocol";
import {Rolling,rollingLimit} from "../net/rolling";
import {Input} from "../royale/driven";
import {Grid} from "../net/race";
import {Key} from "../prix/race";

for(const [seed,toys] of [[6950,undefined],[6951,undefined],[6950,"toybox-2"]] as const){
 const plan=roomPlan(true,{seed,seats:[0],limit:rollingLimit},"fast",toys);
 assert("rules" in plan);
 assert.throws(()=>validatePlan({...plan,rules:{...plan.rules,orders:9}} as any));
 const old=JSON.parse(JSON.stringify(plan));delete old.rules.orders;
 assert.throws(()=>validatePlan(old),/Incompatible steering plan/);
 old.version=toys?toyboxRolling:pacedRollingVersion;validatePlan(old);
 const game=new Rolling(plan),copy=new Rolling(plan);
 let wave=-1,requests=0;
 for(let seq=0;seq<rollingLimit/3&&!game.done;seq++){
  if(wave!==game.match.wave){wave=game.match.wave;requests=0}
  // Exercise both sides of the eighth-order boundary in each wave.
  // A/D steer. Opposing route requests must occupy separate ticks.
  const turn=wave>=0&&requests++<5;
  const frame:Frame={seq,keys:[[Input.Gas|(turn?64:0),Input.Gas|(turn?128:0),Input.Gas]],idle:0};
  if(requests===5)copy.restore(game.snapshot());
  const hashes=game.play(frame);
  if(requests===5)assert.deepEqual(copy.play(frame),hashes);
 }
 const counts=new Map<number,number>();
 for(const row of game.match.log)if(!row.i&&["order","reposition","toy"].includes(row.action))
  counts.set(row.wave,(counts.get(row.wave)??0)+1);
 assert.equal(Math.max(...counts.values()),8);
 const t=performance.now();for(let i=0;i<100;i++)game.fingerprint();
 console.log("Rolling",{seed,toys,rows:game.match.log.length,counts:[...counts.values()],msPerHash:(performance.now()-t)/100});
}
for(const seed of [6000,6001,6002,6003]){
 const plan=roomPlan(false,{seed,seats:[0],limit:36000},"fast",seed===6003?"toybox-1":undefined);
 assert("rules" in plan);
 const old=JSON.parse(JSON.stringify(plan));delete old.rules.flag;
 assert.throws(()=>validatePlan(old),/Incompatible steering plan/);
 old.version=seed===6003?toyboxVersion:pacedVersion;validatePlan(old);
 assert.equal(new Grid(old).config.flag,undefined);
 assert.throws(()=>validatePlan({...plan,rules:{...plan.rules,flag:1}} as any));
 const game=new Grid(plan);
 while(!game.done&&game.tick<plan.limit)game.play({seq:game.tick/3,keys:[[Key.Brake,Key.Brake,Key.Brake]],idle:0});
 const finish=game.runners.map(r=>r.finish).filter(Boolean);
 assert.equal(game.tick,Math.min(...finish)+3600);
 assert.equal(game.standings().at(-1)!.i,0);
 console.log("Flag",{seed,ticks:game.tick,finished:finish.length});
}
