// Exercise the shipping browser transport in Node, without rendering or DOM
// timing. This is a separate recovery check. The strict --away gate still
// rejects every unexpected close, including a startup takeover.
import assert from "node:assert/strict";
import {connectRoom} from "../net/client";
import {prepareGrid} from "../net/race";
import {replay} from "../net/game";
import type {Tape} from "../net/protocol";
const WS=require("../../../moves-answer/node_modules/ws");
const index=process.argv.indexOf("--origin");
const url=new URL(index<0?"http://127.0.0.1:8791":process.argv[index+1]);
assert(["https:","http:"].includes(url.protocol)&&url.href===url.origin+"/");
let code:string;
const start=performance.now();
const log=(...data:unknown[])=>console.log(Math.round(performance.now()-start)+"ms",...data);
const sockets=new Set<InstanceType<typeof WS>>();
Object.assign(globalThis,{
 location:url,window:new EventTarget(),document:Object.assign(new EventTarget(),{hidden:false}),
 WebSocket:class extends WS{
  constructor(address:URL,protocols:string[]){
   super(address,protocols,{origin:url.origin});
   sockets.add(this);
   this.on("error",(e:Error)=>log("connection error",e.message));
   this.on("close",(code:number)=>{sockets.delete(this);log("socket closed",code)});
  }
 }
});
function driver(ticket:string){
 return new Promise<ReturnType<ReturnType<typeof connectRoom>["stats"]>>((resolve,reject)=>{
  const client=connectRoom(code,ticket,()=>1,{
   lobby(info){
    if(info.members.length===2&&info.self.id===info.host)client.start("sprint","fast");
   },
   start(me,game){log("seat",me.seat,"start at tick",game.tick)},
   frame(seat){
    const {tick}=client.stats();
    if(tick%300===0)log("seat",seat,"tick",tick);
   },
   end(result){
    if(result.reason!=="finish")return reject(Error(result.reason));
    resolve(client.stats());
   }
  });
 });
}
async function main(){
 prepareGrid();
 const room=await (await fetch(url.origin+"/api/rooms",{method:"POST"})).json();
 code=room.room;
 const clients=await Promise.all([driver(room.host),driver(room.seat)]);
 const response=await fetch(url.origin+"/room/"+code+"/tape",{headers:{Authorization:"Bearer "+room.host},signal:AbortSignal.timeout(5000),redirect:"error"});
 assert.equal(response.status,200);
 const tape=await response.json() as Tape;
 log("transfers",tape.transfers,"away ticks",tape.awayTicks);
 assert.equal(tape.reason,"finish");assert.equal(tape.hashes.length,1800);
 assert.equal(tape.log.length,2);assert.deepEqual(tape.resyncs,[]);
 assert.deepEqual(clients.map(c=>c.seat).sort(),[0,1]);
 for(const c of clients){
  assert.equal(c.tick,1800);
  assert.deepEqual(c.hashes.slice(-60),tape.hashes.slice(-60));
  assert.equal(tape.frames.at(-1)!.idle&(1<<c.seat),0);
  const last=tape.transfers?.filter(t=>t.seat===c.seat).at(-1);
  if(last)assert.equal(last.rule,"handback");
  log("seat",c.seat,"idles",c.idles,"initial ping ms",Math.round(c.rtt));
 }
 assert.equal(replay(tape).fingerprint(),tape.hashes.at(-1));
 log("Both drivers finished 1800 ticks, final windows and full replay matched");
}
const timeout=setTimeout(()=>{console.error("Demo timeout");process.exit(1)},85000);
main().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{
 clearTimeout(timeout);
 for(const socket of sockets)socket.terminate();
});
