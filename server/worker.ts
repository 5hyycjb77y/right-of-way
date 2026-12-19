import {rollingLimit} from "../net/rolling";
import {isBotPace} from "../bot-pace";
import {roomVersion,roomPlan,interval,assistance,type Assistance,type Transfer,type Member,type Tape} from "../net/protocol";
import {engineOf} from "../net/signature";
import {Lockstep} from "./lockstep";
import {roomHub} from "./hub";

interface Env {ROOMS:DurableObjectNamespace;ASSETS:Fetcher}
const bad=(status=400)=>new Response("Room unavailable",{status});
const socketLimit=24;
export default {
 async fetch(req:Request,env:Env){
  const url=new URL(req.url);
  if(!url.pathname.startsWith("/room/"))return env.ASSETS.fetch(req);
  const path=/^\/room\/([0-9a-f]{32})(\/tape)?$/.exec(url.pathname);
  if(!path||req.method!=="GET")return bad(404);
  if(!path[2]&&(req.headers.get("Upgrade")?.toLowerCase()!=="websocket"||
     req.headers.get("Origin")!==url.origin||url.searchParams.get("v")!==roomVersion||
     !/^[0-9a-f]{16}$/.test(url.searchParams.get("sig")??"")))return bad();
  return env.ROOMS.get(env.ROOMS.idFromName(path[1])).fetch(req);
 }
};

type Peer={member:Member,since:number,count:number};
type Finish=Partial<Assistance>&Pick<Tape,"reason"|"split"|"unreported">;
function send(ws:WebSocket,value:unknown){
 try{ws.send(JSON.stringify(value))}catch{ws.close(1011,"Connection lost")}
}
export class MatchRoom{
 private returning=new Map<WebSocket,string>();
 private saved=0;
 private sent=0;
 private outstanding=new Set<number>();
 private peers=new Map<WebSocket,Peer>();
 private off=new Map<WebSocket,()=>void>();
 private hub?:Awaited<ReturnType<typeof roomHub>>;
 private match?:Lockstep;
 private finish?:Finish;
 private snapshot?:ReturnType<Lockstep["race"]["snapshot"]>;
 private snapshotSeq=0;
 private timer?:ReturnType<typeof setTimeout>;
 private opening?:Set<number>;
 private earliest=0;
 private serial=0;
 private log:Member[]=[];
 private sql:SqlStorage;
 constructor(private ctx:DurableObjectState){
  this.sql=ctx.storage.sql;
  this.sql.exec("CREATE TABLE IF NOT EXISTS tape (n INTEGER PRIMARY KEY, data TEXT NOT NULL)");
  this.sql.exec("CREATE TABLE IF NOT EXISTS transfers (n INTEGER PRIMARY KEY, data TEXT NOT NULL)");
  for(const ws of ctx.getWebSockets()){
   const peer:Peer=ws.deserializeAttachment();
   if(!peer){ws.close(1001,"Room restarted");continue}
   this.peers.set(ws,peer);this.serial=Math.max(this.serial,peer.member.id);
  }
  // Racing keeps a deadline timer. On unexpected isolate replacement seal the
  // durable prefix, never start a second timeline in the same room.
  this.finish=this.read(-2);
  if(!this.finish&&this.read(-1)){
   this.finish={reason:"room interrupted"};this.write(-2,this.finish);
   this.broadcast({type:"end",...this.finish});
  }
 }
 private read(n:number){return JSON.parse(this.sql.exec<{data:string}>("SELECT data FROM tape WHERE n=?",n).toArray()[0]?.data??"null")}
 private write(n:number,value:unknown){this.sql.exec("INSERT OR REPLACE INTO tape VALUES(?,?)",n,JSON.stringify(value))}
 private broadcast(value:unknown){for(const ws of this.peers.keys())send(ws,value)}
 private drivers(){return [...this.peers.values()].map(p=>p.member).filter(m=>m.seat>=0).sort((a,b)=>a.id-b.id)}
 private lobby(){
  for(const [ws,p] of this.peers)send(ws,{type:"lobby",self:p.member,host:this.drivers()[0]?.id,
   members:[...this.peers.values()].map(p=>p.member)});
 }
 private attach(ws:WebSocket,p:Peer){
  this.off.set(ws,this.hub!.attach("peer-"+p.member.id,frame=>send(ws,{type:"frame",frame})));
 }
 private catchUp(){
  const tape=this.match!.tape;
  return {seq:this.match!.seq,snapshot:this.snapshot!,frames:tape.frames.slice(this.snapshotSeq),hash:tape.hashes.at(-1)};
 }
 private saveRoster(){
  const {plan,referee}=this.match!.tape;
  this.write(-1,{plan,referee,log:this.log});
 }
 private download(){
  const meta=this.read(-1);
  if(!meta)return bad(404);
  const tape:Tape={...meta,...this.finish,frames:[],hashes:[],resyncs:[]};
  for(const row of this.sql.exec<{data:string}>("SELECT data FROM tape WHERE n<=-3 ORDER BY n DESC")){
   tape.resyncs!.push(...JSON.parse(row.data));
  }
  for(const row of this.sql.exec<{data:string}>("SELECT data FROM tape WHERE n>=0 ORDER BY n")){
   const {frame,hashes}=JSON.parse(row.data);
   tape.frames.push(frame);tape.hashes.push(...hashes);
  }
  if(meta.plan.version!=="row-gp/1"){
   const changes:Transfer[]=[];
   for(const row of this.sql.exec<{data:string}>("SELECT data FROM transfers ORDER BY n"))changes.push(JSON.parse(row.data));
   tape.transfers=changes;
   Object.assign(tape,assistance(tape.plan.seats,changes,tape.hashes.length));
  }
  return Response.json(tape,{headers:{"cache-control":"no-store","content-disposition":'attachment; filename="Right-of-Way.json"'}});
 }
 fetch(req:Request){
  const url=new URL(req.url);
  if(url.pathname.endsWith("/tape"))return this.download();
  if(this.finish||this.peers.size+this.returning.size>=socketLimit)return bad(409);
  const signature=url.searchParams.get("sig")!;
  if(url.searchParams.has("resume")){
   if(!this.match)return bad(409);
   const [client,ws]=Object.values(new WebSocketPair());
   this.ctx.acceptWebSocket(ws);this.returning.set(ws,signature);
   send(ws,{type:"identify"});
   setTimeout(()=>{if(this.returning.delete(ws))ws.close(1008,"Resume expired")},3000);
   return new Response(null,{status:101,webSocket:client});
  }
  if(this.serial>=256)return bad(409);
  const engine=engineOf(signature);
  const seats=this.drivers().map(m=>m.seat);
  const seat=this.match||url.searchParams.has("watch")?-1:Array.from({length:8},(_,i)=>i).find(i=>!seats.includes(i))??-1;
  const member:Member={id:++this.serial,seat,engine,signature};
  const peer={member,since:Date.now(),count:0};
  const [client,ws]=Object.values(new WebSocketPair());
  this.ctx.acceptWebSocket(ws);ws.serializeAttachment(peer);
  this.peers.set(ws,peer);
  if(this.match){
   this.log.push(member);this.saveRoster();
   this.attach(ws,peer);
   send(ws,{type:"start",plan:this.match.tape.plan,self:member,...this.catchUp()});
  }else this.lobby();
  return new Response(null,{status:101,webSocket:client});
 }
 async webSocketMessage(ws:WebSocket,raw:string|ArrayBuffer){
  const p=this.peers.get(ws),sig=this.returning.get(ws);
  if((!p&&!sig)||this.finish)return;
  const now=Date.now();
  if(p&&now-p.since>=1000){p.since=now;p.count=0}
  if(typeof raw!=="string"||raw.length>4608||new TextEncoder().encode(raw).length>4608||(p&&++p.count>48)){
   ws.close(1008,"Room limit");return;
  }
  let msg;
  try{msg=JSON.parse(raw)}catch{ws.close(1008,"Invalid message");return}
  if(!p){
   this.returning.delete(ws);
   const game=this.match!;
   const back=msg?.type==="resume"&&game.resume(msg.id,msg.seat,msg.token,sig!);
   if(!back){send(ws,{type:"refused"});ws.close(1008,"Resume refused");return}
   const peer={member:back.member,since:now,count:0};
   this.peers.set(ws,peer);ws.serializeAttachment(peer);this.attach(ws,peer);
   send(ws,{type:"start",plan:game.tape.plan,self:back.member,at:back.at,...this.catchUp()});
   return;
  }
  if(msg?.type==="ping"){send(ws,{type:"pong"});return}
  if(!this.match){
   if(msg?.type!=="start"||this.drivers()[0]!==p.member)return;
   if(msg.bots!==undefined&&!isBotPace(msg.bots))return;
   if(msg.format!==undefined&&!["prix","dash","sprint","rolling"].includes(msg.format))return;
   await this.ctx.blockConcurrencyWhile(async()=>{
    const drivers=this.drivers();
    this.hub=await roomHub();
    this.log=[...this.peers.values()].map(p=>p.member);
    const limit=msg.format==="dash"?720:msg.format==="sprint"?1800:36000;
    const seats=drivers.map(m=>m.seat);
    const rolling=msg.format==="rolling";
    const plan=roomPlan(rolling,{seed:rolling?389:5308,seats,limit:rolling?rollingLimit:limit},msg.bots);
    this.match=new Lockstep(plan,drivers,this.log);
    this.saveRoster();
    this.snapshot=this.match.race.snapshot();
    // A cold course build can take longer than the whole silence window.
    // Cross a real I/O boundary before reading the Workers clock. Finish the
    // roster write before sending start, so its output gate cannot hold it.
    await this.ctx.storage.sync();
    this.opening=new Set(drivers.map(m=>m.id));
    this.earliest=Date.now()+1000;
    for(const [client,peer] of this.peers){
     this.attach(client,peer);send(client,{type:"start",plan,self:peer.member,token:this.match.seats.issue(peer.member),seq:0,frames:[]});
    }
    // Input 0 is the existing clients' acknowledgement. Bound the wait so
    // a connected but unresponsive driver cannot hold the room forever.
    this.timer=setTimeout(()=>this.begin(),8000);
   });
   return;
  }
  const game=this.match;
  if(p.member.seat<0||game.seats.watching(p.member))return;
  if(msg?.type==="input"){
   if(game.input(p.member,msg.seq,msg.keys)&&msg.seq===0)this.ready(p.member.id);
   return;
  }
  if(msg?.type==="away"){this.detach(ws);game.away(p.member,"hidden")}
  else if(msg?.type==="hash")game.report(p.member,msg.end,msg.hashes);
  else if(msg?.type==="confirm")game.confirm(p.member,msg.tick,msg.hash);
  this.flush();
  if(game.ended)this.seal();
 }
 // Keep transfers separate from the compact SyncHub frame. SQLite rows
 // contain public IDs only. A repair's outcome updates its own durable row.
 private flush(){
  const {resyncs,transfers}=this.match!.tape;
  for(;this.sent<resyncs.length;this.sent++){
   const rule=resyncs[this.sent];
   this.write(-3-this.sent,[rule]);
   if(rule.outcome)continue;
   this.outstanding.add(this.sent);
   for(const [ws,{member}] of this.peers)if(member.id===rule.id)
    send(ws,{type:"resync",rule,...this.catchUp()});
  }
  for(const i of this.outstanding)if(resyncs[i].outcome){
   this.write(-3-i,[resyncs[i]]);this.outstanding.delete(i);
  }
  for(;this.saved<transfers.length;this.saved++){
   const c=transfers[this.saved];
   this.sql.exec("INSERT INTO transfers VALUES(?,?)",this.saved,JSON.stringify(c));
   if(c.rule==="takeover")for(const [ws,{member}] of this.peers)if(member.id===c.id){
    if(c.reason==="repair")send(ws,{type:"watch"});
    else this.detach(ws,c.reason==="silent"?"Driver silent":"Left room");
   }
   if(c.rule==="takeover")this.ready(c.id);
  }
 }
 private ready(id:number){
  if(this.opening?.delete(id)&&!this.opening.size)this.begin();
 }
 private begin(){
  if(!this.opening||this.finish)return;
  this.opening=undefined;
  clearTimeout(this.timer);
  this.schedule(Math.max(this.earliest,Date.now()+interval));
 }
 private schedule(due:number){
  this.timer=setTimeout(()=>this.pulse(due).catch(()=>this.seal("room error")),Math.max(1,due-Date.now()));
 }
 private async pulse(due:number){
  if(this.finish)return;
  const game=this.match!,frame=game.advance();
  if(!frame){
   this.timer=setTimeout(()=>{game.drainTimeout();this.seal()},2500);
   return;
  }
  this.write(frame.seq,{frame,hashes:game.tape.hashes.slice(-3)});
  if(game.seq%20===0){this.snapshot=game.race.snapshot();this.snapshotSeq=game.seq}
  await this.hub!.publish(frame);
  if(this.finish)return;
  this.flush();
  if(game.ended)return this.seal();
  this.schedule(Math.max(Date.now(),due+interval));
 }
 private seal(reason?:string){
  if(this.finish)return;
  clearTimeout(this.timer);
  const game=this.match!;
  if(reason)game.stop(reason);
  this.flush();
  this.finish={assisted:game.tape.assisted,awayTicks:game.tape.awayTicks,reason:game.tape.reason,split:game.tape.split,unreported:game.tape.unreported};
  this.write(-2,this.finish);this.broadcast({type:"end",...this.finish});
 }
 private detach(ws:WebSocket,reason="Left room"){
  this.returning.delete(ws);
  ws.close(1000,reason);
  this.off.get(ws)?.();this.off.delete(ws);this.peers.delete(ws);
 }
 webSocketClose(ws:WebSocket){
  const peer=this.peers.get(ws);this.detach(ws);
  if(!peer||this.finish)return;
  if(!this.match)this.lobby();
  else if(peer.member.seat>=0){
   this.match.away(peer.member,"close");this.flush();
   if(this.match.ended)this.seal();
  }
 }
 webSocketError(ws:WebSocket){this.webSocketClose(ws)}
}
