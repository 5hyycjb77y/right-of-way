import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {appendFileSync,existsSync,readFileSync,writeFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {decodeTape,encodeTape,shareTape,URL_BUDGET} from "../tape/codec";
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {Match,runTrace} from "../royale/match";
import {Driven,drivenTrace} from "../royale/driven";
import {suite} from "../works-xl/replay";
import {createGame,replay} from "../net/game";
import {pacedVersion,pacedRollingVersion,rules,type Frame,type Plan,type Tape,type Member} from "../net/protocol";

const bytes=(j:unknown)=>Buffer.byteLength(JSON.stringify(j));
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const file=(path:string)=>{const b=readFileSync(path);return path.endsWith(".gz")?gunzipSync(b):b};
const source=(path:string)=>JSON.parse(file(path).toString("utf8"));
const mode=(t:any)=>t.plan?.version??t.format??"unknown";
const tapeFixture="checks/fixtures/";
const archive=[
 ["GP-v1","prix.json.gz","GP"],["GP-items","Finish.json","GP"],
 ["Room GP-v1","net-original-v1.json.gz","Room"],["Room GP-v1 Add1","net-add1-v1.json.gz","Room"],
 ["Room GP-v2 away/handback","net-away-v2.json.gz","Room"],["Works XL corpus","xl-chrome.gz","XL"],
 ["Signal Desk open shift","shift-save.json","Desk"],["Signal Desk 2","second-2.json","Desk"],["Signal Desk 8","second-8.json","Desk"],["Signal Desk traps","toys-chrome.json","Desk"]
] as const;
type CheckRow={name:string;mode:string;rawFileBytes?:number;raw:number;wire:number;fragment:number;rawSha:string;fragmentSha:string;fits:boolean;play:string;ticks:number;seconds:number};
function prove(name:string,t:unknown,play:(d:any)=>{play:string,ticks:number},rawFileBytes?:number):CheckRow{
 const start=performance.now(),json=JSON.stringify(t);
 const f=encodeTape(t);const d=decodeTape("#"+f);
 assert.deepEqual(d,JSON.parse(json),name+" JSON values");
 assert.equal(JSON.stringify(d),json,name+" canonical JSON bytes/key order");
 assert.equal(encodeTape(d),f,name+" stable fragment");
 assert.equal(shareTape(f).kind==="link",f.length+1<=URL_BUDGET,name+" budget");
 const proof=play(d);
 return {name,mode:mode(t),rawFileBytes,raw:bytes(t),wire:Math.floor((f.length-"tape-z/1.".length)*3/4),fragment:f.length+1,
  rawSha:sha(json),fragmentSha:sha(f),fits:f.length+1<=URL_BUDGET,...proof,seconds:Math.round(performance.now()-start)/1000};
}
function gp(t:any,items:boolean,track?:string[]){
 const fit=survey(!!t.config.bell);
 assert.equal(t.course,fit.id);
 const r=new Race(t.config,fit,"",items?"archive-items1":"last-gate");
 for(let i=0;i<t.inputs.length;i++){
  r.step(t.inputs[i]);r.sync();
  if(track)assert.equal(r.fingerprint(),track[i],"GP tick "+(i+1));
 }
 assert.equal(r.tick,t.inputs.length);
 assert(r.done);assert.equal(r.fingerprint(),t.final);assert.deepEqual(r.events,t.events);
 return {play:track?"native per-tick + events":"native final + events",ticks:r.tick};
}
function desk(t:any){
 // Desk is a different tape contract and intentionally not fed into GP.
 // Validate transport here; the stock desk-specific replay has a separate gate.
 assert(t.tape?.format==="signal-desk/1"||Array.isArray(t.results),"Desk archive shape");
 return {play:"structural only; separate Desk contract",ticks:0};
}
function archiveGate(run:boolean,write?:string){
 const rows:CheckRow[]=[];
 for(const [label,name,kind] of archive){
  const path=name==="Finish.json"?name:tapeFixture+name;
  const t=source(path);
  const row=prove(label,t,d=>{
   if(!run)return {play:"codec-only pass",ticks:0};
   if(kind==="GP"){const items=label==="GP-items";return gp(d,items,source(tapeFixture+(items?"items-ticks.json.gz":"prix-ticks.json.gz")))}
   if(kind==="Room"){const g=replay(d);return {play:"native per-tick",ticks:g.tick}}
   if(kind==="XL"){const rr=suite();assert.deepEqual(rr,d);return {play:"native per-tick + events",ticks:rr.reduce((s,r)=>s+r.tick,0)}}
   return desk(d);
  },file(path).length);
  rows.push(row);console.log(JSON.stringify(row));
  if(write&&label==="GP-v1")writeFileSync(write,"#"+encodeTape(t)+"\n");
 }
 return Object.fromEntries(rows.map(r=>[r.name,r.fragmentSha]));
}
function localGP(seed:number,items:boolean){
 const config={seed,human:false,pick:"flatbed",round:1,grid:0,bell:seed%2===1,...(items?{items:true}:{})};
 const fit=survey(config.bell),r=new Race(config,fit,"",items?"archive-items1":"last-gate"),inputs:number[]=[];
 while(!r.done&&r.tick<36000){inputs.push(0);r.step(0);r.sync()}
 assert(r.done,"seeded GP reached cap without finishing "+seed);
 const t={format:"row/works-pit-1",config,course:fit.id,inputs,events:r.events,final:r.fingerprint(),...(items?{itemRules:1}:{})};
 return prove(items?"GP-items":"GP-v1",t,d=>gp(d,items));
}
function localRolling(seed:number,driven:boolean){
 // Royale exposes deterministic simulation, not an offline save format; this is a check fixture envelope only.
 const m=driven?new Driven(seed):new Match(seed);
 while(!m.finished)m.step();
 const t={format:driven?"row/driven-seeded-fixture/1":"row/royale-seeded-fixture/1",plan:{seed},events:m.log,steps:m.t,final:m.hash()};
 return prove(driven?"Driven all-bot":"Royale Classic all-bot",t,d=>{
  const trace=driven?drivenTrace(d.plan.seed):runTrace(d.plan.seed);
  assert.equal(trace.at(-1),d.final);
  return {play:"native full all-bot final",ticks:trace.length-1};
 });
}
function room(seed:number,kind:"room-gp"|"room-rolling",full=false){
 const p:Plan=kind==="room-gp"?{version:pacedVersion,rules:{...rules,bots:"fast"},seats:[0],limit:full?36000:720,seed}:
  {version:pacedRollingVersion,rules:{bots:"fast"},seats:[0],limit:19800,seed};
 const m=createGame(p),n=full?p.limit/3:240;
 const frames:Frame[]=[],hashes:string[]=[];
 // Record native bot input for the controlled seat; the others use native AI.
 // The finite 720-tick sample is not a full race/room session and no sockets are used.
 for(let seq=0;seq<n&&(!full||!m.done);seq++){const frame:Frame={seq,keys:[[0,0,0]],idle:0};
  hashes.push(...m.record(frame,1));frames.push(frame);}
 const log:Member[]=[];
 if(full)assert(m.done,"full room recording hit its cap");
 const t:Tape={plan:p,frames,hashes,log,reason:full?"finish":"sample"};
 return prove(kind,t,d=>({play:full?"native per-tick complete room game":"native per-tick finite 720-tick sample (not a full room)",ticks:replay(d).tick}));
}
function controls(){
 const cases=[
  null,false,true,0,Number.MAX_SAFE_INTEGER,-Number.MAX_SAFE_INTEGER,0.014,-12.34,"\ud800","🛠️","\ufeffdata",
  JSON.parse('{"__proto__":{"valid":true},"constructor":"own","a":null}'),
  {inputs:[0,0,1,1,1,33,1,64,31,262143],events:[{tick:12},{tick:7},{tick:7}],transfers:[{tick:51},{tick:140}]},
  {plan:{version:"row-rolling/2"},frames:[{seq:0,keys:[[1,1,33]],idle:0},{seq:7,keys:[[1,1,2]],idle:2}]},
  {frames:[{idle:0,seq:0,keys:[[1,1,33]]},{idle:1,seq:2,keys:[[1,1,2]]}]}
 ];
 for(const c of cases){const f=encodeTape(c);assert.equal(JSON.stringify(decodeTape(f)),JSON.stringify(c));assert.equal(f,encodeTape(decodeTape(f)))}
 const f=encodeTape(cases[0]);assert.throws(()=>decodeTape("tape-z/0."+f.split(".")[1]));assert.throws(()=>decodeTape(f+"="));
 assert.equal(shareTape("x".repeat(URL_BUDGET-1)).kind,"link");
 assert.equal(shareTape("x".repeat(URL_BUDGET)).kind,"file");
}
const archivePins:Record<string,string>={"GP-v1":"966221e3cc2a482a5a5bd29bdcfda828ce1ba84bed4ce6243a992032abc0b0da","GP-items":"b55f1bedaba596de825397a9707283d0e26790a72ca294ef43685149a2c59875","Room GP-v1":"f13bc1d19969a381147510f1ad4eedcbab2ab07fddac8a8b01c9b3c128288810","Room GP-v1 Add1":"267dc48d50f86d5f4db2cda364528f34f11ba80587cfa1fc05a897a313c55612","Room GP-v2 away/handback":"e2961fed9c96281e7f9bb5dfea6a7b1233d27cd0977f13fdf6b0e993304a0545","Works XL corpus":"38e7964efeb0945ab3687af491358fe5a50d23302ac678e4b7357ea822aeac1e","Signal Desk open shift":"c147e7ebb1663c4bab49f6d0aca66a2a28103a45001491c4b564d54a2d8ee60e","Signal Desk 2":"e3fde18624efa2496000856bb89c025477c9906e23671d8151d46cf05d9d6d4f","Signal Desk 8":"f2574f0924da630c8ac30d7d75a43a94b60ef74b825b402371a1aeaa15cfcb7f","Signal Desk traps":"b8bbcc9d7313e33d99bf3356144a3f7b02e2fc87c17900c6c6bcfc4fc90bf673"};
const [command,arg1,arg2]=process.argv.slice(2);
controls();
if(command==="archive"||command==="codec-only"){
 const pins=archiveGate(command==="archive",arg1);
 if(arg2==="emit-pins")console.log("PINS "+JSON.stringify(pins));
 else assert.deepEqual(pins,archivePins);
}else if(command==="room-full"){
 assert(arg1==="room-gp"||arg1==="room-rolling");
 const seed=Number(arg2);assert(Number.isSafeInteger(seed)&&seed>=0);
 console.log(JSON.stringify(room(seed,arg1,true)));
}else if(command==="cohort"){
 const [,kind,startText,countText,out]=process.argv.slice(2),start=Number(startText),count=Number(countText);
 assert(Number.isSafeInteger(start)&&start>=0&&Number.isSafeInteger(count)&&count>0&&count<=1000&&out);
 assert(["gp-v1","gp-items","classic","driven","room-gp","room-rolling"].includes(kind));
 const seen=new Set<number>();
 if(existsSync(out)){
  for(const line of readFileSync(out,"utf8").trim().split("\n").filter(Boolean)){
   const r=JSON.parse(line);assert.equal(r.cohort,kind);assert(r.seed>=start&&r.seed<start+count);
   assert(!seen.has(r.seed));assert(r.fragmentSha?.length===64&&r.ticks>0);
   seen.add(r.seed);
  }
 }
 for(let seed=start;seed<start+count;seed++){
  if(seen.has(seed))continue;
  const ts=performance.now();
  const row=kind==="gp-v1"||kind==="gp-items"?localGP(seed,kind==="gp-items"):
   kind==="classic"||kind==="driven"?localRolling(seed,kind==="driven"):room(seed,kind as "room-gp"|"room-rolling");
  appendFileSync(out,JSON.stringify({seed,cohort:kind,...row,seconds:Math.round(performance.now()-ts)/1000})+"\n");
 }
 console.log(JSON.stringify({cohort:kind,start,count,out:out.split("/").at(-1)}));
}else throw Error("Usage: tape-codec archive|codec-only [GP fragment output] [emit-pins], or cohort MODE START COUNT LEDGER");
