// Boundary and generated input checks against the room's actual parser.
import assert from "node:assert/strict";
import {MatchRoom} from "../server/worker";
import {signature} from "../net/signature";

function fixture(n=1,watch=0){
 const sockets=Array.from({length:n},(_,i)=>{
  const member={id:i+1,seat:i<watch?-1:i-watch,signature:signature(),engine:"V8"};
  const peer={member,since:Date.now(),count:0};
  return {deserializeAttachment:()=>peer,closed:0,sends:0,close(code:number){this.closed=code},send(){this.sends++}};
 });
 const room=new MatchRoom({getWebSockets:()=>sockets,storage:{sql:{exec:()=>({toArray:()=>[]})}}} as unknown as DurableObjectState);
 return {room,sockets,message:(raw:string|ArrayBuffer,i=0)=>room.webSocketMessage(sockets[i] as unknown as WebSocket,raw)};
}
async function check(){
 for(const value of ["", "null","[]","1","{}","{",new ArrayBuffer(1),JSON.stringify({type:"ping",x:"é".repeat(2304)})]){
  const f=fixture();await f.message(value);assert.equal(f.sockets[0].closed,1008);assert.equal(f.sockets[0].sends,0);
 }
 for(let i=0;i<512;i++){
  const f=fixture();
  await f.message(JSON.stringify({type:[null,{},[i],i,false,"unknown-"+i][i%6]}));
  assert.equal(f.sockets[0].closed,1008);assert.equal(f.sockets[0].sends,0);
 }
 const f=fixture(2),ping='{"type":"ping"}';
 await f.message(ping.padEnd(4608));
 for(let i=1;i<48;i++)await f.message(ping);
 assert.equal(f.sockets[0].sends,48);assert.equal(f.sockets[0].closed,0);
 await f.message(ping);assert.equal(f.sockets[0].closed,1008);
 await f.message(ping,1);assert.equal(f.sockets[1].sends,1);
 const over=fixture();await over.message(ping.padEnd(4609));assert.equal(over.sockets[0].closed,1008);
 const query=new Request("http://localhost/room/example?watch=1&sig="+signature());
 assert.equal((await fixture(16,16).room.fetch(query)).status,409);
 assert.equal((await fixture(24,16).room.fetch(new Request("http://localhost/room/example?resume=1"))).status,409);
 console.log("Room guards passed. 512 generated type cases, byte boundaries, independent rates and capacity.");
}
check().catch(e=>{console.error(e);process.exitCode=1});
