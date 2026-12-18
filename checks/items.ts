import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {rules} from "../items/rules";
import {field} from "../items/road";
import {readBeam} from "../items/dispatch";
import assert from "node:assert/strict";
import {writeFileSync,readFileSync} from "node:fs";
import {gzipSync,gunzipSync} from "node:zlib";
const fits=[survey(false),survey(true)];
function run(seed:number,bell:boolean,items:boolean,omit="",verify=false){
 const r=new Race({seed,bell,items,human:false,pick:"flatbed",round:1},fits[+bell],omit);
 const prev=Array(8).fill(0),retag=Array(8).fill(-Infinity);
 while(!r.done&&r.tick<32000){
  if(verify)for(const a of r.runners)prev[a.i]=a.speed;
  r.step();
  if(verify&&r.items)for(const a of r.runners)if(r.items.kits[a.i].tagged){
   assert(prev[a.i]-a.speed<=a.c.def.accel*rules.laser.braking/60+1e-6,"brake "+[seed,a.i,r.tick,prev[a.i],a.speed,r.events.at(-1)?.kind]);
  }
 }
 assert(r.done);
 if(verify)for(const e of r.events){
  if(e.kind==="tag"){
   assert(e.beam&&readBeam(r.pitMatch,r.fit,e.beam));
   assert(e.tick-retag[e.target!]>=rules.laser.immune);retag[e.target!]=e.tick;
   assert(r.events.some(q=>q.kind==="dot"&&q.i===e.i&&q.target===e.target&&q.tick===e.tick-rules.laser.warning));
  }
  if(e.wall&&e.kind==="wall"){
   const check=field(r.fit,e.wall,true);assert(check&&check.proofs[0].width===12200&&check.proofs[0].id===e.proofId);
  }
 }
 return r;
}
function row(r:Race){
 const rank=r.standings(),gate=r.events.filter(e=>e.kind==="gate"&&e.gate===0).map(e=>e.i);
 assert.equal(gate.length,8);
 const count=(kind:string)=>r.events.filter(e=>e.kind===kind).length;
 return {winner:rank[0].entry,crew:rank[0].i,first:rank[0].i===gate[0],last:rank.slice(0,3).some(q=>q.i===gate[7]),tags:count("tag"),walls:count("wall"),loads:count("reload"),refusals:count("refusal"),sweeps:count("sweep"),ticks:r.tick,flag:rank[0].finish,hash:r.fingerprint()};
}
const n=Number(process.argv[2]??4),start=Number(process.argv[3]??640),rows=[],proofs=[];
for(let i=0;i<n;i++){
 const seed=start+i,bell=!!(i%2),a=run(seed,bell,false),b=run(seed,bell,true,"",true);
 const off=row(a),on=row(b),late=[];
 const events=b.events.filter(e=>e.kind==="wall"||e.kind==="tag");
 for(const e of events.filter(e=>e.tick>=on.flag-rules.late&&e.tick<on.flag)){
  const alt=run(seed,bell,true,e.use);late.push({use:e.use,changed:alt.standings()[0].i!==on.crew});
 }
 rows.push({seed,bell,on,off,late});proofs.push({seed,events});
 if(i%10===0||n<=10)console.log(seed,JSON.stringify(on),late.length);
}
for(const side of ["on","off"] as const){
 const a=rows.map(x=>x[side]),wins:Record<string,number>={};
 for(const p of a)wins[p.winner]=(wins[p.winner]??0)+1;
 console.log(side,wins,a.filter(p=>p.first).length,a.filter(p=>p.last).length,a.reduce((t,p)=>t+p.tags,0)/n,a.reduce((t,p)=>t+p.walls,0)/n);
}
console.log("late changes",rows.filter(x=>x.late.some(e=>e.changed)).length);
writeFileSync("proof/items-"+start+".json",JSON.stringify(rows));
writeFileSync("proof/receipts-"+start+".json.gz",gzipSync(JSON.stringify(proofs)));
