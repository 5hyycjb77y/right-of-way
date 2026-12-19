import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {suite} from "../works-xl/replay";
import {Grid} from "../net/race";
import {replay} from "../net/game";
import {version,rules,validKey,type Member,type Plan,type Tape} from "../net/protocol";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";

const read=(path:string)=>JSON.parse(path.endsWith(".gz")?gunzipSync(readFileSync(path)).toString():readFileSync(path,"utf8"));
const fixture=(name:string)=>read("checks/fixtures/"+name);
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function requireHeader(ok:unknown,s:string):asserts ok{
 if(!ok)throw Error("Tape header: "+s);
}
function gpHeader(t:any,items:boolean,trace:string[]){
 requireHeader(t?.format==="row/works-pit-1","incompatible GP format");
 requireHeader(t.config&&Number.isSafeInteger(t.config.seed)&&typeof t.config.human==="boolean","invalid GP configuration");
 requireHeader(!!t.config.items===items&&(!items?t.itemRules===undefined:t.itemRules===undefined||t.itemRules===1),"mixed GP item rules");
 requireHeader(t.prixRules===undefined||t.prixRules===1,"incompatible GP rules");
 requireHeader(Array.isArray(t.inputs)&&t.inputs.length===trace.length&&trace.length>0&&t.inputs.every((x:unknown)=>typeof x==="number"&&Number.isInteger(x)&&x>=0&&x<=(items?262143:32767)),"truncated or invalid GP input");
 requireHeader(Array.isArray(t.events)&&t.final===trace.at(-1),"invalid GP receipt");
}
function gp(t:any,items:boolean,trace:string[]){
 gpHeader(t,items,trace);
 const fit=survey(!!t.config.bell);
 requireHeader(t.course===fit.id,"wrong GP course");
 const race=new Race(t.config,fit,"",items?"archive-items1":"last-gate");
 for(let i=0;i<t.inputs.length;i++){
  race.step(t.inputs[i]);race.sync();assert.equal(race.tick,i+1,"GP ended before tape at "+i);
  assert.equal(race.fingerprint(),trace[i],"first differing GP tick "+(i+1));
 }
 assert(race.done);
 assert.deepEqual(race.events,t.events);
 assert.equal(race.fingerprint(),t.final);
 console.log(items?"ITEMS-1":"GP Chrome",race.tick,"ticks,",race.events.length,"events, final",t.final);
}
function netHeader(t:any,v:Plan["version"]){
 const p=t?.plan;
 requireHeader(p?.version===v,"wrong or missing NET plan version");
 requireHeader(v==="row-gp/1"?p.rules===undefined:p.rules?.items===rules.items&&Object.keys(p.rules).length===1,"mixed or unknown NET rules");
 requireHeader(Number.isSafeInteger(p.seed)&&Number.isInteger(p.limit)&&p.limit>0&&p.limit%3===0&&Array.isArray(p.seats)&&p.seats.length>0&&p.seats.length<=8&&new Set(p.seats).size===p.seats.length&&p.seats.every((i:unknown)=>typeof i==="number"&&Number.isInteger(i)&&i>=0&&i<8),"invalid NET seat/tick plan");
 // Only these known completed samples; replay() itself is also intentionally used on partial tapes.
 requireHeader(t.reason==="finish"&&Array.isArray(t.frames)&&Array.isArray(t.hashes)&&t.frames.length*3===t.hashes.length&&t.hashes.length===p.limit,"truncated or incomplete NET sample");
 const mask=p.seats.reduce((n:number,s:number)=>n|1<<s,0);
 requireHeader(t.frames.every((f:any,i:number)=>f?.seq===i&&Number.isInteger(f.idle)&&f.idle>=0&&f.idle<=255&&!(f.idle&~mask)&&Array.isArray(f.keys)&&f.keys.length===p.seats.length&&f.keys.every((k:unknown)=>Array.isArray(k)&&k.length===3&&k.every(validKey))),"wrong NET frame shape or sequence");
 requireHeader(t.hashes.every((h:unknown)=>typeof h==="string"&&/^[a-f0-9]{64}$/.test(h)),"missing NET state receipt");
}
function net(t:Tape,label:string,v:Plan["version"]){
 netHeader(t,v);
 const race=replay(clone(t));assert.equal(race.tick,t.hashes.length);
 assert.equal(race.fingerprint(),t.hashes.at(-1));
 console.log(label,t.plan.version,race.tick,"ticks, final",t.hashes.at(-1));
}
function archivedSnapshot(t:Tape){
 const n=40,seq=120;
 const before=new Grid(t.plan);
 for(const f of t.frames.slice(0,n))before.play(f);
 const snapshot=clone(before.snapshot());assert.equal(snapshot.tick,seq);
 const after=new Grid(t.plan);after.restore(snapshot);
 const suffix=t.frames.slice(n).flatMap(f=>after.play(f));
 assert.equal(suffix.length,600);assert.deepEqual(suffix,t.hashes.slice(seq));
 console.log("Archived NET snapshot at tick",seq,", exact suffix",suffix.length);
}
function fresh(){
 const sig=signature();
 const people:Member[]=[0,1].map(seat=>({seat,id:seat+1,engine:"V8",signature:sig}));
 const plan:Plan={version,rules,seed:5308,seats:[0,1],limit:180};
 const room=new Lockstep(plan,people,people);
 for(let seq=0;seq<plan.limit/3;seq++){
  if(seq===19)room.away(people[1],"close");
  for(const m of people)if(seq<19||m.seat===0)assert(room.input(m,seq,[1,1,1]));
  assert(room.advance());
  if((seq+1)*3%60===0)
   for(const m of people)if(room.seats.owes(m,(seq+1)*3))assert(room.report(m,(seq+1)*3,room.tape.hashes.slice(-60)));
 }
 assert(room.ended&&room.tape.assisted);
 assert.deepEqual(room.tape.transfers,[{rule:"takeover",id:2,seat:1,tick:58,reason:"close"}]);
 return room.tape;
}
function xlHeader(rows:any){
 requireHeader(Array.isArray(rows)&&rows.length===15,"wrong XL corpus kind or count");
 requireHeader(rows.every(r=>r&&Number.isInteger(r.index)&&r.index>=0&&r.index<=3&&Number.isInteger(r.mask)&&r.mask>=0&&r.mask<=7&&typeof r.interactive==="boolean"&&Number.isInteger(r.tick)&&r.tick>0&&Array.isArray(r.trace)&&r.trace.length===r.tick&&Array.isArray(r.events)),"truncated or invalid XL sample");
}
const gpTape=fixture("prix.json.gz"),gpTrace=fixture("prix-ticks.json.gz"),itemTape=read("Finish.json"),itemTrace=fixture("items-ticks.json.gz");
const a=fixture("net-original-v1.json.gz"),b=fixture("net-add1-v1.json.gz"),v2=fresh(),xl=fixture("xl-chrome.gz");
const probes:[string,()=>void][]=[
 ["GP missing format",()=>{const x=clone(gpTape);delete x.format;gpHeader(x,false,gpTrace)}],
 ["GP unknown format",()=>gpHeader({...gpTape,format:"unknown"},false,gpTrace)],
 ["GP missing input tail",()=>gpHeader({...gpTape,inputs:gpTape.inputs.slice(0,-1)},false,gpTrace)],
 ["ITEMS mixed rule",()=>gpHeader({...itemTape,itemRules:2},true,itemTrace)],
 ["ITEMS as plain GP",()=>gpHeader(itemTape,false,gpTrace)],
 ["NET missing version",()=>{const x=clone(v2);delete (x.plan as any).version;netHeader(x,"row-gp/2")}],
 ["NET unknown version",()=>netHeader({...v2,plan:{...v2.plan,version:"row-gp/999"}},"row-gp/2")],
 ["NET v1 with v2 rules",()=>netHeader({...a,plan:{...a.plan,rules}},"row-gp/1")],
 ["NET v2 missing rules",()=>netHeader({...v2,plan:{...v2.plan,rules:undefined}},"row-gp/2")],
 ["NET unknown item rules",()=>netHeader({...v2,plan:{...v2.plan,rules:{items:"unknown"}}},"row-gp/2")],
 ["NET unexpected rule key",()=>netHeader({...v2,plan:{...v2.plan,rules:{...rules,gp:1}}},"row-gp/2")],
 ["NET frame-only truncation",()=>netHeader({...a,frames:a.frames.slice(0,-1)},"row-gp/1")],
 ["NET coordinated tail trim",()=>netHeader({...a,frames:a.frames.slice(0,-1),hashes:a.hashes.slice(0,-3)},"row-gp/1")],
 ["NET swapped complete plan",()=>netHeader({...v2,plan:a.plan},"row-gp/2")],
 ["NET swapped GP envelope",()=>netHeader(gpTape,"row-gp/2")],
 ["NET frame order",()=>{const x=clone(v2);x.frames[0].seq=1;netHeader(x,"row-gp/2")}],
 ["XL receives NET",()=>xlHeader(v2)],
 ["XL single frame missing",()=>{const x=clone(xl);x[0].trace.pop();xlHeader(x)}],
];
for(const [label,probe] of probes){assert.throws(probe,/Tape header: /,label);console.log("refused",label);}
console.log("test-only loader:",probes.length,"negative cases");
for(const p of [{version:undefined},{version:"unknown"},{rules:undefined},{rules:{items:"wrong"}}]){
 assert.throws(()=>new Grid({...v2.plan,...p} as Plan),/Incompatible/);
}
// Boundary behavior, not a release validator: Grid's v1 constructor ignores extra rule metadata.
new Grid({...a.plan,rules} as Plan);
console.log("native boundary: v1 currently accepts unused v2 rules metadata; strict suite rejects it");
if(process.argv[2]!=="headers"){
 gp(gpTape,false,gpTrace);gp(itemTape,true,itemTrace);
 xlHeader(xl);
 const rows=suite();
 assert.deepEqual(rows,xl);
 console.log("XL",rows.length,"records,",rows.reduce((n,r)=>n+r.tick,0),"ticks");
 net(a,"NET original","row-gp/1");net(b,"NET Add1","row-gp/1");net(v2,"NET fresh assisted","row-gp/2");archivedSnapshot(b);
}
