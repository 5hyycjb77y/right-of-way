// MF is an existing Miniflare installation. BASE_GAME is a fresh, built
// export of 358e972 for the before measurement. No public network is used.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createLiveGame} from "../net/live";
import {Grid} from "../net/race";
import {catchUp} from "../net/game";
import {signature} from "../net/signature";
import {roomVersion} from "../net/protocol";
import {issue,randomId,sign} from "../server/tickets";
import {resolve} from "node:path";
import {createRequire} from "node:module";
const local=createRequire(resolve("checks/room-safety.ts"));
const {Miniflare,convertV4MiniflareOptions}=local(process.env.MF??"miniflare");
const {buildSync}=local("../../../moves-answer/node_modules/esbuild");
const bundle=(contents:string)=>buildSync({stdin:{contents,resolveDir:resolve("checks"),loader:"ts"},
 bundle:true,target:"es2022",format:"esm",write:false,nodePaths:[resolve("../../moves-answer/node_modules")]}).outputFiles[0].text;
const active=new Set<any>();
async function lab(options:any,test:(origin:string,mf:any)=>Promise<void>){
 const mf=new Miniflare(convertV4MiniflareOptions({host:"127.0.0.1",port:0,
  workers:[{name:"safe-room",modules:true,compatibilityDate:"2026-09-26",...options}]}));
 try{await test((await mf.ready).origin,mf)}finally{for(const ws of active)ws.terminate();active.clear();await mf.dispose()}
}
async function measure(root:string,version:string){
 const entry=readFileSync("checks/room-meter.ts","utf8").replace("../server/worker",resolve(root,"server/worker"));
 await lab({script:bundle(entry),durableObjects:{METER:{className:"Meter",useSQLite:true}}},async origin=>{
  for(const format of ["prix","rolling"]){
   const r=await fetch(origin+"/?format="+format);
   if(!r.ok)throw Error((await r.text()).slice(0,600));
   const data=await r.json();
   console.log("Workerd SQL",version,data);
   assert.equal(data.recovered,3621);
   if(version==="after")assert(data.rows>=60&&data.rows<=65);
  }
 });
}
const secret=crypto.randomUUID();
function options(vars={},limit=30){
 return {script:bundle(readFileSync("checks/room-lab.ts","utf8")),
  bindings:{ROOM_SECRET:secret,ROOMS_LIVE:"1",...vars},
  ratelimits:{API_RATE:{namespace_id:"1001",simple:{limit,period:60}}},
  durableObjects:{ROOMS:{className:"MatchRoom",useSQLite:true},BUDGET:{className:"BudgetGate",useSQLite:true}}};
}
const headers=(ticket:string)=>({Authorization:"Bearer "+ticket});
const post=(origin:string,path="/api/rooms",ticket?:string)=>fetch(origin+path,{method:"POST",headers:ticket?headers(ticket):{}});
async function admission(){
 await lab(options(),async origin=>{
  const id=randomId(),url=origin+"/room/"+id;
  const expired=await sign(secret,{room:id,role:"host",exp:Date.now()-1,jti:randomId()});
  const other=await issue(crypto.randomUUID(),id,"seat");
  for(const ticket of ["",expired,other]){
   const r=await fetch(url,{headers:ticket?headers(ticket):{}});
   assert.equal(r.status,401);
  }
  console.log("Unsigned, expired and wrong-key tickets refused before namespace resolution");
  const r=await post(origin);assert.equal(r.status,200,await r.clone().text().then(t=>r.ok?"":t.slice(0,300)));
  const room=await r.json();
  const full=await post(origin);assert.equal(full.status,429);assert.deepEqual(await full.json(),{mode:"offline_fallback"});
  const closed=await (await fetch(origin+"/lab-expire/"+room.room)).json();
  assert.equal(closed.lifetime,120000);
  assert.equal(closed.alarm,null);assert.equal(closed.keys,0);assert.equal(closed.tables,0);
  assert.equal((await fetch(origin+"/room/"+room.room+"/tape",{headers:headers(room.host)})).status,410);
  assert.equal((await post(origin)).status,200);
  console.log("Live cap and fallback, empty alarm, cleared storage and slot reuse",closed);
 });
 await lab(options({ROOMS_PER_DAY:"1"}),async origin=>{
  const r=await (await post(origin)).json();await fetch(origin+"/lab-expire/"+r.room);
  assert.equal((await post(origin)).status,429);console.log("Daily cap survives release");
 });
 await lab(options({ROOMS_LIVE:"40"},1),async origin=>{
  assert.equal((await post(origin)).status,200);assert.equal((await post(origin)).status,429);
  console.log("API IP limit enforced");
 });
 await lab(options({ROOM_SECRET:""}),async origin=>{
  assert.equal((await post(origin)).status,503);console.log("Missing secret fails closed");
 });
}
const WS=local("../../../moves-answer/node_modules/ws");
function socket(origin:string,room:string,token:string,protocol=false){
 const address=origin.replace(/^http/,"ws")+"/room/"+room+"?v="+roomVersion+"&sig="+signature();
 const ws=protocol?new WS(address,["row.v1","row.auth."+token],{origin}):new WS(address,{headers:headers(token)});
 active.add(ws);ws.once("close",()=>active.delete(ws));
 const messages:any[]=[],listeners=new Set<()=>void>();
 let failure:Error|undefined;
 ws.on("message",(s:Buffer)=>{messages.push(JSON.parse(s.toString()));listeners.forEach(f=>f())});
 ws.on("error",(e:Error)=>{failure=e;listeners.forEach(f=>f())});
 const closed=new Promise<number>(resolve=>ws.on("close",(code:number)=>resolve(code)));
 const closeCode=async(label:string)=>{
  const t=performance.now();
  const code=await Promise.race([closed,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error("Expected socket close "+label)),40000).unref())]);
  console.log(label,"close",code,Math.round(performance.now()-t),"ms");return code;
 };
 function take(type:string){
  return new Promise<any>((resolve,reject)=>{
   const timer=setTimeout(()=>{listeners.delete(read);reject(Error("Timeout waiting for "+type))},10000);
   const read=()=>{
    const i=messages.findIndex(x=>x.type===type);
    if(!failure&&i<0)return;
    clearTimeout(timer);listeners.delete(read);
    if(failure)reject(failure);else resolve(messages.splice(i,1)[0]);
   };
   listeners.add(read);read();
  });
 }
 return {ws,take,closeCode,send:(msg:any)=>ws.send(JSON.stringify(msg))};
}
async function crew(){
 await lab(options({ROOMS_LIVE:"4"}),async origin=>{
  const a=await (await post(origin)).json(),b=await (await post(origin)).json();
  const host=socket(origin,a.room,a.host);await host.take("lobby");
  const path="/api/rooms/"+a.room,redeem=(t:string)=>post(origin,path+"/redeem",t);
  assert.equal((await redeem(b.crew)).status,401);
  assert.equal((await redeem(await sign(secret,{room:a.room,role:"crew",jti:randomId(),exp:Date.now()-1}))).status,401);
  assert.equal((await fetch(origin+"/room/"+a.room+"/tape",{headers:headers(a.crew)})).status,403);
  const {crew}=await (await post(origin,path+"/invite",a.host)).json();
  assert.equal((await redeem(a.crew)).status,403);
  const claims=await Promise.all(Array.from({length:9},async()=>await (await redeem(crew)).json()));
  assert.equal(new Set(claims.map(c=>c.ticket)).size,9);
  const seats=claims.filter(c=>!c.watch);assert.equal(seats.length,7);
  const drivers=seats.map(c=>socket(origin,a.room,c.ticket));
  const members=await Promise.all(drivers.map(async c=>(await c.take("lobby")).self));
  assert.deepEqual(members.map(m=>m.seat).sort(),[1,2,3,4,5,6,7]);
  const watch=socket(origin,a.room,claims.find(c=>c.watch).ticket);
  assert.equal((await watch.take("lobby")).self.seat,-1);
  assert.equal((await post(origin,path+"/kick?id="+members[0].id,seats[1].ticket)).status,403);
  assert.equal((await post(origin,path+"/kick?id="+members[0].id,a.host)).status,204);
  assert((await watch.take("promoted")).ticket);
  assert.equal((await watch.take("lobby")).self.seat,members[0].seat);
  await assert.rejects(socket(origin,a.room,seats[0].ticket).take("lobby"),/403/);
  await fetch(origin+"/lab-expire/"+a.room);
  assert.equal((await redeem(crew)).status,410);
  console.log("Crew scope, expiry, rotation, seven concurrent seats, standby, host removal and promotion passed");
 });
}
async function agents(){
 await lab(options({ROOMS_LIVE:"4"}),async origin=>{
  const a=await (await post(origin)).json(),b=await (await post(origin)).json();
  const api="/api/rooms/"+a.room;
  const host=socket(origin,a.room,a.host,true);
  const lobby=await host.take("lobby");assert.equal(lobby.host,lobby.self.id);
  assert.equal(host.ws.protocol,"row.v1");
  host.send({type:"ping"});assert.deepEqual(await host.take("pong"),{type:"pong"});
  assert.equal((await post(origin,api+"/invite",a.host)).status,200);
  assert.equal((await post(origin,api+"/agent-pass",a.spectator)).status,403);
  console.log("Host connected, auto pong and fresh invite passed");
  const grant=await (await post(origin,api+"/agent-pass",a.host)).json();
  assert.equal(grant.seat,1);assert.equal(grant.quota.messages,32);
  assert.equal((await post(origin,"/api/rooms",grant.pass)).status,403);
  assert.equal((await post(origin,api+"/agent-pass",grant.pass)).status,403);
  assert.equal((await fetch(origin+"/room/"+b.room,{headers:headers(grant.pass)})).status,401);
  const first=socket(origin,a.room,grant.pass);
  const agent=(await first.take("lobby")).self;
  assert.equal(agent.seat,grant.seat);assert(agent.agent);
  console.log("Agent connected");
  const again=socket(origin,a.room,grant.pass,true);
  const replaced=await again.take("lobby");
  assert.deepEqual(replaced.self,agent);assert.equal(replaced.members.length,2);
  assert.equal(await first.closeCode("replacement"),1000);
  assert.equal((await post(origin,api+"/kick-agent?seat=1",a.host)).status,204);
  assert.equal(await again.closeCode("removal"),1000);
  await assert.rejects(socket(origin,a.room,grant.pass).take("lobby"),/403/);
  const quota=await (await post(origin,api+"/agent-pass",a.host)).json();
  const limited=socket(origin,a.room,quota.pass);await limited.take("lobby");
  limited.ws.send(" ".repeat(quota.quota.bytes+1));assert.equal(await limited.closeCode("quota"),1008);
  const last=await post(origin,api+"/agent-pass",a.host);
  assert.equal(last.status,200);
  const rate=await last.json(),capped=socket(origin,a.room,rate.pass);
  await capped.take("lobby");
  for(let i=0;i<=rate.quota.messages;i++)capped.send({type:"echo",at:0});
  assert.equal(await capped.closeCode("message quota"),1008);
  assert.equal((await post(origin,api+"/agent-pass",a.host)).status,429);
  const expired=new Promise<void>((resolve,reject)=>host.ws.once("close",(code:number,reason:Buffer)=>{
   if(code===1000&&reason.toString()==="room_expired")resolve();else reject(Error("Unexpected expiry close"));
  }));
  const cleared=await (await fetch(origin+"/lab-expire/"+a.room)).json();
  assert.equal(cleared.keys+cleared.tables,0);await expired;
  console.log("Connected socket expired with 1000 room_expired and empty storage");
  console.log("Host invite, agent-only seat, both transports, replacement, removal, size and sponsor limits passed");
 });
}
function trackToys(game:Grid){
 const states:string[]=[],sync=game.sync.bind(game);
 game.sync=()=>{sync();states.push(JSON.stringify(game.toybox?.snapshot()??null))};
 return states;
}
async function sprint(on:boolean){
 await lab(options(),async origin=>{
  const room=await (await post(origin)).json();
  const host=socket(origin,room.room,room.host,true);await host.take("lobby");
  const driver=socket(origin,room.room,room.seat);await driver.take("lobby");
  const lobby=await host.take("lobby");assert.equal(lobby.members.length,2);
  host.send({type:"start",format:"sprint",bots:"fast",...(on?{toys:"toybox-1"}:{})});
  let late:Promise<any>|undefined;
  async function play(socketPeer:ReturnType<typeof socket>,watch=false){
   const m=await socketPeer.take("start");
   const game=createLiveGame(m.plan);assert(game instanceof Grid);
   assert.equal(!!game.toybox,on);assert.equal(game.config.flag,3600);
   if(watch){
    assert.equal(m.self.seat,-1);assert(m.snapshot.tick>0&&m.frames.length>0);
    assert(catchUp(game,m).matched);assert.equal(game.tick,m.seq*3);
   }
   const input=(seq:number)=>{if(seq<600)socketPeer.send({type:"input",seq,keys:[1,1,1]})};
   if(!watch)for(let i=0;i<3;i++)input(i);
   const offset=game.tick,toys=trackToys(game),hashes:string[]=[];
   for(let i=m.seq;i<600;i++){
    const {frame}=await socketPeer.take("frame");assert.equal(frame.seq,i);
    if(!watch)input(i+3);
    hashes.push(...game.play(frame));
    if(!watch&&hashes.length%60===0)socketPeer.send({type:"hash",end:hashes.length,hashes:hashes.slice(-60)});
    if(!watch&&i===25&&!late){
     late=play(socket(origin,room.room,room.spectator),true);
     late.catch(()=>{}); // Joined below, even if the spectator fails first.
    }
   }
   const end=await socketPeer.take("end");assert.equal(end.reason,"finish");assert(!end.assisted&&!end.split);
   return {hashes,toys,offset,snapshot:m.snapshot};
  }
  const [a,b]=await Promise.all([play(host),play(driver)]);
  const watcher=await late;assert(watcher);assert.deepEqual(a,b);
  const response=await fetch(origin+"/room/"+room.room+"/tape",{headers:headers(room.host)});
  assert.equal(response.status,200);
  const tape=await response.json();
  assert.equal(tape.hashes.length,1800);assert.deepEqual(a.hashes,tape.hashes);
  assert.deepEqual(watcher.hashes,a.hashes.slice(watcher.offset));
  assert.deepEqual(watcher.toys,a.toys.slice(watcher.offset));
  const ref=new Grid(tape.plan),states=trackToys(ref);
  assert.deepEqual(tape.frames.flatMap((f:any)=>ref.play(f)),tape.hashes);
  assert.deepEqual(states,a.toys);assert.equal(states.length,1800);
  assert.equal(JSON.stringify(watcher.snapshot.toybox??null),states[watcher.snapshot.tick-1]);
  assert(!JSON.stringify(tape).includes("jti"));assert(!JSON.stringify(tape).includes("grant"));
  console.log("Sprint",JSON.stringify({on,seed:tape.plan.seed,snapshot:watcher.snapshot.tick,caughtUp:watcher.offset,
   hashes:tape.hashes.length,states:states.length,final:a.hashes.at(-1)}));
 });
}
async function main(){
 if(process.argv.includes("--live")){await sprint(true);await sprint(false);return}
 await admission();await crew();await agents();
 if(process.argv.includes("--admission"))return;
 if(process.env.BASE_GAME)await measure(process.env.BASE_GAME,"before");
 await measure(".","after");
 await sprint(true);await sprint(false);
}
main().catch(e=>{console.error(e);process.exitCode=1});
