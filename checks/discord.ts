import assert from "node:assert/strict";
import {summary} from "../discord/readings";
import {app,fixture,instance,origin,user} from "./discord-fixture";
import {roomVersion} from "../net/protocol";
import {signature} from "../net/signature";
import {verify} from "../server/tickets";
import {secretFor} from "../server/admission";

async function check(){
 // Treat every variable field as hostile, including arbitrary directive names.
 const marker="Crane https://secret.invalid/123456789012345678?token=hidden Authorization: Bearer private";
 const bad=marker as unknown as number;
 const text=summary({ready:true,ticketStatus:bad,negotiated:false,thermal:bad,proxies:bad,
  csp:new Map([[marker,5],["connect-src",2],["default-src",bad]]),frame:[bad,353],insets:[0,18,bad,22]});
 assert(!/Crane|https|secret|token|Authorization|Bearer|123456|hidden|private/.test(text));
 assert(text.includes("other 5, connect-src 2, default-src 1")&&text.includes("Protocol no"));
 console.log("Diagnostic output contains only fixed categories and bounded values");
 const {env,rig,keys,request,route,wake}=fixture();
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
  return await res.json() as {room:string,ticket:string,name:string,proof:string};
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
 const second=await admit(2),third=await admit(3);
 const announce=(driver:typeof a,ip:string,from=origin)=>route("/api/discord/announce",{method:"POST",
  headers:{Origin:from,Authorization:"Bearer "+driver.ticket,"Content-Type":"application/json","CF-Connecting-IP":ip},
  body:JSON.stringify({room:driver.room,name:driver.name,proof:driver.proof})});
 const ip="192.0.2.13";
 wake(slot);
 const latest=()=>slot.sockets[0].messages.filter(m=>m.type==="lobby").at(-1)! as {names:Record<number,string>,proxyCount?:number};
 await slot.obj.webSocketMessage(slot.sockets[0] as unknown as WebSocket,JSON.stringify({type:"format",format:"demo"}));
 assert.deepEqual(latest().names,{});
 assert.equal((await announce({...a,name:"Impostor"},ip)).status,403);
 assert.equal((await announce({...a,ticket:second.ticket},ip)).status,403);
 assert.equal((await announce(a,ip,"https://yard.test")).status,403);
 assert.deepEqual(latest().names,{});
 for(const driver of [a,second])assert.equal((await announce(driver,ip)).status,204);
 assert.equal(latest().proxyCount,1);
 assert.equal((await announce(third,"192.0.2.19")).status,204);
 assert.equal(latest().proxyCount,2);
 assert.equal(latest().names[1],"Crane <Ace>");
 const length=slot.sockets[0].messages.length;
 assert.equal((await announce(a,ip)).status,204);assert.equal(slot.sockets[0].messages.length,length);
 for(const value of [ip,a.proof,"Crane",user(1),instance])assert(!dump().includes(value));
 for(const value of [ip,a.proof,user(1),instance])assert(!JSON.stringify(latest()).includes(value));
 console.log("Cold wake restored verified names, rejected substitutions, counted distinct proxies and kept recovery private");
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
 assert(!agentWire.includes("names")&&!agentWire.includes("proxyCount")&&!agentWire.includes("Pilot")&&!agentWire.includes("Crane"));
 assert(!dump().includes("Pilot"));
 console.log("Discord admission, scope, cooldown, origins, budget, ordered seats, standby, handoff and agent privacy passed");
}
check().catch(e=>{console.error(e);process.exitCode=1});
