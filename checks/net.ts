import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Grid} from "../net/race";
import {replay} from "../net/game";
import {engines,rules,version,lead,maxLead,compare,type Keys,type Tape,type Member} from "../net/protocol";
import {roomHub} from "../server/hub";
import {toyRooms,wakeRoom} from "./net-object";
import {Lockstep} from "../server/lockstep";
import {signature} from "../net/signature";
import {mixed} from "./net-mixed";
import {InputWindow} from "../net/input-window";

function timing(){
 const w=new InputWindow();
 let seq=0;
 function step(idle=0){
  const target=w.target({seq,keys:[],idle},2);
  return target-seq++;
 }
 for(const ms of [0,20,35,60,25]){
  w.roundTrip(ms);assert.equal(step(1),lead); // Another seat missed.
 }
 // Peak 140 ms is under three frames, but the spread needs a fourth.
 w.roundTrip(140);assert.equal(step(),4);
 w.roundTrip(550);
 for(let i=5;i<=8;i++)assert.equal(step(),i);
 assert.equal(step(),8);
 for(let i=0;i<5;i++)w.roundTrip(25);
 for(let n=8;n>3;n--){
  for(let i=0;i<19;i++)assert.equal(step(),n);
  assert.equal(step(),n-1);
 }
 assert.equal(step(4),3);assert.equal(step(4),4);
}

async function trial(corrupt:boolean){
 const drivers:Member[]=Array.from({length:8},(_,seat)=>({id:seat+1,seat,engine:engines[seat%3],signature:signature()}));
 const plan={version,rules,limit:240,seed:5308,seats:drivers.map(m=>m.seat)} as const;
 const room=new Lockstep(plan,drivers,drivers);
 const hub=await roomHub();
 const clients=drivers.map(m=>{
  const race=new Grid(plan),hashes:string[]=[];
  hub.attach("crew-"+m.id,frame=>{
   if(corrupt&&m.seat===5&&frame.seq===24)frame.keys[5][1]=2;
   hashes.push(...race.play(frame));
  });
  return hashes;
 });
 const queue:{m:Member,seq:number,due:number,keys:Keys}[]=[];
 let late=0,reordered=0,high=-1,idles=0;
 const watcher=new Grid(plan);
 assert(!room.input({...drivers[0],seat:-1},0,[1,1,1]));
 assert(!room.input(drivers[0],0,[32,1,1]));
 assert(!room.input(drivers[0],maxLead,[1,1,1]));
 for(let i=0;i<80&&!room.ended;i++){
  for(let seq=i?i+lead-1:0;seq<i+lead&&seq<80;seq++)for(const m of drivers){
   if(seq===8&&m.seat===4)continue;
   const jitter=(seq*43+m.seat*17)%114;
   queue.push({seq,m,due:(seq-lead+1)*50+(seq===17&&m.seat===3?190:jitter),keys:[1,1,m.seat===1?9:1]});
  }
  queue.sort((a,b)=>b.due-a.due);
  while(queue.length&&queue.at(-1)!.due<=(i+1)*50){
   const {seq,m,keys}=queue.pop()!;
   if(seq<high)reordered++;high=Math.max(high,seq);
   if(!room.input(m,seq,keys))late++;
   assert(!room.input(m,seq,[0,0,0]));
  }
  const frame=room.advance()!;
  if(frame.idle)idles++;
  await hub.publish(frame);
  if(i===19)watcher.restore(JSON.parse(JSON.stringify(room.race.snapshot())));
  if(i>=20)assert.deepEqual(watcher.play(frame),room.tape.hashes.slice(-3));
  if((i+1)%20===0)for(const m of drivers){
   assert(room.report(m,(i+1)*3,clients[m.seat].slice(-60)));
  }
 }
 assert(reordered>0);assert.equal(late,1);assert.equal(idles,2);
 assert.equal(room.tape.frames[8].idle,16);assert.equal(room.tape.frames[17].idle,8);
 assert.deepEqual(room.tape.frames[8].keys[4],[1,1,1]);assert.deepEqual(room.tape.frames[17].keys[3],[1,1,1]);
 assert.equal(replay(JSON.parse(JSON.stringify(room.tape))).fingerprint(),room.race.fingerprint());
 if(corrupt){
  assert.equal(room.tape.reason,"desync");assert.equal(room.tape.split!.tick,74);
  assert.deepEqual(room.tape.split!.groups[1].clients,[drivers[5]]);
  assert.equal(room.advance(),undefined);
 }else{
  assert.equal(room.tape.reason,"finish");
  for(const hashes of clients)assert.deepEqual(hashes,room.tape.hashes);
 }
 console.log({crews:8,ticks:room.seq*3,late,idles,reordered,reason:room.tape.reason,split:room.tape.split?.tick,final:room.tape.hashes.at(-1)});
}
async function main(){
 if(process.argv[2]){
  const tape:Tape=JSON.parse(readFileSync(process.argv[2],"utf8"));
  console.log("Node replay",tape.hashes.length,replay(tape).fingerprint());return;
 }
 const base=Array(60).fill("a"),other=base.slice();other[6]="b";
 const sig=signature();
 assert.equal(compare(0,base,new Map([[{id:1,seat:0,engine:"V8",signature:sig},other]]),sig)?.tick,7);
 timing();await trial(false);await trial(true);
 await wakeRoom();
 await wakeRoom(true);
 await toyRooms();
 mixed();
 // A quiet peer can't mask an observed mismatch, even on disconnect.
 const peers:Member[]=[0,1].map(seat=>({seat,id:seat+1,engine:"V8",signature:sig}));
 const partial=new Lockstep({version,rules,seed:5308,seats:[0,1],limit:180},peers,peers);
 for(let i=0;i<20;i++)partial.advance();
 const changed=partial.tape.hashes.slice();changed[11]="0".repeat(64);
 assert(partial.report(peers[0],60,changed));
 assert.equal(partial.advance(),undefined);
 partial.stop("disconnected");
 assert.equal(partial.tape.split?.tick,12);
 assert.deepEqual(partial.tape.unreported,[peers[1]]);
}
main().catch(e=>{console.error(e);process.exitCode=1});
