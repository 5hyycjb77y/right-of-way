import {Race,Key,elapsed} from "../prix/race";
import {survey,rigs} from "../prix/course";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
const sets=[survey(false),survey(true)];
function trial(bell:boolean,seed:number,stagger=false,omit="",off=false){
 const fit=sets[+bell],race=new Race({seed,bell,round:1,human:false,pick:"telehandler",stagger,off},fit,omit);
 while(!race.done&&race.tick<30000)race.step();
 assert(race.done,JSON.stringify(race.runners.map(p=>[p.gate,p.mm,p.miss,p.speed])));
 assert(race.runners.every(p=>p.verified===11));
 const first=race.events.filter(e=>e.kind==="gate"&&!e.gate);
 if(!stagger)for(let n=1;n<8;n++)assert(first[n].tick-first[n-1].tick>=54);
 return race;
}
function cohort(bell:boolean,start:number,stagger:boolean,n=40){
 const wins=Object.fromEntries(rigs.slice(0,5).map(d=>[d.type,0])),slots=Array(8).fill(0),rows=[];
 for(let seed=start;seed<start+n;seed++){
  const race=trial(bell,seed,stagger),rank=race.standings();
  wins[rank[0].entry]++;slots[rank[0].slot]++;
  rows.push({seed,place:rank.map(p=>[p.i,p.entry,p.slot,elapsed(p)]),pits:race.events.filter(e=>e.kind==="service").length,
    flipped:race.events.filter(e=>e.kind==="flip").length});
 }
 const mid=rows.map(x=>(+x.place[3][3]+ +x.place[4][3])/120).sort((a,b)=>a-b);
 return {bell,start,stagger,wins,slots,front:slots[0]+slots[1]+slots[2],mid:(mid[n/2-1]+mid[n/2])/2,pits:rows.reduce((s,x)=>s+x.pits,0),flips:rows.reduce((s,x)=>s+x.flipped,0),rows};
}
function replay(){
 const load=(p:string)=>JSON.parse(gunzipSync(readFileSync("proof/"+p+".json.gz")).toString());
 const file=load("prix"),hashes=load("prix-ticks"),race=new Race(file.config,sets[+!!file.config.bell]);
 assert.equal(file.course,race.fit.id);assert.equal(hashes.length,file.inputs.length);
 for(const key of file.inputs){race.step(key);race.sync();assert.equal(race.fingerprint(),hashes[race.tick-1],"tick "+race.tick)}
 assert.deepEqual(race.events,file.events);assert(race.done);assert.equal(race.fingerprint(),file.final);
 console.log(race.tick,"hashes matched",race.events.length,"events matched",file.final);
}
const cmd=process.argv[2];
if(cmd==="replay")replay();
else if(cmd==="film"){
 const r=trial(false,5308);console.log(r.runners.map(p=>[p.i,p.entry,p.slot,p.finish]));
 for(const e of r.events)if(["reroute","warning","shortcut","service","flip","finish"].includes(e.kind))console.log(e.tick,e.i,e.gate,e.text);
}else if(cmd==="audit"){
 for(const f of sets){
  console.log(f.bell?"First Bell":"Works",f.id);
  for(const d of rigs){
   const table=f.table[d.type];assert(table.every(row=>row.some(p=>p.state==="clear")));
   console.log(d.type,table.map(row=>row.map(p=>p.contact??p.state).join("/")).join(" | "));
  }
  const r=trial(f.bell,5308);
  for(const [j,delay] of [300,570,300].entries()){
   const s=new Race(r.config,f);s.press(s.runners[0],j,false);assert.equal(s.signals[j].due,delay);
  }
  for(const type of ["chair","walker"]){
   const s=new Race({...r.config,pick:type,human:true},f),p=s.runners[0];
   p.c.pose.x=-5000;p.c.pose.y=10000;s.press(p,0,false);assert.equal(s.signals[0].due,960);
  }
  const s=new Race(r.config,f),p=s.runners[0];
  Object.assign(p,{gate:f.fork,route:0,mm:166000,pass:true,held:1040,verified:f.fork,stamp:f.table[p.entry][f.fork][0].id});
  s.press(p,0,false);
  for(let i=0;i<1040;i++){s.step();assert(!s.shut(0))}
  while(p.mm<=207000&&s.tick<2400){assert(!s.shut(0));s.step()}
  assert(p.mm>207000&&s.shut(0));console.log("Empty 5, train 9.5, bay 5, foot/chair 16, held incumbent passed");
 }
}else{
 const stats=[];
 for(const bell of [false,true])for(const stagger of cmd==="compare"?[true,false]:[false])for(const start of [5308,5348])stats.push(cohort(bell,start,stagger));
 console.log(JSON.stringify(stats));
}
