// A real-time sprint plus a late spectator. Defaults to local workerd.
import {writeFileSync,mkdirSync,readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {Grid,prepareGrid} from "../net/race";
import {createGame,type RoomGame,replay,catchUp} from "../net/game";
import {perturb} from "../net/perturb";
import {signature} from "../net/signature";
import {lead,roomVersion,pacedRollingVersion,pacedVersion,type Tape} from "../net/protocol";
const WS=require("../../../moves-answer/node_modules/ws");
const args=process.argv.slice(2),index=args.indexOf("--origin");
const target=new URL(index<0?"http://127.0.0.1:8791":args[index+1]);
assert(["http:","https:"].includes(target.protocol)&&target.href===target.origin+"/","Expected a bare HTTP(S) origin");
const origin=target.origin;
const began=performance.now();
const log=(...data:unknown[])=>console.log(Math.round(performance.now()-began)+"ms",...data);
const sockets=new Set<InstanceType<typeof WS>>();
let stopped=false;
const timers=new Set<ReturnType<typeof setTimeout>>();
function later(fn:()=>void,delay:number){
 const timer=setTimeout(()=>{timers.delete(timer);fn()},delay);
 timers.add(timer);return timer;
}
function cancel(timer:ReturnType<typeof setTimeout>){clearTimeout(timer);timers.delete(timer)}
async function readTape(room:string){
 const response=await fetch(origin+room+"/tape",{headers:{Authorization:"Bearer "+tickets.host},signal:AbortSignal.timeout(5000),redirect:"error"});
 if(!response.ok)throw Error("Tape HTTP "+response.status);
 return await response.json() as Tape;
}
let path:string,tickets:{host:string,seat:string,spectator:string};
const runs:Promise<void>[]=[];
let nextId=0;
const ready=new Set<string>();
let startHost:(()=>void)|undefined;
function maybeStart(){
 if(!startHost||args.includes("--probe")&&ready.size<2)return;
 const start=startHost;startHost=undefined;
 log("requesting start");start();
}
let failRun:(error:unknown)=>void;
const failure=new Promise<never>((_,reject)=>{failRun=reject});
function track(run:Promise<void>){runs.push(run);run.catch(failRun)}
const mixed=process.argv.includes("--mixed");
const rolling=process.argv.includes("--rolling");
const away=rolling||process.argv.includes("--away");
const output=rolling?"checks/out/rolling":"checks/out/net2";
const savedPath=output+(index<0?"/sprint.json":"/origin-sprint.json");
type Grant={id:number,seat:number,token:string};
function join(watch=false,inject=false,grant?:Grant){
 return new Promise<void>((resolve,reject)=>{
  const fault=perturb(1,true);
  const sig=inject?fault.run(signature):signature();
  const label=(watch?"watch":grant?"resume":"driver")+"-"+(++nextId);
  const ticket=watch?tickets.spectator:(grant?grant.seat===0:nextId===1)?tickets.host:tickets.seat;
  const ws=new WS(origin.replace(/^http/,"ws")+path+"?sig="+sig+"&v="+roomVersion+(grant?"&resume=1":""),{origin,headers:{Authorization:"Bearer "+ticket},perMessageDeflate:!args.includes("--no-compression")});
  sockets.add(ws);
  let expected=false,last="connect",deadline:ReturnType<typeof setTimeout>;
  function progress(stage:string,ms=8000,print=true){
   last=stage;cancel(deadline);
   if(print)log(label,stage);
   deadline=later(()=>reject(Error(label+" stalled after "+last+" for "+ms+"ms")),ms);
  }
  function close(){expected=true;cancel(deadline);ws.close()}
  progress("connect",15000);
  ws.on("close",(code:number,reason:Buffer)=>{
   sockets.delete(ws);
   if(!expected)reject(Error(label+" unexpected close "+code+" "+reason.toString()+" after "+last));
  });
  const send=(obj:unknown)=>ws.send(JSON.stringify(obj));
  // Optional diagnostic. A pong is never evidence of frame progress.
  let pingAt=0;
  function probe(){
   if(expected||stopped||ws.readyState!==WS.OPEN||race||watch||grant)return;
   if(!pingAt){pingAt=performance.now();send({type:"ping"})}
   later(probe,1000);
  }
  if(args.includes("--probe"))ws.on("open",probe);
  const input=(seq:number)=>send({type:"input",seq,keys:[1,1,1]});
  let race:RoomGame,seat:number,start=0,repairs=0,first=0,identity:Grant;
  class Glitch extends Grid{
   override step(input=0){
    if(this.tick===73)fault.run(()=>super.step(input));else super.step(input);
   }
  }
  const hashes:string[]=[];
  let heard=false;
  ws.on("error",(err:Error)=>reject(Error(label+" after "+last+": "+err.message)));
  ws.on("message",(raw:Buffer)=>{
   if(expected||stopped)return;
   try{receive(raw)}catch(error){reject(error)}
  });
  function receive(raw:Buffer){
   const msg=JSON.parse(raw.toString());
   if(args.includes("--radio")&&msg.type==="radio"){
    assert.deepEqual(msg,{type:"radio",station:"chump-fm",track:"test-clean",startTick:0});
    heard=true;log(label,"received host radio");
   }
   if(msg.type==="probe"||msg.type==="pong")send({type:"echo",at:msg.at});
   if(msg.type==="pong"){
    log(label,"pong after",Math.round(performance.now()-pingAt),"ms");pingAt=0;
    ready.add(label);maybeStart();
   }
   if(msg.type==="lobby"||msg.type==="identify")progress(msg.type,35000);
   if(msg.type==="identify")send({type:"resume",...grant});
   assert.notEqual(msg.type,"refused");
   if(msg.type==="lobby"&&msg.members.length===2&&msg.host===msg.self.id){
    startHost=()=>send({type:"start",format:rolling?"rolling":"sprint"});maybeStart();
   }
   if(msg.type==="start"){
    const received=performance.now();
    progress("start seat="+msg.self.seat+" seq="+msg.seq,12000);
    assert.equal(msg.plan.version,rolling?pacedRollingVersion:pacedVersion);
    race=inject?new Glitch(msg.plan):createGame(msg.plan);seat=msg.self.seat;
    if(args.includes("--radio")&&!watch&&!grant)
     send({type:"radio",station:"chump-fm",track:seat===0?"test-clean":"ignored",startTick:10000});
    log(label,"game ready in",Math.round(performance.now()-received),"ms");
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
     const prime=()=>{for(let i=0;i<lead;i++)input(i)};
     if(args.includes("--slow-start")&&seat===1){
      ws.pause();log(label,"delaying initial input 3500ms");
      later(()=>{prime();ws.resume()},3500);
     }else prime();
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
    progress("frame "+frame.seq+" idle="+frame.idle,8000,frame.seq<3||frame.seq%100===0);
    if(args.includes("--slow-start")&&frame.seq===0)assert.equal(frame.idle,0);
    hashes.push(...race.play(frame));
    if(seat===0&&frame.seq===75)track(join(true));
    if(watch)return;
    if(away&&!grant&&seat===1&&frame.seq===99){
     close();later(()=>join(false,false,identity).then(resolve,reject),3850);return;
    }
    if((frame.seq+lead)*3<race.plan.limit)input(frame.seq+lead);
    if(race.tick%60===0&&race.tick>first*3)send({type:"hash",end:race.tick,hashes:hashes.slice(-60)});
   }
   if(msg.type==="end"){
    if(args.includes("--radio"))assert(heard,"Missing radio on "+label);
    if(seat===0&&away){
     assert.equal(msg.counters[1].takeovers,1);assert.equal(msg.counters[1].handbacks,1);
     assert(Number.isFinite(msg.counters[0].rttMs));
    }else if(seat!==0)assert.equal(msg.counters,undefined);
    log(label,"end",msg.reason);assert.equal(msg.reason,"finish");close();
    readTape(path).then(tape=>{
     if(args.includes("--radio"))assert(!JSON.stringify(tape).includes("test-clean"));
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
       mkdirSync(output,{recursive:true});
       writeFileSync(savedPath,JSON.stringify({origin,path,tape,...(index<0?{host:tickets.host}:{})}),{mode:0o600});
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
  }
 });
}
async function main(){
 if(args.includes("--slow-start"))assert.equal(target.hostname,"127.0.0.1","Local regression only");
 if(args.includes("--cold")){
  assert(index<0,"Cold restart is isolated to local workerd");
  require("node:child_process").execFileSync(process.execPath,["checks/net-cold.mjs"],{stdio:"inherit"});
  return;
 }
 if(process.argv.includes("--cold-read")){
  const saved=JSON.parse(readFileSync(savedPath,"utf8"));
  assert.match(saved.path,/^\/room\/[a-f0-9]{32}$/);
  assert.equal(saved.origin??"http://127.0.0.1:8791",origin);
  tickets={host:saved.host,seat:"",spectator:""};
  const cold=await readTape(saved.path);
  assert.deepEqual(cold,saved.tape);
  console.log("Cold read identical",cold.hashes.length,cold.transfers,replay(cold).fingerprint());
  return;
 }
 if(!rolling&&!args.includes("--cold-grid")){
  prepareGrid();log("GP grid prepared before connecting");
 }
 log("origin",origin);
 later(()=>failRun(Error("Room timeout")),rolling?430000:85000);
 const response=await fetch(origin+"/api/rooms",{method:"POST"});
 assert.equal(response.status,200);const created=await response.json();
 tickets=created;path="/room/"+created.room;
 track(join());track(join(false,mixed));
 try{
  await Promise.race([failure,Promise.all(runs)]);
  await Promise.race([failure,Promise.all(runs)]);
 }catch(error){
  console.error(error);
  try{
   const tape=await readTape(path);
   log("durable progress",{frames:tape.frames.length,reason:tape.reason,transfers:tape.transfers?.slice(-8)});
  }catch(err){console.error("Could not read durable progress",String(err))}
  process.exitCode=1;
 }finally{
  stopped=true;
  for(const timer of timers)cancel(timer);
  for(const socket of sockets)socket.terminate();
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
