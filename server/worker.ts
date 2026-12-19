import {rollingLimit} from "../net/rolling";
import {isStation,type NowPlaying} from "../radio/model";
import {isBotPace} from "../bot-pace";
import {isToyboxRule,toyRule} from "../toybox/rules";
import {roomVersion,roomPlan,interval,assistance,type Assistance,type Transfer,type Member,type Tape} from "../net/protocol";
import {engineOf} from "../net/signature";
import {Lockstep} from "./lockstep";
import {roomHub} from "./hub";
import {emptyStats,type Counters} from "../net/protocol";

interface Env {ROOMS:DurableObjectNamespace;ASSETS:Fetcher}
const bad=(status=400)=>new Response("Room unavailable",{status});
const socketLimit=24,spectatorLimit=16;
const messageTypes=new Set(["ping","echo","start","input","hash","confirm","away","radio"]);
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

type Peer={member:Member,since:number,count:number,probe?:number};
type Finish=Partial<Assistance>&Pick<Tape,"reason"|"split"|"unreported"|"counters">;
function send(ws:WebSocket,value:unknown){
 try{ws.send(JSON.stringify(value))}catch{ws.close(1011,"Connection lost")}
}
export class MatchRoom{
 private song?:NowPlaying;
 private counters:Counters={};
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
  // Grants and unconfirmed reports belong in a separate private table.
  this.sql.exec("CREATE TABLE IF NOT EXISTS recovery (id INTEGER PRIMARY KEY, data TEXT NOT NULL)");
  this.finish=this.read(-2);
  if(!this.finish&&this.read(-1)){
   void ctx.blockConcurrencyWhile(async()=>{
    try{await this.recover()}
    catch{
     this.finish={reason:"room interrupted"};this.write(-2,this.finish);
     this.broadcast({type:"end",...this.finish});
    }
   });
  }
 }
 private checkpoint(full=false){
  if(!this.match||this.finish)return;
  const put=(id:number,data:unknown)=>this.sql.exec("INSERT OR REPLACE INTO recovery VALUES(?,?)",id,JSON.stringify(data));
  if(full)put(1,{from:this.snapshotSeq,snapshot:this.snapshot});
  put(0,{state:this.match.checkpoint(),counters:this.counters});
 }
 private async recover(){
  const get=(id:number)=>JSON.parse(this.sql.exec<{data:string}>("SELECT data FROM recovery WHERE id=?",id).toArray()[0].data);
  const {state,counters}=get(0),{snapshot,from}=get(1);
  const tape=this.readTape()!;
  this.log=tape.log;this.serial=Math.max(...this.log.map(m=>m.id));
  const drivers=tape.plan.seats.map(seat=>this.log.find(m=>m.seat===seat)!);
  const game=new Lockstep(tape.plan,drivers,this.log);
  game.restore(tape,state,snapshot,from);
  this.match=game;this.counters=counters;this.snapshot=snapshot;this.snapshotSeq=from;
  this.saved=game.tape.transfers.length;this.sent=game.tape.resyncs.length;
  game.tape.resyncs.forEach((r,i)=>{if(!r.outcome)this.outstanding.add(i)});
  this.hub=await roomHub();
  for(const [ws,p] of this.peers){
   const member=this.log.find(m=>m.id===p.member.id);
   if(!member){this.detach(ws);continue}
   p.member=member;this.attach(ws,p);
  }
  // Hibernating sockets keep their seats. A new process can have none.
  // In that case bots bridge the gap until a normal grant-based resume.
  const present=this.drivers();
  for(const m of drivers)if(!present.includes(m))game.away(m,"close");
  this.flush();
  if(game.ended)return this.seal();
  this.checkpoint();
  this.schedule(Date.now()+(game.seq?interval:1000));
 }
 private read(n:number){return JSON.parse(this.sql.exec<{data:string}>("SELECT data FROM tape WHERE n=?",n).toArray()[0]?.data??"null")}
 private write(n:number,value:unknown){this.sql.exec("INSERT OR REPLACE INTO tape VALUES(?,?)",n,JSON.stringify(value))}
 private broadcast(value:unknown){for(const ws of this.peers.keys())send(ws,value)}
 private drivers(){return [...this.peers.values()].map(p=>p.member).filter(m=>m.seat>=0).sort((a,b)=>a.id-b.id)}
 private lobby(){
  const drivers=this.drivers(),host=drivers[0]?.id;
  this.counters=Object.fromEntries(drivers.map(m=>[m.seat,this.counters[m.seat]??emptyStats()]));
  for(const [ws,p] of this.peers)send(ws,{type:"lobby",self:p.member,host,counters:host===p.member.id?this.counters:undefined,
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
 private readTape(){
  const meta=this.read(-1);
  if(!meta)return;
  const tape:Tape={...meta,...this.finish,frames:[],hashes:[],resyncs:[]};
  if(!this.finish)tape.counters=this.counters;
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
  return tape;
 }
 private download(){
  const tape=this.readTape();
  if(!tape)return bad(404);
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
  if(seat<0&&this.peers.size-seats.length>=spectatorLimit)return bad(409);
  const member:Member={id:++this.serial,seat,engine,signature};
  const peer={member,since:Date.now(),count:0};
  const [client,ws]=Object.values(new WebSocketPair());
  this.ctx.acceptWebSocket(ws);ws.serializeAttachment(peer);
  this.peers.set(ws,peer);
  if(this.match){
   this.log.push(member);this.saveRoster();
   this.attach(ws,peer);
   send(ws,{type:"start",plan:this.match.tape.plan,self:member,...this.catchUp()});
   if(this.song)send(ws,{type:"radio",...this.song});
  }else this.lobby();
  return new Response(null,{status:101,webSocket:client});
 }
 async webSocketMessage(ws:WebSocket,raw:string|ArrayBuffer){
  const p=this.peers.get(ws),sig=this.returning.get(ws);
  if((!p&&!sig)||this.finish)return;
  const now=Date.now();
  if(p&&now-p.since>=1000){p.since=now;p.count=0}
  if((p&&++p.count>48)||typeof raw!=="string"||raw.length>4608||new TextEncoder().encode(raw).length>4608){
   this.returning.delete(ws);
   ws.close(1008,"Room limit");return;
  }
  let msg;
  try{msg=JSON.parse(raw)}catch{this.returning.delete(ws);ws.close(1008,"Invalid message");return}
  if(p&&!messageTypes.has(msg?.type)){ws.close(1008,"Unknown message");return}
  if(!p){
   this.returning.delete(ws);
   const game=this.match!;
   const back=msg?.type==="resume"&&game.resume(msg.id,msg.seat,msg.token,sig!);
   if(!back){send(ws,{type:"refused"});ws.close(1008,"Resume refused");return}
   const peer={member:back.member,since:now,count:0};
   this.peers.set(ws,peer);ws.serializeAttachment(peer);this.attach(ws,peer);
   this.checkpoint();
   send(ws,{type:"start",plan:game.tape.plan,self:back.member,at:back.at,...this.catchUp()});
   if(this.song)send(ws,{type:"radio",...this.song});
   return;
  }
  if(msg?.type==="ping"){p.probe=now;send(ws,{type:"pong",at:now});return}
  if(msg?.type==="echo"){
   if(p.member.seat>=0&&p.probe!==undefined&&msg.at===p.probe){
    (this.counters[p.member.seat]??=emptyStats()).rttMs=Math.max(0,now-p.probe);
    delete p.probe;if(!this.match)this.lobby();
   }
   return;
  }
  if(!this.match){
   if(msg?.type!=="start"||this.drivers()[0]!==p.member)return;
   if(msg.bots!==undefined&&!isBotPace(msg.bots))return;
   if(msg.format!==undefined&&!["prix","dash","sprint","rolling"].includes(msg.format))return;
   if(msg.toys!==undefined&&(!isToyboxRule(msg.toys)||msg.toys!==toyRule(msg.format==="rolling",true)))return;
   await this.ctx.blockConcurrencyWhile(async()=>{
    const drivers=this.drivers();
    for(const m of drivers)this.counters[m.seat]??=emptyStats();
    this.hub=await roomHub();
    this.log=[...this.peers.values()].map(p=>p.member);
    const limit=msg.format==="dash"?720:msg.format==="sprint"?1800:36000;
    const seats=drivers.map(m=>m.seat);
    const rolling=msg.format==="rolling";
    const plan=roomPlan(rolling,{seed:rolling?389:5308,seats,limit:rolling?rollingLimit:limit},msg.bots,msg.toys);
    this.match=new Lockstep(plan,drivers,this.log);
    this.snapshot=this.match.race.snapshot();
    this.saveRoster();
    const grants=new Map(drivers.map(m=>[m,this.match!.seats.issue(m)]));
    this.checkpoint(true);
    // A cold course build can take longer than the whole silence window.
    // Cross a real I/O boundary before reading the Workers clock. Finish the
    // roster write before sending start, so its output gate cannot hold it.
    await this.ctx.storage.sync();
    this.opening=new Set(drivers.map(m=>m.id));
    this.earliest=Date.now()+1000;
    for(const [client,peer] of this.peers){
     this.attach(client,peer);send(client,{type:"start",plan,self:peer.member,token:grants.get(peer.member),seq:0,frames:[]});
    }
    // Input 0 is the existing clients' acknowledgement. Bound the wait so
    // a connected but unresponsive driver cannot hold the room forever.
    this.timer=setTimeout(()=>this.begin(),8000);
   });
   return;
  }
  const game=this.match;
  if(p.member.seat<0||game.seats.watching(p.member))return;
  if(msg.type==="radio"){
   // Ephemeral host announcements. No roster, checkpoint or tape writes.
   if(p.member.seat!==game.tape.plan.seats[0]||!isStation(msg.station)||
      typeof msg.track!=="string"||!/^[a-z0-9.-]{1,96}$/.test(msg.track))return;
   this.song={station:msg.station,track:msg.track,startTick:game.seq*3};
   this.broadcast({type:"radio",...this.song});
   return;
  }
  if(msg?.type==="input"){
   if(Number.isSafeInteger(msg.seq)&&msg.seq>=0&&msg.seq<game.seq&&Array.isArray(msg.keys)&&
      msg.keys.length===3&&msg.keys.every(game.race.validKey))this.counters[p.member.seat].late++;
   if(game.input(p.member,msg.seq,msg.keys)&&msg.seq===0)this.ready(p.member.id);
   return;
  }
  if(msg?.type==="away"){this.detach(ws);game.away(p.member,"hidden")}
  else if(msg?.type==="hash")game.report(p.member,msg.end,msg.hashes);
  else if(msg?.type==="confirm")game.confirm(p.member,msg.tick,msg.hash);
  this.flush();
  if(game.ended)this.seal();else this.checkpoint();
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
   this.counters[c.seat][c.rule==="takeover"?"takeovers":"handbacks"]++;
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
  for(const m of game.drivers)if(frame.idle&(1<<m.seat))this.counters[m.seat].idles++;
  if(game.seq%100===0)for(const [ws,p] of this.peers)if(p.member.seat>=0){
   p.probe=Date.now();send(ws,{type:"probe",at:p.probe});
  }
  if(game.seq%20===0){this.snapshot=game.race.snapshot();this.snapshotSeq=game.seq}
  this.checkpoint(game.seq%20===0);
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
  this.finish.counters=this.counters;
  this.write(-2,this.finish);
  this.sql.exec("DELETE FROM recovery");
  for(const [ws,p] of this.peers)send(ws,{type:"end",...this.finish,
   counters:p.member.id===game.drivers[0].id?this.counters:undefined});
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
   if(this.match.ended)this.seal();else this.checkpoint();
  }
 }
 webSocketError(ws:WebSocket){this.webSocketClose(ws)}
}
