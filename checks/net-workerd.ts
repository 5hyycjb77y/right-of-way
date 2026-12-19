// A real-time sprint plus a late spectator. Local workerd only.
import {writeFileSync,mkdirSync,readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {Grid} from "../net/race";
import {createGame,type RoomGame,replay,catchUp} from "../net/game";
import {perturb} from "../net/perturb";
import {signature} from "../net/signature";
import {lead,roomVersion,rollingVersion,version,type Tape} from "../net/protocol";
const WS=require("../../../moves-answer/node_modules/ws");
const origin="http://127.0.0.1:8791";
const path="/room/"+crypto.randomUUID().replaceAll("-","");
const runs:Promise<void>[]=[];
const mixed=process.argv.includes("--mixed");
const rolling=process.argv.includes("--rolling");
const away=rolling||process.argv.includes("--away");
const savedPath=rolling?"checks/out/rolling/sprint.json":"checks/out/net2/sprint.json";
type Grant={id:number,seat:number,token:string};
function join(watch=false,inject=false,grant?:Grant){
 return new Promise<void>((resolve,reject)=>{
  const fault=perturb(1,true);
  const sig=inject?fault.run(signature):signature();
  const ws=new WS(origin.replace("http","ws")+path+"?sig="+sig+"&v="+roomVersion+(grant?"&resume=1":""),{origin});
  const send=(obj:unknown)=>ws.send(JSON.stringify(obj));
  const input=(seq:number)=>send({type:"input",seq,keys:[1,1,1]});
  let race:RoomGame,seat:number,start=0,repairs=0,first=0,identity:Grant;
  class Glitch extends Grid{
   override step(input=0){
    if(this.tick===73)fault.run(()=>super.step(input));else super.step(input);
   }
  }
  const hashes:string[]=[];
  ws.on("error",reject);
  ws.on("message",(raw:Buffer)=>{
   const msg=JSON.parse(raw.toString());
   if(msg.type==="identify")send({type:"resume",...grant});
   assert.notEqual(msg.type,"refused");
   if(msg.type==="lobby"&&msg.members.length===2&&msg.host===msg.self.id)send({type:"start",format:rolling?"rolling":"sprint"});
   if(msg.type==="start"){
    assert.equal(msg.plan.version,rolling?rollingVersion:version);
    race=inject?new Glitch(msg.plan):createGame(msg.plan);seat=msg.self.seat;
    if(grant){
     assert.equal(msg.self.id,grant.id);assert.equal(seat,grant.seat);
     const result=catchUp(race,msg);assert(result.matched);
     hashes.push(...result.suffix);start=msg.snapshot.tick;first=msg.at;
     assert.equal(first,msg.seq+lead-1);input(first);
     console.log("Rejoined",seat,msg.snapshot.tick,"+",msg.frames.length,"frames, handback tick",first*3+1);
    }else if(watch){
     assert.equal(seat,-1);assert(msg.snapshot.tick>0);
     race.restore(msg.snapshot);
     for(const f of msg.frames)race.play(f);
     assert.equal(race.fingerprint(),msg.hash);start=race.tick;
     console.log("Spectator",msg.snapshot.tick,"+",msg.frames.length,"frames to",start);
    }else{
     assert(msg.token);identity={id:msg.self.id,seat,token:msg.token};
     for(let i=0;i<lead;i++)input(i);
    }
   }
   if(msg.type==="resync"){
    assert(inject);assert.equal(msg.rule.tick,74);assert.equal(msg.rule.snapshotTick,120);
    assert.equal(msg.rule.signature,sig);assert.equal(msg.rule.seat,seat);
    const {matched,suffix}=catchUp(race,msg);assert(matched);
    hashes.splice(hashes.length-suffix.length,suffix.length,...suffix);repairs++;
    send({type:"confirm",tick:msg.rule.confirmTick,hash:race.fingerprint()});
   }
   if(msg.type==="frame"){
    const {frame}=msg;
    hashes.push(...race.play(frame));
    if(seat===0&&frame.seq===75)runs.push(join(true));
    if(watch)return;
    if(away&&!grant&&seat===1&&frame.seq===99){
     ws.close();setTimeout(()=>join(false,false,identity).then(resolve,reject),3850);return;
    }
    if((frame.seq+lead)*3<race.plan.limit)input(frame.seq+lead);
    if(race.tick%60===0&&race.tick>first*3)send({type:"hash",end:race.tick,hashes:hashes.slice(-60)});
   }
   if(msg.type==="end"){
    assert.equal(msg.reason,"finish");ws.close();
    fetch(origin+path+"/tape").then(res=>res.json() as Promise<Tape>).then(tape=>{
     if(rolling)assert(race.done);else assert.equal(tape.hashes.length,1800);assert.equal(tape.log.length,3);
     assert.equal(repairs,Number(inject));assert.equal(tape.resyncs?.length,Number(mixed));
     if(away){
      assert(msg.assisted&&tape.assisted);assert.deepEqual(tape.awayTicks,msg.awayTicks);
      const [out,back]=tape.transfers!;
      assert.equal(tape.transfers!.length,2);assert(out.rule==="takeover"&&out.reason==="close");
      assert.equal(back.rule,"handback");assert.equal(back.id,out.id);assert.equal(back.seat,1);
      assert.equal(tape.awayTicks![1],back.tick-out.tick);
      if(grant){assert.equal(back.tick,first*3+1);assert(!JSON.stringify(tape).includes(grant.token))}
      if(seat===0){
       mkdirSync(rolling?"checks/out/rolling":"checks/out/net2",{recursive:true});
       writeFileSync(savedPath,JSON.stringify({path,tape}));
       console.log(tape.transfers,"away ticks",tape.awayTicks);
      }
     }
     if(inject){
      assert.equal(tape.resyncs![0].outcome,"confirmed");
      assert.equal(hashes.findIndex((h,i)=>h!==tape.hashes[i]),73);
      assert.deepEqual(hashes.slice(120),tape.hashes.slice(120));
      console.log("Recovered",tape.resyncs);
     }else assert.deepEqual(hashes,tape.hashes.slice(start));
     if(seat===0){
      assert.equal(replay(tape).fingerprint(),race.fingerprint());
      console.log(tape.hashes.length,"ticks × 2, Node replay",race.fingerprint(),"idle frames",tape.frames.filter(f=>f.idle).length);
     }
     resolve();
    }).catch(reject);
   }
  });
 });
}
async function main(){
 if(process.argv.includes("--cold")){
  const saved=JSON.parse(readFileSync(savedPath,"utf8"));
  assert.match(saved.path,/^\/room\/[a-f0-9]{32}$/);
  const cold=await (await fetch(origin+saved.path+"/tape")).json() as Tape;
  assert.deepEqual(cold,saved.tape);
  console.log("Cold read identical",cold.hashes.length,cold.transfers,replay(cold).fingerprint());
  return;
 }
 const timeout=setTimeout(()=>{throw Error("Local sprint timeout")},rolling?430000:50000);
 runs.push(join(),join(false,mixed));
 await Promise.all(runs);await Promise.all(runs);clearTimeout(timeout);
}
main().catch(e=>{console.error(e);process.exitCode=1});
