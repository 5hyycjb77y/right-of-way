import assert from "node:assert/strict";
import {createGame,catchUp,replay} from "../net/game";
import {xlPlan,validatePlan,type Member,type Keys,type Plan} from "../net/protocol";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";
import {XLRoom} from "../works-xl/room";
import {digest} from "../spine/history";

const wire=<T>(data:T):T=>JSON.parse(JSON.stringify(data));
const plan=xlPlan(5308,[4,1]);
for(const change of [{seats:[0]},{seats:[2,2]},{seats:[0,8]},{seats:[1.5,0]},{seed:-1},{limit:600},{rules:{}}])
 assert.throws(()=>validatePlan({...plan,...change} as Plan));
const members:Member[]=plan.seats.map((seat,id)=>({seat,id,signature:signature(),engine:"V8"}));
const make=()=>new Lockstep(plan,members,members);
let room=make();
const peers=members.map(()=>new XLRoom(plan));
const hashes=peers.map(()=>[] as string[]);
const grant=room.seats.issue(members[0])!;
let at=0;
assert.throws(()=>peers[0].play({seq:0,keys:[[32,0,0],[0,0,0]],idle:0}));
assert.throws(()=>new XLRoom(xlPlan(5309,[4,1])).restore(peers[0].snapshot()));
assert(!room.input(members[0],8,[1,1,1]));
let late:XLRoom|undefined;
for(let seq=0;seq<480;seq++){
 if(seq===48){
  assert(room.seats.isAway(members[0]));
  const resume=room.resume(0,4,grant,members[0].signature)!;
  assert(resume);at=resume.at;
 }
 for(const [j,m] of members.entries()){
  if(!j&&seq>=10&&(!at||seq<at))continue;
  const key:Keys=j?[5,5,5]:[9,9,9];
  assert(room.input(m,seq,key));
 }
 const frame=room.advance()!;
 assert(frame);
 if(seq===10)assert.deepEqual(frame.keys[0],[9,9,9]);
 if(seq===14)assert.deepEqual(frame.keys[0],[0,0,0]);
 if(seq===42)assert.deepEqual(frame.keys[0],[1,1,1]);
 if(seq===at&&at)assert.deepEqual(frame.keys[0],[9,9,9]);
 for(let j=0;j<2;j++){
  const peer=peers[j],got=peer.play(wire(frame));
  assert.deepEqual(got,room.tape.hashes.slice(-3));hashes[j].push(...got);
  if(peer.tick%60===0&&room.seats.owes(members[j],peer.tick))assert(room.report(members[j],peer.tick,hashes[j].slice(-60)));
 }
 if(late)assert.deepEqual(late.play(wire(frame)),room.tape.hashes.slice(-3));
 if(seq===124){
  late=new XLRoom(plan);
  const restored=new XLRoom(plan);
  for(const f of room.tape.frames.slice(0,120))restored.play(f);
  const snapshot=wire(restored.snapshot());
  const suffix=wire(room.tape.frames.slice(120));
  assert(catchUp(late,{snapshot,frames:suffix,hash:room.race.fingerprint()}).matched);
  const copy=make();
  copy.restore(wire(room.tape),wire(room.checkpoint()),snapshot,120);
  assert.equal(copy.race.fingerprint(),room.race.fingerprint());room=copy;
 }
}
assert.equal(room.tape.transfers[0].rule,"takeover");
assert.equal(room.tape.transfers[1].rule,"handback");
assert.equal(room.race.fingerprint(),digest(room.race.snapshot()));
assert.equal(replay(wire(room.tape)).fingerprint(),room.race.fingerprint());
assert.equal(peers[0].heat.drivers.length,8);
assert(peers[0].heat.drivers.every(c=>c.s>0));
assert(peers[0].heat.drivers[4].side<0&&peers[0].heat.drivers[1].side>0);
assert(createGame(plan) instanceof XLRoom);
console.log("XL two drivers and six bots, 1440 tick hashes, hold, silence, handback, watcher, checkpoint wake and replay passed.");
