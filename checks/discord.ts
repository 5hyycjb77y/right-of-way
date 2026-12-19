import assert from "node:assert/strict";
import {app,fixture,instance,origin,user} from "./discord-fixture";
import {roomVersion} from "../net/protocol";
import {signature} from "../net/signature";
import {verify} from "../server/tickets";
import {secretFor} from "../server/admission";

async function check(){
 const {env,rig,keys,request,route}=fixture();
 env.DISCORD_CLIENT_ID="";
 assert.equal((await request("1")).status,404);env.DISCORD_CLIENT_ID=app;
 for(const other of ["https://yard.test",origin+".invalid","https://999.discordsays.com","null"])
  assert.equal((await request("1",instance,other)).status,403);
 assert.equal((await route("/api/rooms",{method:"POST",headers:{Origin:origin}})).status,403);
 assert.equal((await request("1","../bad")).status,400);
 assert.equal((await request("broad")).status,403);
 const limited=await request("limited");assert.equal(limited.status,429);assert.equal(limited.headers.get("Retry-After"),"2");
 assert.equal((await request("1","gone")).status,404);
 assert.equal((await request("17")).status,403);
 assert.equal(rig.budget().daily,0);
 const admit=async(i:number)=>{
  const res=await request(String(i));assert.equal(res.status,200);assert.equal(res.headers.get("Cache-Control"),"no-store");
  return await res.json() as {room:string,ticket:string};
 };
 const ws=(room:string,ticket:string,from=origin)=>route("/room/"+room+"?v="+roomVersion+"&sig="+signature(),
  {headers:{Origin:from,Upgrade:"websocket","Sec-WebSocket-Protocol":"row.v1,row.auth."+ticket}});
 const a=await admit(1),firstKey=keys.at(-1);
 assert(!JSON.stringify(a).includes(user(1)));assert(!keys.includes(user(1)));
 const claims=await verify(secretFor(env)!,a.ticket,a.room);
 assert(claims?.discord);assert(!JSON.stringify(claims).includes(user(1)));
 assert.equal((await ws(a.room,a.ticket,"https://yard.test")).status,403);
 const slot=rig.room(a.room);
 for(let i=1;i<=9;i++){
  const b=await admit(i);assert.equal(a.room,b.room);
  assert.equal(keys.at(-1)===firstKey,i===1);
  assert.equal((await ws(b.room,b.ticket)).status,101);
  const lobby=slot.sockets.at(-1)!.messages.find(x=>x.type==="lobby")!;
  assert.equal(lobby.self!.seat,i===9?-1:i-1);assert.equal(lobby.host,1);
  assert.equal(Reflect.get(lobby,"names")[1],"Crane <Ace>");
 }
 assert.equal((await ws(a.room,(await admit(1)).ticket)).status,409);
 assert.deepEqual(rig.budget(),{daily:1,live:1});
 env.ROOMS_LIVE="1";assert.equal((await request("2","another")).status,429);
 const auth={Origin:origin,Authorization:"Bearer "+a.ticket};
 assert.equal((await route("/api/rooms/"+a.room+"/invite",{method:"POST",headers:auth})).status,403);
 const dump=()=>JSON.stringify([slot.db.prepare("SELECT * FROM recovery").all(),slot.sockets.map(s=>s.attachment),[...rig.stores]]);
 for(const value of ["Crane",user(1),instance])assert(!dump().includes(value));
 slot.obj.webSocketClose(slot.sockets[0] as unknown as WebSocket);
 const now=Date.now;Date.now=()=>now()+16000;
 try{await slot.obj.alarm();assert.equal(slot.sockets[1].messages.at(-1)?.host,2)}finally{Date.now=now}
 const agent=await route("/api/rooms/"+a.room+"/agent-pass",{method:"POST",headers:{Origin:origin,Authorization:"Bearer "+(await admit(2)).ticket}});
 assert.equal(agent.status,409); // ninth driver has already filled the vacancy
 slot.obj.webSocketClose(slot.sockets[3] as unknown as WebSocket);
 const pass=await route("/api/rooms/"+a.room+"/agent-pass",{method:"POST",headers:{Origin:origin,Authorization:"Bearer "+(await admit(2)).ticket}});
 assert.equal(pass.status,200);
 assert.equal((await ws(a.room,(await pass.json() as {pass:string}).pass,"https://yard.test")).status,101);
 const agentWire=JSON.stringify(slot.sockets.at(-1)!.messages);
 assert(!agentWire.includes("names")&&!agentWire.includes("Pilot")&&!agentWire.includes("Crane"));
 assert(!dump().includes("Pilot"));
 console.log("Discord admission, scope, cooldown, origins, budget, ordered seats, standby, handoff and agent privacy passed");
}
check().catch(e=>{console.error(e);process.exitCode=1});
