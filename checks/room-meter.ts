// Test-only Worker entry. Drive exactly one minute through MatchRoom's real
// parser, lockstep, SQL and report path without waiting for wall-clock ticks.
import {MatchRoom} from "../server/worker";
import {signature} from "../net/signature";

export class Meter{
 constructor(private ctx:DurableObjectState){}
 async fetch(req:Request){
  let rows=0;
  const sql={exec:(query:string,...args:any[])=>{
   const cursor=this.ctx.storage.sql.exec(query,...args);
   rows+=cursor.rowsWritten;return cursor;
  }};
  const peers=[0,1].map(seat=>{
   let data:any={member:{id:seat+1,seat,signature:signature(),engine:"V8"},since:0,count:0};
   return {deserializeAttachment:()=>data,serializeAttachment:(v:any)=>{data=structuredClone(v)},send(){},close(){}};
  });
  let ready:Promise<void>|undefined;
  const ctx={storage:{sql,sync:()=>this.ctx.storage.sync()},getWebSockets:()=>peers,
   blockConcurrencyWhile:(fn:()=>Promise<void>)=>ready=fn()};
  const make=()=>{const room:any=new MatchRoom(ctx as any);room.schedule=()=>{};return room};
  let room=make();
  const wire=(i:number,msg:any)=>{
   // The virtual clock advances 20 frames per second.
   if(msg.seq%20===0)room.peers.get(peers[i]).count=0;
   return room.webSocketMessage(peers[i],JSON.stringify(msg));
  };
  const format=new URL(req.url).searchParams.get("format");
  await wire(0,{type:"start",format,bots:"fast"});
  const frames=1200;
  for(let seq=0;seq<frames;seq++){
   for(let i=0;i<2;i++)await wire(i,{type:"input",seq,keys:[1,1,1]});
   if(seq===0)rows=0;
   await room.pulse(Date.now());
   if(seq%20===19)for(let i=0;i<2;i++)await wire(i,{type:"hash",end:(seq+1)*3,hashes:room.match.tape.hashes.slice(-60)});
   if(room.finish)throw Error("meter ended early");
  }
  const written=rows;
  // Exercise wake in the middle of a chunk with pending inputs, then read back.
  for(let seq=frames;seq<frames+7;seq++){
   for(let i=0;i<2;i++)await wire(i,{type:"input",seq,keys:[1,1,1]});
   await room.pulse(Date.now());
  }
  const before=room.match.tape.hashes;
  room=make();await ready;
  const after=room.readTape();
  if(room.finish||after.hashes.length!==3621||JSON.stringify(before)!==JSON.stringify(after.hashes))throw Error("meter wake differs");
  return Response.json({format,frames,rows:written,recovered:after.hashes.length});
 }
}
export default {fetch(req:Request,env:any){return env.METER.get(env.METER.newUniqueId()).fetch(req)}};
