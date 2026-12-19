// checks/tape-doctor-proofs.ts: the doctor on four known splits, plus a no-split pass over
// every tape kind on this base. Derived tapes are written to checks/out/tape-doctor/ and never
// over a pinned fixture or proof. Perturbations come from tape-doctor-shims.ts only.
//   zsh checks/run.sh tape-doctor-proofs [kinds|proofs]
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {gunzipSync,gzipSync} from "node:zlib";
import {doctor,load,native,print,type Report,type Side} from "./tape-doctor";
import {shim} from "./tape-doctor-shims";
import {Grid} from "../net/race";
import {roomPlan,type Member,type Plan,type Tape} from "../net/protocol";
import {rollingLimit} from "../net/rolling";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";

const out="checks/out/tape-doctor/";
mkdirSync(out,{recursive:true});
const read=(p:string)=>{const b=readFileSync(p);return JSON.parse((b[0]===31?gunzipSync(b):b).toString())};
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const ledger:Record<string,unknown>[]=[];
function run(name:string,A:Side,B:Side,live=false){
 const t0=Date.now(),r=doctor(A,B,{live});
 console.log(`\n=== ${name}  (${((Date.now()-t0)/1000).toFixed(1)} s)\n${print(r,true)}`);
 ledger.push({name,ms:Date.now()-t0,report:r});
 return r;
}
const one=(spec:string)=>load(spec)[0];
// Re-record a room tape's hashes for changed plan or frames, the way that client would have.
function recordHashes(t:Tape){
 const x=clone(t),g=new Grid(x.plan);
 x.hashes=x.frames.flatMap(f=>g.play(f));return x;
}

function proofs(){
 const base="checks/fixtures/net-original-v1.json.gz",a=read(base) as Tape;
 const A:Side={tape:one(base),env:native};

 // 1. math: a 1-ulp flip in one Math function on side B only, from a chosen tick.
 // Math.round is the speed quantizer, the same positive control net/perturb.ts uses.
 const m=run("proof 1 · math: 1-ulp Math.round shim on side B from tick 100 (room tape)",A,{tape:one(base),env:shim("math:round:100")},true);
 assert.equal(m.cause,"math");assert.equal(m.split?.tick,100);assert(m.split!.fields.every(f=>f.path.endsWith(".speed")&&f.ulps!==undefined&&BigInt(f.ulps)<=2n));
 const gp="checks/fixtures/prix.json.gz+checks/fixtures/prix-ticks.json.gz",G:Side={tape:one(gp),env:native};
 const mg=run("proof 1b · math: same shim on the GP Chrome tape from tick 454 (first trig tick)",G,{tape:one(gp),env:shim("math:round:454")},true);
 assert.equal(mg.cause,"math");assert.equal(mg.split?.tick,454);
 const xl="checks/fixtures/xl-chrome.gz#0";
 const mx=run("proof 1c · math: 1-ulp Math.sqrt shim on a Works XL row",{tape:one(xl),env:native},{tape:one(xl),env:shim("math:sqrt")},true);
 assert.equal(mx.cause,"math");assert(mx.split);
 // Finding, not a pass condition: the probed trig functions alone do not split the GP Chrome tape.
 if(process.env.TD_TRIG!=="0")for(const fn of ["sin","cos","atan2","hypot","sqrt"]){
  const r=run(`proof 1d · finding: 1-ulp Math.${fn} on every call, GP Chrome tape`,G,{tape:one(gp),env:shim(`math:${fn}`)},true);
  assert.equal(r.signatures.a.signature!==r.signatures.b.signature,fn!=="sqrt","probe should see "+fn);
 }

 // 2. rules: the row-gp/1 plan replayed with today's lobby default (row-gp/3, items last-gate, Fast bots).
 const v3=recordHashes({...clone(a),plan:roomPlan(false,{seed:a.plan.seed,seats:a.plan.seats,limit:a.plan.limit},"fast")});
 writeFileSync(out+"rules-v1-as-default.json",JSON.stringify(v3));
 const r=run("proof 2 · rules: row-gp/1 tape replayed under the current default plan",A,{tape:one(out+"rules-v1-as-default.json"),env:native});
 assert.equal(r.cause,"rules");assert(r.split);
 // Control: the same frames under the literal row-gp/2 rules ({items:"last-gate"}) do not split on this base.
 const v2=recordHashes({...clone(a),plan:{...a.plan,version:"row-gp/2",rules:{items:"last-gate"}} as Plan});
 writeFileSync(out+"rules-v1-as-v2.json",JSON.stringify(v2));
 const c=run("proof 2 control · row-gp/1 tape replayed under literal row-gp/2 rules",A,{tape:one(out+"rules-v1-as-v2.json"),env:native});
 assert.equal(c.cause,"none");assert(c.rules.length>0);assert(!c.split);

 // 3. input: one seat's input moved one tick later (its first key change).
 const keys=(t:Tape,k:number)=>t.frames[Math.floor(k/3)].keys.map(x=>x[k%3]);
 let at=-1,seat=-1;
 for(let k=1;k<a.frames.length*3&&at<0;k++){const p=keys(a,k-1),q=keys(a,k);seat=q.findIndex((v,j)=>v!==p[j]);if(seat>=0)at=k}
 assert(at>0);
 const moved=clone(a);moved.frames[Math.floor(at/3)].keys[seat][at%3]=keys(a,at-1)[seat];
 const inp=recordHashes(moved);writeFileSync(out+"input-moved.json",JSON.stringify(inp));
 const i=run(`proof 3 · input: seat ${a.plan.seats[seat]}'s key change at tick ${at+1} moved to tick ${at+2}`,A,{tape:one(out+"input-moved.json"),env:native});
 assert.equal(i.cause,"input");assert.equal(i.input?.tick,at+1);

 // 4. state: a client catches up from a snapshot at tick 120 that drops one runner field.
 const field=process.env.TD_DROP_FIELD??"reveal";
 const s=run(`proof 4 · state: catch-up at tick 120 from a snapshot without "${field}"`,A,{tape:one(base),env:shim(`snapshot-drop:${field}`),catchUp:120},true);
 assert.equal(s.cause,"state");assert(s.losses[0].fields.some(f=>f.path.endsWith("."+field)));
 // Control: an honest catch-up at the same tick does not split.
 const h=run("proof 4 control · honest catch-up at tick 120",A,{tape:one(base),env:native,catchUp:120},true);
 assert.equal(h.cause,"none");
}

// Every tape kind on this base, replayed here against its own recording: no split expected.
function roomTape(plan:Plan,limit:number){
 const people:Member[]=plan.seats.map(seat=>({seat,id:seat+1,engine:"V8",signature:signature()}));
 const room=new Lockstep(plan,people,people);
 for(let seq=0;seq<limit/3;seq++){
  for(const m of people)assert(room.input(m,seq,seq<10?[0,0,0]:seq%40<3?[1|8,1,1]:[1,1,1]));
  assert(room.advance());
  if((seq+1)*3%60===0)for(const m of people)if(room.seats.owes(m,(seq+1)*3))room.report(m,(seq+1)*3,room.tape.hashes.slice(-60));
 }
 return room.tape;
}
function kinds(){
 const gp3=roomTape(roomPlan(false,{seed:5308,seats:[0,1],limit:360},"fast"),360);
 writeFileSync(out+"room-row-gp-3.json",JSON.stringify(gp3));
 const rolling2=roomTape(roomPlan(true,{seed:5308,seats:[0,2],limit:rollingLimit},"fast"),rollingLimit);
 writeFileSync(out+"room-row-rolling-2.json.gz",gzipSync(JSON.stringify(rolling2)));
 const specs=[
  "checks/fixtures/prix.json.gz+checks/fixtures/prix-ticks.json.gz",
  "Finish.json+checks/fixtures/items-ticks.json.gz",
  "checks/fixtures/net-original-v1.json.gz","checks/fixtures/net-add1-v1.json.gz",
  "checks/fixtures/net-away-v2.json.gz","checks/out/net2/away.json",
  out+"room-row-gp-3.json","checks/out/rolling/four.json","checks/out/rolling/assisted.json",out+"room-row-rolling-2.json.gz",
  "proof/node.json","proof/all-node.json.gz#7","proof/driven-node.json","proof/driven-all-node.json.gz#7","proof/driver.json",
  "checks/fixtures/xl-chrome.gz","proof/xl-node.gz",
 ];
 const rows:{spec:string,kind:string,ticks:number,cause:string,replay:unknown,ms:number}[]=[];
 for(const spec of specs){
  const p=spec.split(/[+#]/)[0];
  if(!existsSync(p)){console.log("missing (run zsh checks/all.sh first):",p);rows.push({spec,kind:"missing",ticks:0,cause:"missing",replay:null,ms:0});continue}
  for(const tape of load(spec)){
   const t0=Date.now(),r:Report=doctor({tape,env:native},{tape,env:native},{live:true});
   rows.push({spec:tape.label,kind:tape.kind,ticks:tape.ticks,cause:r.cause,replay:r.replay.a??"reproduces",ms:Date.now()-t0});
   console.log(`${r.cause==="none"&&r.replay.a===undefined?"ok  ":"FAIL"}  ${tape.kind.padEnd(26)} ${String(tape.ticks).padStart(6)} ticks  ${tape.label}  ${((Date.now()-t0)/1000).toFixed(1)} s`);
   if(r.cause!=="none"||r.replay.a!==undefined)console.log(print(r,false));
  }
 }
 ledger.push({name:"kinds",rows});
 assert(rows.every(r=>r.cause==="none"&&r.replay==="reproduces"),"a tape kind did not replay clean");
}
const what=process.argv[2]??"all";
if(what==="all"||what==="kinds")kinds();
if(what==="all"||what==="proofs")proofs();
writeFileSync(out+`ledger-${what}.json.gz`,gzipSync(JSON.stringify(ledger)));
console.log(`\ntape-doctor-proofs ${what}: PASS`);
