/** Native deterministic bot-only ITEMS-2 test lane; never imported by the game. */
import {Race, Key, progress, type Runner} from "../prix/race";
import {survey} from "../prix/course";
import type {ItemPolicy} from "../items/dispatch";
import {rules} from "../items/rules";
import {appendFileSync,existsSync,readFileSync,writeFileSync,renameSync} from "node:fs";
import assert from "node:assert/strict";

type Probe = {i:number;pad:number;start:number;gapMm:number;stock:number;kind:number;rival:number;rivalSharesPad:boolean;rivalFull:boolean};
type Delay = {which:"before"|"after";probe:Probe;ticks:number;after:number};
const [startArg="640", countArg="4", policyArg="live-rank", out="proof/items2-sweep.json", kind="paired", parityArg="0"] = process.argv.slice(2);
const start=Number(startArg), count=Number(countArg), parity=Number(parityArg);
let policy=policyArg as ItemPolicy;
const policies=(policyArg==="all"?["live-rank","last-gate","flat"]:[policyArg]) as ItemPolicy[];
assert(policies.every(x=>["live-rank","last-gate","flat"].includes(x)));
assert(Number.isInteger(start)&&Number.isInteger(count)&&count>=1&&[0,1].includes(parity)&&["paired","dip","both"].includes(kind));
const fits=[survey(false),survey(true)];
const brakeTicks=36;
const limit=36_000;

class Trial extends Race {
 probe?:Probe;
 delay?:Delay;
 applied=0;
 pickups:{tick:number;liveRank:number;before:number;after:number;effectiveRank:number}[]=[];
 ranks:{tick:number;rank:number;beforePad:boolean}[]=[];
 // Policy function wired to production Config by owner; on stock, use unchanged default.
 sampleProbe(){
  if(this.probe||!this.items||this.tick%3!==0)return;
  const t=this.tick;
  for(let pad=0;pad<this.items.pads.length;pad++){
   const p=this.items.pads[pad];
   if(p.ready>t)continue;
   // A same-stage chaser gains live progress under ordinary controls. It may
   // be on the same lane or a parallel route (the latter cannot take this pad).
   for(const r of this.runners){
    if(r.finish||r.service||r.held>t||r.pit||r.miss||r.route!==p.lane||r.gate!==p.gate||r.speed<4_000)continue;
    const dx=p.mm-r.mm, kit=this.items.kits[r.i], stock=p.kind?kit.foam:kit.laser;
    const cap=p.kind?rules.foam.max:rules.laser.max;
    if(stock>=cap-rules.pad.one||dx<850||dx>2500)continue;
    const ranks=this.standings();
    if(ranks[3]!==r)continue;
    const chaser=ranks[4];
    if(chaser.gate!==p.gate||chaser.route<0||chaser.held>t||chaser.service||chaser.miss||chaser.speed<r.speed-800)continue;
    const gap=(progress(r)-progress(chaser))*r.track.gates[p.gate].routes[p.lane].length;
    if(gap<=0||gap>2_000)continue;
    const rivalKit=this.items.kits[chaser.i], rivalStock=p.kind?rivalKit.foam:rivalKit.laser;
    this.probe={i:r.i,pad,start:t,gapMm:gap,stock,kind:p.kind,rival:chaser.i,rivalSharesPad:chaser.route===p.lane,rivalFull:rivalStock===cap};
    return;
   }
  }
 }
 override bot(r:Runner){
  const key=super.bot(r), d=this.delay;
  if(d&&r.i===d.probe.i){
   const at=d.which==="before"?d.probe.start:d.after;
   if(this.tick>=at&&this.tick<at+d.ticks){
    this.applied++;
    this.ranks.push({tick:this.tick,rank:this.standings().indexOf(r)+1,beforePad:r.gate===this.items?.pads[d.probe.pad].gate&&r.mm<(this.items?.pads[d.probe.pad].mm??0)});
    return (key&~Key.Gas)|Key.Brake;
   }
  }
  return key;
 }
}

function run(seed:number,bell:boolean,items:boolean,opt:{omit?:string;find?:boolean;delay?:Delay}={}){
 const config={seed,bell,items,human:false,pick:"flatbed",round:1};
 const race=new Trial(config,fits[+bell],opt.omit??"",policy);
 race.delay=opt.delay;
 // Instrument the native method, not a replacement path. It still chooses pad,
 // rank, stock, and cooldown. Only record receipt-associated live rank/stock.
 if(race.items&&(opt.find||opt.delay)){
  const kit=race.items, collect=kit.collect.bind(kit);
  kit.collect=(r:Runner, old:number)=>{
   const p=opt.delay?.probe??race.probe;
   if(!p||r.i!==p.i||kit.pads[p.pad].gate!==r.gate||kit.pads[p.pad].lane!==r.route||old>=kit.pads[p.pad].mm||r.mm<kit.pads[p.pad].mm)
    return collect(r,old);
   const liveRank=race.standings().indexOf(r)+1, before=p.kind?kit.kits[r.i].foam:kit.kits[r.i].laser, n=race.events.length;
   collect(r,old);
   const e=race.events.slice(n).find(e=>e.kind==="reload"&&e.pad===p.pad);
   if(e)race.pickups.push({tick:race.tick,liveRank,before,after:e.stock!,effectiveRank:e.rank!});
  };
 }
 while(!race.done&&race.tick<limit){
  if(opt.find)race.sampleProbe();
  race.step();
 }
 return race;
}
function summary(r:Trial){
 const rank=r.standings(), gates=r.events.filter(e=>e.kind==="gate"&&e.gate===0).map(e=>e.i);
 const count=(k:string)=>r.events.filter(e=>e.kind===k).length;
 return {done:r.done,crew:rank[0].i,winner:rank[0].entry,first:rank[0].i===gates[0],last:rank.slice(0,3).some(q=>q.i===gates[7]),firstGate:gates,tags:count("tag"),walls:count("wall"),loads:count("reload"),refusals:count("refusal"),ticks:r.tick,flag:rank[0].finish,hash:r.fingerprint()};
}
function receipt(r:Trial,p:Probe){
 const ev=r.events.find(e=>e.kind==="reload"&&e.i===p.i&&e.pad===p.pad&&e.tick>=p.start);
 const taken=r.events.find(e=>e.kind==="reload"&&e.pad===p.pad&&e.tick>=p.start);
 const rank=r.standings();
 return {done:r.done, place:rank.findIndex(a=>a.i===p.i)+1,finish:rank.find(a=>a.i===p.i)!.finish, penalty:rank.find(a=>a.i===p.i)!.penalty, winner:rank[0].i, applied:r.applied, ranks:r.ranks, pickup:r.pickups[0]??null, award:ev&&{tick:ev.tick,rank:ev.rank,stock:ev.stock,text:ev.text}, taken:taken&&{tick:taken.tick,crew:taken.i,rank:taken.rank,stock:taken.stock},hash:r.fingerprint()};
}
type Saved={seed:number;bell:boolean;policy:ItemPolicy};
const rows:Record<string,Saved[]> = Object.fromEntries(policies.map(x=>[x,[]]));
const file=out+".ndjson", seal=process.env.ITEMS2_RUN_SEAL??"", meta={seal,start,count,parity,brakeTicks,kind,policies,runtime:process.version};
const prefix=JSON.stringify(meta);
if(existsSync(file)&&process.env.ITEMS2_RESUME==="1"){
 assert(seal,"resume needs an externally pinned source and bundle digest");
 const raw=readFileSync(file,"utf8"),end=raw.lastIndexOf("\n");
 assert(end>=0,"no complete header");
 const [header,...lines]=raw.slice(0,end).split("\n");
 assert.equal(header,prefix,"archive fingerprint changed");
 for(const line of lines){
  const row=JSON.parse(line) as Saved;
  assert(policies.includes(row.policy)&&row.seed>=start&&row.seed<start+count&&row.bell===!!((row.seed+parity)%2));
  assert(!rows[row.policy].some(r=>r.seed===row.seed),"duplicate seed");
  rows[row.policy].push(row);
 }
 if(end!==raw.length-1){writeFileSync(file+".repair",raw.slice(0,end+1));renameSync(file+".repair",file);}
}else {
 writeFileSync(file,prefix+"\n",{flag:"wx"});
}
for(let n=0;n<count;n++) for(policy of policies){
 if(rows[policy].some(r=>r.seed===start+n))continue;
 const seed=start+n,bell=!!((seed+parity)%2);
 const stock=run(seed,bell,true,{find:kind!=="paired"}), on=summary(stock);
 assert(on.done&&on.firstGate.length===8,`not complete: ${seed}/${policy}/items`);
 const off=kind==="dip"?null:summary(run(seed,bell,false));
 assert(!off||(off.done&&off.firstGate.length===8),`not complete: ${seed}/${policy}/off`);
 const late=[];
 if(kind!=="dip"){
  for(const e of stock.events.filter(e=>(e.kind==="wall"||e.kind==="tag")&&e.use&&e.tick>=on.flag-rules.late&&e.tick<on.flag)){
   const alt=run(seed,bell,true,{omit:e.use});
   assert(alt.done,`not complete: ${seed}/${policy}/late ${e.use}`);
   late.push({use:e.use,changed:alt.standings()[0].i!==on.crew});
  }
 }
 let dip=null;
 if(stock.probe){
  const p=stock.probe,honest=receipt(stock,p);
  const before=receipt(run(seed,bell,true,{delay:{which:"before",probe:p,ticks:brakeTicks,after:0}}),p);
  // Same number of real brake commands after the honest pickup on the same driver,
  // route and seed; rank/pad changes before collection cannot leak into this control.
  const after=honest.award&&receipt(run(seed,bell,true,{delay:{which:"after",probe:p,ticks:brakeTicks,after:honest.award.tick+1}}),p);
  dip={probe:p,honest,before,after:after??null};
 }
 const row={seed,bell,policy,on,off,late,dip};
 rows[policy].push(row);appendFileSync(out+".ndjson",JSON.stringify(row)+"\n");
 if(n%8===0)console.error(seed,policy,kind,on.winner,dip?"dip":"");
}
if(policies.length===1)writeFileSync(out,JSON.stringify({policy,kind,start,count,parity,brakeTicks,rows:rows[policy]}));
else for(policy of policies)writeFileSync(out+"-"+policy+".json",JSON.stringify({policy,kind,start,count,parity,brakeTicks,rows:rows[policy]}));
