import {Match,rank,runTrace} from "../royale/match";
import {R} from "../royale/rules";
import {nodes,starts,posts,kiosk} from "../royale/roads";
import {writeFileSync} from "node:fs";
import {gzipSync} from "node:zlib";
import assert from "node:assert/strict";
function run(s:number,renew=true){
 const m=new Match(s,[],renew);while(!m.finished)m.step();return m;
}
const wins:Record<string,Record<string,number>>={spawn:{},machine:{},starting:{},role:{},skill:{}};
const phases=R.phases.map(()=>({"Zone":0,"Boxed in":0,"Concrete":0}));
const traces:string[][]=[];
const rows=[],rescues:any[]=[],candidates:number[]=[];
let draws=0,boards=0,denied=0,orders=0,redeemed=0;
for(let seed=384;seed<448;seed++){
 traces.push(runTrace(seed));
 const m=run(seed),control=run(seed,false);
 const kos=m.log.filter(e=>e.action==="knockout");
 for(const e of kos)phases[e.wave-1][e.detail as "Zone"]++;
 for(const c of m.crews){
  const labels={spawn:c.i+1,machine:R.roles[c.rig],starting:R.roles[c.role],role:c.role===0?"Walker":c.role===1?"Chair":"Driver",skill:R.skills[c.skill]};
  for(const [key,val] of Object.entries(labels))wins[key][val]=(wins[key][val]??0)+Number(c.i===m.winner);
  if(c.spent&&!c.ko&&control.crews[c.i].ko==="Zone")rescues.push({seed,i:c.i,without:control.crews[c.i].gone,won:c.i===m.winner});
 }
 if(m.winner<0)draws++;
 const count=(kind:string)=>m.log.filter(e=>e.action===kind).length;
 assert(count("board")<=1);
 boards+=count("board");denied+=count("depot grace");orders+=count("renewal");redeemed+=count("redeemed");
 if(kos.some(e=>e.detail==="Zone")&&m.claims.some(x=>x.id===posts[2].id)&&m.winner>=0)candidates.push(seed);
 rows.push({seed,ko:kos,winner:m.winner,noRenewalWinner:control.winner,log:m.log,crews:m.crews.map(c=>({role:c.role,rig:c.rig,skill:c.skill,score:c.score,out:c.total,last:c.last,ko:c.ko}))});
}
writeFileSync("proof/all-node.json.gz",gzipSync(JSON.stringify(traces)));
const seed=candidates.find(s=>rescues.some(r=>r.seed===s))??candidates[0];assert(seed);
const shares=Object.fromEntries(Object.entries(wins).map(([group,counts])=>[group,Object.fromEntries(Object.entries(counts).map(([key,n])=>[key,100*n/(64-draws)]))]));
const result={matches:64,draws,wins,shares,phases,boards,denied,orders,redeemed,rescues,seed,candidates};
console.log(JSON.stringify(result));
writeFileSync("proof/balance.json",JSON.stringify(result,null,2));
writeFileSync("proof/cohort.json.gz",gzipSync(JSON.stringify(rows)));
const trace=[],m=new Match(seed);
for(;;){trace.push(m.hash());if(m.finished)break;m.step()}
writeFileSync("proof/node.json",JSON.stringify({seed,trace,log:m.log}));
assert.equal(rank({...m.crews[0],score:0,total:0,last:310.00001},{...m.crews[1],score:0,total:0,last:310.00002})<0,true);
const h=new Match(seed,[0,1,2,3]);
while(h.t<229)h.step();
for(let i=0;i<4;i++){
 assert(h.choose(i,2));assert(h.choose(i,0));assert(h.choose(i,2));
}
const locks=new Map<number,number>();
while(h.t<R.horn){
 h.step();
 for(const i of h.seats)if(h.crews[i].job?.kind==="scan"){
  if(!locks.has(i))locks.set(i,h.t);
  assert.equal(h.choose(i,0),false);assert.equal(h.crews[i].pick,2);
 }
}
assert.equal(locks.size,4);console.log("Boundary scan locks by seat",Array.from(locks));
const demo=run(384),control=run(384,false);
assert.equal(demo.winner,0);
assert.equal(demo.crews[0].spent,true);assert.equal(demo.crews[0].ko,"");
assert.equal(control.crews[0].ko,"Zone");assert.equal(control.crews[0].gone,301);
assert.equal(demo.crews[2].ko,"Zone");assert.equal(demo.crews[2].gone,301);
const rescue=new Match(384,[0,1,2,3]);
assert.equal(rescue.eligible(rescue.crews[0]),false);
while(rescue.t<229)rescue.step();
assert(rescue.choose(0,2));assert(rescue.choose(0,3));assert(rescue.crews[0].renew);
while(rescue.t<290)rescue.step();
assert(rescue.crews[0].voucher);assert.equal(rescue.choose(0,3),false);
while(!rescue.finished)rescue.step();
assert.equal(rescue.crews[0].total,15);
assert(rescue.crews[0].voucher&&!rescue.crews[0].spent);assert.equal(rescue.crews[0].ko,"");
// An on-time return preserves the voucher. A queue at the exit must spend it once.
function crowded(enabled:boolean){
 const trial=new Match(384,[0,1,2,3],enabled);
 while(trial.t<229)trial.step();
 for(const i of trial.seats){assert(trial.choose(i,2));assert(trial.choose(i,3))}
 while(!trial.finished)trial.step();
 return trial;
}
const withGrace=crowded(true),withoutGrace=crowded(false);
for(const i of withGrace.seats)console.log(i,withGrace.crews[i].total,withGrace.crews[i].spent,withGrace.crews[i].ko,withoutGrace.crews[i].ko);
assert(withGrace.seats.some(i=>withGrace.crews[i].spent&&!withGrace.crews[i].ko&&withoutGrace.crews[i].ko==="Zone"));
for(const i of withGrace.seats)assert(withGrace.log.filter(e=>e.i===i&&e.action==="redeemed").length<=1);
console.log("Earned, single-use grace and identical no-benefit control passed");
console.log("Four local orders, reversals, scan lock and exact receipt comparison passed");
