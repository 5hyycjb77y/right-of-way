import {rank,position} from "../royale/match";
import {Driven as Match,drivenTrace as runTrace,Input,seat,replayInput} from "../royale/driven";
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
writeFileSync("proof/driven-all-node.json.gz",gzipSync(JSON.stringify(traces)));
const seed=candidates.find(s=>rescues.some(r=>r.seed===s))??candidates[0];assert(seed);
const shares=Object.fromEntries(Object.entries(wins).map(([group,counts])=>[group,Object.fromEntries(Object.entries(counts).map(([key,n])=>[key,100*n/(64-draws)]))]));
const result={matches:64,draws,wins,shares,phases,boards,denied,orders,redeemed,rescues,seed,candidates};
console.log(JSON.stringify(result));
writeFileSync("proof/driven-balance.json",JSON.stringify(result,null,2));
writeFileSync("proof/driven-cohort.json.gz",gzipSync(JSON.stringify(rows)));
const trace=[],m=new Match(seed);
for(;;){trace.push(m.hash());if(m.finished)break;m.step()}
writeFileSync("proof/driven-node.json",JSON.stringify({seed,trace,log:m.log}));
assert.equal(rank({...m.crews[0],score:0,total:0,last:310.00001},{...m.crews[1],score:0,total:0,last:310.00002})<0,true);

for(const pct of Object.values(shares.starting))assert(pct>=6&&pct<=20);
assert(Math.max(...Object.values(shares.machine))<=25);
assert(shares.skill.Rookie>=5&&shares.skill.Rookie<=15);
const pair=new Match(384,[0,2]);
for(let j=0;j<120;j++)pair.tick([0,Input.Gas]);
assert.deepEqual(position(pair.crews[0],2).x,nodes[starts[0]].x);assert(pair.crews[2].trip||pair.crews[2].at!==starts[2]);
pair.order(0,Input.Right);assert.equal(pair.crews[0].pick,1);assert.equal(pair.crews[2].pick,0);
for(let j=0;j<90;j++)pair.tick([Input.Gas,Input.Brake]);
for(let j=0;j<30;j++)pair.tick([Input.Brake,0]);
const stopped=position(pair.crews[0],4);for(let j=0;j<90;j++)pair.tick([Input.Brake,0]);
assert.deepEqual(stopped,position(pair.crews[0],5.5));
for(const i of [1,2]){
 const cab=new Match(384,[i]);cab.order(i,Input.Cab);
 for(let j=0;j<23*60;j++)cab.tick([Input.Gas]);
 assert.equal(cab.crews[i].rig,6);if(i===1)assert.equal(cab.stock[0],-1);
 else {assert.equal(cab.crews[1].rig,2);assert.equal(cab.stock[0],-1)}
}
console.log("Independent pedals, order, brake, boarding and vehicle swap passed");
const clips=[];
for(let seed=384;seed<448;seed++){
 const i=seat(seed,4),m=new Match(seed,[i]),c=m.crews[i];
 while(!m.finished)replayInput(m);
 const ko=m.log.filter(e=>e.action==="knockout"&&e.detail==="Zone"&&e.t>=286);
 if(ko.length&&c.done&&c.escape&&!c.ko&&c.at===posts[1].id)clips.push({seed,i,ko,receipt:c.last,score:c.score,winner:m.winner});
}
console.log("Clip options",clips.map(x=>x.seed));assert(clips.length);
const clip=clips.find(c=>c.winner===c.i)??clips[0],driving=new Match(clip.seed,[clip.i]),tape=[driving.hash()];
while(!driving.finished){replayInput(driving);if(driving.frame%60===0)tape.push(driving.hash())}
writeFileSync("proof/driver.json",JSON.stringify({clip,tape,log:driving.log}));
console.log(clip);
