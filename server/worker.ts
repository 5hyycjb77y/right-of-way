import {roundSite,selection} from "../modes/demo-day/sites";
import {relay,type Bucket} from "../hype/relay";
import {xlPlan} from "../net/protocol";
import {R} from "../royale/rules";
import {garage} from "../garage";
import {FrameClock,lifetime,expires,minute} from "./lifetime";
import {rollingLimit} from "../net/rolling";
import {isStation,type NowPlaying} from "../radio/model";
import {isBotPace} from "../bot-pace";
import {isToyboxRule,toyRule} from "../toybox/rules";
import {roomPlan,interval,assistance,type Assistance,type Transfer,type Member,type Tape} from "../net/protocol";
import {engineOf} from "../net/signature";
import {Lockstep} from "./lockstep";
import {roomHub} from "./hub";
import {emptyStats,type Counters} from "../net/protocol";

import {budget,type Env} from "./budget";
import {sign,agentQuota,randomId,type Ticket} from "./tickets";
import {secretFor} from "./admission";
import {ActivityRoster} from "./discord";
import {beginNight,board,choose,quayRigs,rejoin,score} from "../night/room";
import {upcoming} from "../night/playlist";
export {default} from "./admission";
export {BudgetGate} from "./budget";
const bad=(status=400)=>new Response("Room unavailable",{status});
const socketLimit=24,spectatorLimit=16;
const messageTypes=new Set(["ping","echo","ready","format","night","start","input","hash","confirm","away","radio"]);
type Pending={ticket?:Ticket,signature:string,expires:number};
type Peer={connected?:number,loading?:boolean,ticket?:Ticket,member:Member,since:number,count:number,probe?:number,
 bucket?:Bucket,
 // Between SQL commits keep inputs and compact [arrival, target] late receipts.
 seq?:number,inputs?:number[][],reports?:number[],last?:number};
type Finish=Partial<Assistance>&Pick<Tape,"reason"|"split"|"unreported"|"counters">;
function send(ws:WebSocket,value:unknown){
 try{ws.send(JSON.stringify(value))}catch{ws.close(1011,"Connection lost")}
}
export class MatchRoom{
 private activity=new ActivityRoster();
 private song?:NowPlaying;
 private counters:Counters={};
 private returning=new Map<WebSocket,Pending>();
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
 private clock=new FrameClock();
 private life=lifetime(Date.now());
 private expired=false;
 private savedSeq=0;
 private opening?:Set<number>;
 private earliest=0;
 private serial=0;
 private log:Member[]=[];
 private sql:SqlStorage;
 constructor(private ctx:DurableObjectState,private env?:Env){
  this.sql=ctx.storage.sql;
  if(ctx.setWebSocketAutoResponse)ctx.setWebSocketAutoResponse(
   new WebSocketRequestResponsePair('{"type":"ping"}','{"type":"pong"}'));
  // A stale signed ticket must not recreate a room after deleteAll().
  if(env&&!this.sql.exec("SELECT 1 FROM sqlite_master WHERE type='table' AND name='recovery'").toArray().length)return;
  this.initialize();
 }
 private initialize(){
  const ctx=this.ctx;
  this.sql.exec("CREATE TABLE IF NOT EXISTS tape (n INTEGER PRIMARY KEY, data TEXT NOT NULL)");
  this.sql.exec("CREATE TABLE IF NOT EXISTS transfers (n INTEGER PRIMARY KEY, data TEXT NOT NULL)");
  for(const ws of ctx.getWebSockets()){
   const peer:Peer|Pending=ws.deserializeAttachment();
   if(peer&&"expires" in peer){this.returning.set(ws,peer);continue}
   if(!peer){ws.close(1001,"Room restarted");continue}
   this.peers.set(ws,peer);this.serial=Math.max(this.serial,peer.member.id);
  }
  // Lifetime and legacy recovery data never enter the public tape.
  this.sql.exec("CREATE TABLE IF NOT EXISTS recovery (id INTEGER PRIMARY KEY, data TEXT NOT NULL)");
  this.life=this.privateRow(2)??this.life;
  this.serial=Math.max(this.serial,this.life.serial??0);
  if(this.peers.size)delete this.life.empty;
  this.finish=this.read(-2);
  if(!this.finish&&this.read(-1)){
   void ctx.blockConcurrencyWhile(async()=>{
    try{await this.recover();await this.arm()}
    catch{
     this.finish={reason:"room interrupted"};this.write(-2,this.finish);
     delete this.life.startBy;await this.arm();
     this.broadcast({type:"end",...this.finish});
    }
   });
  }else if(typeof ctx.storage.getAlarm==="function")void ctx.blockConcurrencyWhile(()=>this.arm());
 }
 private privateRow(id:number){
  return JSON.parse(this.sql.exec<{data:string}>("SELECT data FROM recovery WHERE id=?",id).toArray()[0]?.data??"null");
 }
 private saveLife(){
  // A departed driver's id must stay reserved across hibernation.
  if(this.life.night)this.life.serial=this.serial;
  this.sql.exec("INSERT OR REPLACE INTO recovery VALUES(2,?)",JSON.stringify(this.life));
 }
 private async arm(){
  if(this.expired||!this.ctx.storage.getAlarm)return;
  const due=Math.min(expires(this.life),!this.match&&this.life.hostDue||Infinity,this.life.startBy??Infinity,...[...this.returning.values()].map(p=>p.expires));
  const current=await this.ctx.storage.getAlarm();
  if(!this.expired&&(current===null||current>due))await this.ctx.storage.setAlarm(due);
 }
 async alarm(){
  const now=Date.now();
  if(now>=expires(this.life))return this.expire();
  for(const [ws,p] of this.returning)if(p.expires<=now){
   this.returning.delete(ws);ws.close(1008,"Resume expired");
  }
  if(!this.match&&this.life.hostDue&&now>=this.life.hostDue)this.lobby();
  if(this.life.startBy!==undefined&&now>=this.life.startBy)this.begin();
  await this.arm();
 }
 private async expire(){
  this.expired=true;this.clock.stop();
  this.activity=new ActivityRoster();
  for(const ws of this.ctx.getWebSockets())try{ws.close(1000,"room_expired")}catch{}
  this.peers.clear();this.returning.clear();
  try{
   if(this.life.room&&this.env)await budget(this.env,this.life.room,"release");
  }finally{
   // A gate outage must not retain the room. The allocation has a bounded lease.
   await this.ctx.storage.deleteAlarm();await this.ctx.storage.deleteAll();
  }
 }
 private persist(ws:WebSocket,p:Peer){ws.serializeAttachment?.(p)}
 private checkpoint(){
  if(!this.match||this.finish)return;
  const game=this.match,n=game.seq;
  // One SQLite row commits both the public chunk and its private recovery
  // point. Re-checkpointing at the same sequence must retain that chunk.
  const chunk=n===this.savedSeq?this.read(n):undefined;
  const frames=chunk?.frames??game.tape.frames.slice(this.savedSeq);
  const hashes=chunk?.hashes??game.tape.hashes.slice(this.savedSeq*3);
  this.write(n,{frames,hashes,recovery:{state:game.checkpoint(),counters:this.counters,
   snapshot:this.snapshot,from:this.snapshotSeq,life:this.life,opening:this.opening&&[...this.opening],earliest:this.earliest}});
  this.savedSeq=n;
  for(const [ws,p] of this.peers){
   delete p.inputs;delete p.reports;p.seq=n;this.persist(ws,p);
  }
 }
 private async recover(){
  const last=this.sql.exec<{data:string}>("SELECT data FROM tape WHERE n>=0 ORDER BY n DESC LIMIT 1").toArray()[0];
  const current=last&&JSON.parse(last.data).recovery;
  const {state,counters,snapshot,from}=current??{...this.privateRow(0),...this.privateRow(1)};
  if(current){
   this.life=current.life;this.earliest=current.earliest;
   if(current.opening)this.opening=new Set(current.opening);
  }
  const tape=this.readTape()!;
  this.log=tape.log;this.serial=Math.max(this.serial,this.life.serial??0,...this.log.map(m=>m.id));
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
  this.savedSeq=game.seq;
  // Reapply the sub-second suffix in arrival order per driver. Inputs in
  // the lead window and successful report votes belong to the same suffix.
  const end=Math.max(game.seq,...[...this.peers.values()].map(p=>p.seq??0));
  for(;;){
   for(const p of this.peers.values()){
    this.life.last=Math.max(this.life.last,p.last??0);
    for(const [at,seq,a,b,c] of p.inputs??[])if(at===game.seq){
     if(seq<at){game.late(p.member,seq);this.counters[p.member.seat].late++}
     else if(game.input(p.member,seq,[a,b,c])&&seq===0)this.opening?.delete(p.member.id);
    }
    for(const tick of p.reports??[])if(tick<=game.seq*3)game.report(p.member,tick,game.tape.hashes.slice(tick-60,tick));
   }
   if(game.seq===end)break;
   const frame=game.advance();if(!frame)throw Error("Invalid room suffix");
   for(const m of game.drivers)if(frame.idle&(1<<m.seat))this.counters[m.seat].idles++;
  }
  // Hibernating sockets keep their seats. A new process can have none.
  // In that case bots bridge the gap until a normal grant-based resume.
  const present=this.drivers();
  for(const m of drivers)if(!present.includes(m))game.away(m,"close");
  this.flush();
  if(game.ended)return this.seal();
  this.checkpoint();
  if(this.opening){
   if(!this.opening.size||Date.now()>=(this.life.startBy??0))this.begin();
  }else this.schedule(Date.now()+(game.seq?interval:1000));
 }
 private read(n:number){return JSON.parse(this.sql.exec<{data:string}>("SELECT data FROM tape WHERE n=?",n).toArray()[0]?.data??"null")}
 private write(n:number,value:unknown){this.sql.exec("INSERT OR REPLACE INTO tape VALUES(?,?)",n,JSON.stringify(value))}
 private broadcast(value:unknown){for(const ws of this.peers.keys())send(ws,value)}
 private drivers(){
  return [...this.peers.values()].filter(p=>p.member.seat>=0)
   .sort((a,b)=>Number(b.ticket?.role==="host")-Number(a.ticket?.role==="host")||a.member.id-b.member.id)
   .map(p=>p.member);
 }
 // Reserve before signing, so concurrent clicks cannot claim the same place.
 private freeSeat(jti?:string,host=false){
  const taken=new Set(this.drivers().map(m=>m.seat));
  // Preserve the host's place through a lobby reload, including a full queue.
  if(this.env&&!host&&![...this.peers.values()].some(p=>p.ticket?.role==="host"))taken.add(0);
  const holds=this.life.holds??{};
  for(const [i,h] of Object.entries(holds))if(h.until<=Date.now())delete holds[+i];
  if(jti)for(const [i,h] of Object.entries(holds))if(h.jti===jti)return +i;
  return Array.from({length:8},(_,i)=>i).find(i=>!taken.has(i)&&!this.life.agents?.[i]&&
   !holds[i]);
 }
 private get between(){return this.finish?.reason==="finish"&&!this.finish.split}
 private async crewAction(ticket:Ticket,url:URL){
  if(this.finish&&!this.between)return bad(410);
  const secret=secretFor(this.env!)!,room=ticket.room,jti=randomId(),exp=Date.now()+30*minute;
  const headers={"cache-control":"no-store"};
  if(url.pathname.endsWith("/redeem")){
   if(ticket.role!=="crew"||ticket.jti!==this.life.crew)return bad(403);
   if(this.peers.size+this.returning.size>=socketLimit)return bad(409);
   const seat=this.match?undefined:this.freeSeat();
   if(seat!==undefined){
    (this.life.holds??={})[seat]={jti,until:Date.now()+30000};
    this.saveLife();
   }
   const role=seat===undefined?"standby":"seat";
   return Response.json({ticket:await sign(secret,{room,role,jti,exp}),watch:seat===undefined},{headers});
  }
  if(ticket.role!=="host"||this.match||![...this.peers.values()].some(p=>p.ticket?.jti===ticket.jti))return bad(403);
  if(url.pathname.endsWith("/kick")){
   const id=Number(url.searchParams.get("id"));
   const target=[...this.peers].find(([,p])=>p.member.id===id&&p.ticket?.role==="seat");
   if(!target)return bad(404);
   (this.life.removed??=[]).push(target[1].ticket!.jti);
   this.saveLife();this.detach(target[0],"Seat removed");this.lobby();
   return new Response(null,{status:204});
  }
  this.life.crew=jti;this.life.crewExp=exp;this.saveLife();
  return Response.json({crew:await sign(secret,{room,jti,role:"crew",exp})},{headers});
 }
 // A signed host pass identifies its holder. The current room grant decides
 // who can act as host after a transfer, even if an old pass is replayed.
 private elect(){
  if(!this.env||this.match)return;
  const now=Date.now();
  if([...this.peers.values()].some(p=>p.ticket?.role==="host")){
   if(this.life.hostDue!==undefined){delete this.life.hostDue;this.saveLife()}
   return;
  }
  if(this.life.hostDue===undefined){
   if(!this.life.leader)return;
   this.life.hostDue=now+15000;this.saveLife();
  }
  if(this.life.hostDue>now){void this.arm();return}
  const next=[...this.peers].filter(([,p])=>p.ticket?.role==="seat"&&p.member.seat>=0&&p.ticket.exp>now)
   .sort(([,a],[,b])=>(a.connected??0)-(b.connected??0)||a.member.id-b.member.id)[0];
  if(!next){
   // No driver yet. Reconsider on the next lobby change without spinning alarms.
   if(this.life.hostDue){this.life.hostDue=0;this.saveLife()}
   return;
  }
  const [ws,p]=next,secret=secretFor(this.env)!;
  const host:Ticket={...p.ticket!,role:"host"};
  this.life.leader=host.jti;delete this.life.hostDue;
  p.ticket=host;this.persist(ws,p);this.saveLife();
  if(host.discord){
   void sign(secret,host).then(ticket=>{if(this.peers.get(ws)===p&&this.life.leader===host.jti)send(ws,{type:"promoted",ticket})});
   return;
  }
  const crew:Ticket={room:host.room,jti:this.life.crew!,role:"crew",exp:this.life.crewExp??this.life.born+30*minute};
  void Promise.all([sign(secret,host),sign(secret,crew)]).then(([ticket,invite])=>{
   if(this.peers.get(ws)===p&&this.life.leader===host.jti)send(ws,{type:"promoted",ticket,invite});
  });
 }
 private lobby(){
  this.elect();
  // A full lobby is a waiting list until the host starts this race.
  for(const [ws,p] of this.peers){
   if(p.ticket?.role!=="standby"||p.ticket.exp<=Date.now())continue;
   const seat=this.freeSeat();if(seat===undefined)break;
   p.member.seat=seat;p.ticket={...p.ticket,role:"seat"};this.persist(ws,p);
   void sign(secretFor(this.env!)!,p.ticket).then(ticket=>send(ws,{type:"promoted",ticket}));
  }
  if(this.life.hostDue===0)this.elect();
  const drivers=this.drivers(),host=this.env?[...this.peers.values()].find(p=>p.ticket?.role==="host")?.member.id:drivers[0]?.id;
  this.counters=Object.fromEntries(drivers.map(m=>[m.seat,this.counters[m.seat]??emptyStats()]));
  const loading=[...this.peers.values()].filter(p=>p.loading).map(p=>p.member.id);
  const seed=this.life.seed??0;
  if(this.life.night&&rejoin(this.life.night,this.peers.values()))this.saveLife();
  const night=this.life.night&&board(this.life.night,drivers);
  const format=night?upcoming(night):this.life.format??"prix";
  const machines=format==="demo"||format==="coop"?quayRigs(drivers,(this.life.round??1)+Number(this.between),format==="demo"):
   Array.from({length:8},(_,i)=>format==="rolling"?R.roles[(seed+i)%8]:garage[(seed+i)%garage.length].name);
  if(format==="xl")machines.fill("Yard flatbed");
  for(const [ws,p] of this.peers)send(ws,{type:"lobby",round:this.life.round??1,rematch:this.between,format,machines,loading,self:p.member,host,counters:host===p.member.id?this.counters:undefined,
   night,...(p.ticket?.discord?this.activity.roster(this.peers.values()):{}),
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
   const {frame,frames,hashes}=JSON.parse(row.data);
   tape.frames.push(...(frames??[frame]));tape.hashes.push(...hashes);
  }
  if(this.match){
   tape.frames.push(...this.match.tape.frames.slice(this.savedSeq));
   tape.hashes.push(...this.match.tape.hashes.slice(this.savedSeq*3));
  }
  if(meta.plan.version!=="row-gp/1"){
   const changes:Transfer[]=[];
   for(const row of this.sql.exec<{data:string}>("SELECT data FROM transfers ORDER BY n"))changes.push(JSON.parse(row.data));
   tape.transfers=changes;
   Object.assign(tape,assistance(tape.plan.seats,changes,tape.hashes.length));
  }
  return tape;
 }
 // Only public replay data leaves the working tables. Split long races
 // below the SQLite row limit. The room alarm removes every round together.
 private archive(){
  const round=this.life.round??1;
  const data=JSON.stringify(this.readTape()!);
  this.sql.exec("CREATE TABLE IF NOT EXISTS races (race INTEGER, part INTEGER, data TEXT NOT NULL, PRIMARY KEY(race,part))");
  for(let i=0;i<data.length;i+=250000)
   this.sql.exec("INSERT INTO races VALUES(?,?,?)",round,i,data.slice(i,i+250000));
  this.sql.exec("DELETE FROM tape");this.sql.exec("DELETE FROM transfers");
  this.life.round=round+1;
  this.finish=undefined;this.saved=this.sent=this.savedSeq=this.snapshotSeq=0;
  this.outstanding.clear();this.counters={};this.song=undefined;
 }
 private download(url:URL){
  const current=this.life.round??1,round=Number(url.searchParams.get("race")??current);
  if(!Number.isSafeInteger(round)||round<1||round>current)return bad(404);
  const tape=round===current?this.readTape():JSON.parse(this.sql.exec<{data:string}>(
   "SELECT data FROM races WHERE race=? ORDER BY part",round).toArray().map(r=>r.data).join("")||"null");
  if(!tape)return bad(404);
  return Response.json(tape,{headers:{"cache-control":"no-store","content-disposition":'attachment; filename="Right-of-Way.json"'}});
 }
 private async agentAction(ticket:Ticket,url:URL){
  const sponsor=[...this.peers.values()].find(p=>p.ticket?.jti===ticket.jti&&p.member.seat>=0);
  if(!sponsor||this.finish&&!this.between||ticket.role!=="host"&&ticket.role!=="seat")return bad(403);
  const agents=this.life.agents??={};
  if(url.pathname.endsWith("/kick-agent")){
   const seat=Number(url.searchParams.get("seat")),agent=agents[seat];
   if(!agent||ticket.role!=="host"&&ticket.jti!==agent.sponsor)return bad(403);
   delete agents[seat];this.saveLife();
   for(const [ws,p] of this.peers)if(p.ticket?.jti===agent.jti){
    this.detach(ws,"Seat removed");
    if(this.match){this.match.away(p.member,"close");this.flush()}
    else this.lobby();
   }
   if(this.match){if(this.match.ended)this.seal();else this.checkpoint()}
   return new Response(null,{status:204});
  }
  if(this.match)return bad(409);
  const now=Date.now(),history=this.life.sponsors??={};
  const recent=(history[ticket.jti]??[]).filter(t=>now-t<minute);
  if(recent.length>=3)return bad(429);
  const seat=this.freeSeat();
  if(seat===undefined)return bad(409);
  const jti=randomId(),exp=now+30*minute;
  history[ticket.jti]=[...recent,now];agents[seat]={jti,exp,sponsor:ticket.jti};this.saveLife();
  const pass=await sign(secretFor(this.env!)!,{room:ticket.room,role:"agent",seat,jti,
   exp,sponsor:ticket.jti,quota:agentQuota});
  return Response.json({seat,pass,exp,quota:agentQuota},{headers:{"cache-control":"no-store"}});
 }
 private agentSocket(ticket:Ticket,signature:string,headers:Headers){
  if(ticket.role!=="agent"||this.finish&&!this.between)return bad(403);
  const reservation=this.life.agents?.[ticket.seat];
  if(!reservation||reservation.jti!==ticket.jti||reservation.sponsor!==ticket.sponsor)return bad(403);
  const prior=[...this.peers].find(([,p])=>p.ticket?.jti===ticket.jti);
  if(!prior&&this.peers.size+this.returning.size>=socketLimit)return bad(409);
  let member=prior?.[1].member,at:number|undefined;
  if(this.match){
   if(!member){
    const back=this.match.resume(reservation.member!,ticket.seat,reservation.grant!,signature);
    if(!back)return bad(409);member=back.member;at=back.at;
   }
   if(member.signature!==signature||this.match.seats.watching(member))return bad(409);
  }else if(!member){
   if(this.serial>=256)return bad(409);
   member={id:++this.serial,seat:ticket.seat,signature,engine:engineOf(signature),agent:true};
   reservation.member=member.id;this.saveLife();
  }
  if(prior)this.detach(prior[0],"Agent reconnected");
  const peer:Peer=prior?.[1]??{ticket,member,since:Date.now(),count:0};
  const [client,ws]=Object.values(new WebSocketPair());
  this.ctx.acceptWebSocket(ws);this.peers.set(ws,peer);this.persist(ws,peer);
  if(this.match){
   this.attach(ws,peer);if(!prior)this.checkpoint();
   send(ws,{type:"start",plan:this.match.tape.plan,self:member,at,...this.catchUp()});
  }else{delete this.life.empty;this.saveLife();this.lobby()}
  return new Response(null,{status:101,headers,webSocket:client});
 }
 async fetch(req:Request){
  const url=new URL(req.url);
  if(req.method==="POST"&&url.pathname.startsWith("/discord/")&&this.env&&!this.expired)
   return this.ctx.blockConcurrencyWhile(()=>this.activity.register(req,this.env!,this.life,r=>this.fetch(r)));
  if(req.method==="POST"&&url.pathname==="/announce"&&this.env&&!this.expired)
   return this.activity.restore(req,this.life,this.peers.values(),()=>{if(!this.match)this.lobby()});
  if(req.method==="POST"&&url.pathname.startsWith("/init/")){
   if(this.life.room||this.expired)return bad(409);
   this.initialize();
   // Deal once per room so the lobby shows the actual starting rigs.
   this.life.seed=crypto.getRandomValues(new Uint32Array(1))[0];
   if(req.headers.has("X-Activity")){this.life.discord=req.headers.get("X-Activity")!;this.life.format="dash"}
   this.life.crew=req.headers.get("X-Crew")??undefined;
   this.life.crewExp=Number(req.headers.get("X-Crew-Expiry"))||this.life.born+30*minute;
   this.life.room=url.pathname.slice(6);this.saveLife();await this.arm();
   return new Response(null,{status:204});
  }
  const ticket:Ticket|undefined=JSON.parse(req.headers.get("X-Room-Claims")??"null");
  if(this.env&&(!ticket||!this.life.room||ticket.room!==this.life.room))return bad(410);
  const headers=new Headers();
  if(req.headers.get("Sec-WebSocket-Protocol")==="row.v1")headers.set("Sec-WebSocket-Protocol","row.v1");
  if(this.expired||Date.now()>=expires(this.life))return bad(410);
  if(ticket&&ticket.role!=="agent"&&ticket.discord!==this.life.discord)return bad(403);
  if(ticket?.discord&&url.pathname.endsWith("/invite"))return bad(403);
  if(ticket?.discord&&!this.life.leader&&ticket.role==="seat")ticket.role="host";
  if(ticket&&this.life.leader&&(ticket.role==="host"||ticket.role==="seat"))
   ticket.role=ticket.jti===this.life.leader?"host":"seat";
  if(ticket&&this.life.removed?.includes(ticket.jti))return bad(403);
  if(ticket&&url.pathname.endsWith("/status"))return this.finish&&!this.between?bad(410):
   this.peers.size+this.returning.size>=socketLimit?bad(409):new Response(null,{status:204});
  if(ticket?.role==="agent")return this.agentSocket(ticket,url.searchParams.get("sig")!,headers);
  if(ticket&&req.method==="POST")return url.pathname.endsWith("/kick-agent")||url.pathname.endsWith("/agent-pass")?
   this.agentAction(ticket,url):this.crewAction(ticket,url);
  if(url.pathname.endsWith("/tape"))return this.download(url);
  if(ticket?.role==="host"&&url.searchParams.has("watch"))return bad(403);
  if(this.finish&&!this.between||this.peers.size+this.returning.size>=socketLimit)return bad(409);
  const signature=url.searchParams.get("sig")!;
  if(url.searchParams.has("resume")){
   if(!this.match||ticket?.role==="spectator")return bad(409);
   const [client,ws]=Object.values(new WebSocketPair());
   const pending={ticket,signature,expires:Date.now()+3000};
   this.ctx.acceptWebSocket(ws);ws.serializeAttachment(pending);this.returning.set(ws,pending);void this.arm();
   send(ws,{type:"identify"});
   return new Response(null,{status:101,headers,webSocket:client});
  }
  if(this.serial>=256)return bad(409);
  const engine=engineOf(signature);
  const seats=this.drivers().map(m=>m.seat);
  if(ticket&&ticket.role!=="spectator"&&[...this.peers.values()].some(p=>p.ticket?.jti===ticket.jti))return bad(409);
  const seat=this.match||ticket?.role==="spectator"||ticket?.role==="standby"||url.searchParams.has("watch")?-1:this.freeSeat(ticket?.jti,ticket?.role==="host")??-1;
  if(seat>=0&&this.life.holds)delete this.life.holds[seat];
  if(seat<0&&ticket?.discord&&ticket.role==="seat")ticket.role="standby";
  if(seat<0&&this.peers.size-seats.length>=spectatorLimit)return bad(409);
  const member:Member={id:++this.serial,seat,engine,signature};
  if(ticket?.role==="host"&&!this.life.leader)this.life.leader=ticket.jti;
  const peer={ticket,member,connected:Date.now(),loading:url.searchParams.has("loading"),since:Date.now(),count:0};
  const [client,ws]=Object.values(new WebSocketPair());
  this.ctx.acceptWebSocket(ws);ws.serializeAttachment(peer);
  this.peers.set(ws,peer);
  if(this.match){
   this.log.push(member);this.saveRoster();
   this.attach(ws,peer);
   send(ws,{type:"start",plan:this.match.tape.plan,self:member,...this.catchUp()});
   if(this.song)send(ws,{type:"radio",...this.song});
  }else{delete this.life.empty;this.saveLife();this.lobby()}
  return new Response(null,{status:101,headers,webSocket:client});
 }
 async webSocketMessage(ws:WebSocket,raw:string|ArrayBuffer){
  if(this.expired)return;
  if(Date.now()>=expires(this.life))return this.expire();
  const p=this.peers.get(ws),sig=this.returning.get(ws);
  if((!p&&!sig)||this.finish&&!this.between)return;
  const now=Date.now();
  if(p&&now-p.since>=1000){p.since=now;p.count=0}
  const quota=p?.ticket?.role==="agent"?p.ticket.quota:{messages:48,bytes:4608};
  if((p&&++p.count>quota.messages)||typeof raw!=="string"||raw.length>quota.bytes||new TextEncoder().encode(raw).length>quota.bytes){
   this.returning.delete(ws);
   ws.close(1008,"Room limit");return;
  }
  if(p)this.persist(ws,p);
  let msg;
  try{msg=JSON.parse(raw)}catch{this.returning.delete(ws);ws.close(1008,"Invalid message");return}
  if(p&&msg?.type==="hype"){
   // A separate allowance keeps a burst from consuming driving packets.
   if(raw.length<=96&&!p.member.agent){
    p.count--;
    const call=relay(p,p.member.seat<0||!!this.match?.seats.watching(p.member),msg,now);
    if(call){this.persist(ws,p);this.broadcast(call)}
   }
   return;
  }
  if(p&&!messageTypes.has(msg?.type)){ws.close(1008,"Unknown message");return}
  if(!p){
   this.returning.delete(ws);
   const game=this.match!;
   const back=sig&&now<sig.expires&&msg?.type==="resume"&&
    (!this.env||sig.ticket?.jti===this.life.admitted?.[msg.id])&&game.resume(msg.id,msg.seat,msg.token,sig.signature);
   if(!back){send(ws,{type:"refused"});ws.close(1008,"Resume refused");return}
   const peer={ticket:sig.ticket,member:back.member,connected:now,since:now,count:0};
   this.peers.set(ws,peer);ws.serializeAttachment(peer);this.attach(ws,peer);
   this.checkpoint();
   send(ws,{type:"start",plan:game.tape.plan,self:back.member,at:back.at,...this.catchUp()});
   if(this.song)send(ws,{type:"radio",...this.song});
   return;
  }
  if(msg?.type==="ready"){
   if(p.loading){delete p.loading;this.persist(ws,p);if(!this.match)this.lobby()}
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
   if(this.opening||this.env&&p.ticket?.role!=="host"||this.drivers()[0]!==p.member)return;
   if(msg.type==="night"){choose(this.life,msg);this.saveLife();this.lobby();return}
   const night=this.life.night;
   if(!night&&msg.type==="format"&&msg.format==="xl"){
    this.life.format="xl";this.saveLife();this.lobby();return;
   }
   if(!night&&msg.type==="format"&&["prix","dash","sprint","rolling","demo"].includes(msg.format)){
    this.life.format=msg.format;this.saveLife();this.lobby();return;
   }
   if(this.between&&msg.round!==(this.life.round??1))return;
   if(msg.type!=="start"||[...this.peers.values()].some(peer=>peer.loading))return;
   if(msg.bots!==undefined&&!isBotPace(msg.bots))return;
   if(night){
    if(msg.format!==upcoming(night)||msg.revision!==night.revision||msg.round!==(this.life.round??1))return;
   }else if(msg.format==="xl"){
    if(this.drivers().length<2||msg.toys!==undefined)return;
   }else if(msg.format!==undefined&&!["prix","dash","sprint","rolling","demo"].includes(msg.format))return;
   if((msg.format==="demo"||msg.format==="coop")&&msg.toys!==undefined)return;
   if(msg.toys!==undefined&&(!isToyboxRule(msg.toys)||msg.toys!==toyRule(msg.format==="rolling",true)))return;
   await this.ctx.blockConcurrencyWhile(async()=>{
    this.hub=await roomHub();
    if(this.between)this.archive();
    const drivers=this.drivers();
    for(const m of drivers)this.counters[m.seat]??=emptyStats();
    if(night)beginNight(night);
    else this.life.format=msg.format??"prix";
    this.log=[...this.peers.values()].map(p=>p.member);
    const limit=msg.format==="dash"?720:msg.format==="sprint"?1800:36000;
    const seats=drivers.map(m=>m.seat);
    const rolling=msg.format==="rolling";
    const seed=this.life.seed??crypto.getRandomValues(new Uint32Array(1))[0];
    const plan=msg.format==="coop"?{version:"row-demo/1" as const,seed,seats,limit:10800}:
     msg.format==="demo"?{version:"row-demo/1" as const,seed,seats,limit:10800,rivals:"quays/1",round:this.life.round??1,...selection(roundSite(this.life.round??1))}:
     msg.format==="xl"?xlPlan(seed,seats):
     roomPlan(rolling,{seed,seats,limit:rolling?rollingLimit:limit},msg.bots??"steady",msg.toys);
    this.match=new Lockstep(plan,drivers,this.log);
    this.snapshot=this.match.race.snapshot();
    this.saveRoster();
    const grants=new Map(drivers.map(m=>[m,this.match!.seats.issue(m)]));
    for(const m of drivers)if(m.agent)this.life.agents![m.seat].grant=grants.get(m);
    this.life.admitted=Object.fromEntries([...this.peers.values()].filter(p=>p.ticket&&p.member.seat>=0)
     .map(p=>[p.member.id,p.ticket!.jti]));
    this.life.last=Date.now();this.life.hard=this.life.last+plan.limit*1000/60+5*minute;
    delete this.life.empty;
    this.life.startBy=this.life.last+8000;
    this.opening=new Set(drivers.map(m=>m.id));
    this.earliest=Date.now()+1000;
    this.saveLife();this.checkpoint();await this.arm();
    // Commit the roster before acknowledging the start.
    await this.ctx.storage.sync();
    for(const [client,peer] of this.peers){
     this.attach(client,peer);send(client,{type:"start",round:this.life.round??1,plan,self:peer.member,token:peer.member.agent?undefined:grants.get(peer.member),seq:0,frames:[]});
    }
    // Input 0 is the existing clients' acknowledgement. Bound the wait so
    // a connected but unresponsive driver cannot hold the room forever.
    // The shared alarm covers drivers who never acknowledge.
   });
   return;
  }
  const game=this.match;
  if(p.member.seat<0||game.seats.watching(p.member))return;
  if(msg.type==="radio"){
   if(p.member.agent)return;
   // Ephemeral host announcements. No roster, checkpoint or tape writes.
   if(p.member.seat!==game.tape.plan.seats[0]||!isStation(msg.station)||
      typeof msg.track!=="string"||!/^[a-z0-9.-]{1,96}$/.test(msg.track))return;
   this.song={station:msg.station,track:msg.track,startTick:game.seq*3};
   this.broadcast({type:"radio",...this.song});
   return;
  }
  if(msg?.type==="input"){
   if(game.input(p.member,msg.seq,msg.keys,()=>{
    p.last=this.life.last=now;
    this.counters[p.member.seat].late++;
    (p.inputs??=[]).push([game.seq,msg.seq]);this.persist(ws,p);
   })){
    p.last=this.life.last=now;
    (p.inputs??=[]).push([game.seq,msg.seq,...msg.keys]);this.persist(ws,p);
    if(msg.seq===0)this.ready(p.member.id);
   }
   return;
  }
  if(msg?.type==="away"){this.detach(ws);game.away(p.member,"hidden")}
  else if(msg?.type==="hash"){
   if(!game.report(p.member,msg.end,msg.hashes))return;
   if(!game.ended&&msg.hashes.every((h:string,i:number)=>h===game.tape.hashes[msg.end-60+i])){
    (p.reports??=[]).push(msg.end);this.persist(ws,p);
    this.flush();return;
   }
  }
  else if(msg?.type==="confirm"){if(!game.confirm(p.member,msg.tick,msg.hash))return}
  else return;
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
  delete this.life.startBy;this.checkpoint();
  this.schedule(Math.max(this.earliest,Date.now()+interval));
 }
 private schedule(due:number){
  this.clock.at(due,()=>this.pulse(due).catch(()=>this.seal("room error")));
 }
 private async pulse(due:number){
  if(this.finish||this.expired)return;
  if(Date.now()>=expires(this.life))return this.expire();
  const game=this.match!,frame=game.advance();
  if(!frame){
   this.clock.at(Date.now()+2500,()=>{game.drainTimeout();this.seal()});
   return;
  }
  for(const m of game.drivers)if(frame.idle&(1<<m.seat))this.counters[m.seat].idles++;
  if(game.seq%100===0)for(const [ws,p] of this.peers)if(p.member.seat>=0){
   p.probe=Date.now();send(ws,{type:"probe",at:p.probe});
  }
  if(game.seq%20===0){this.snapshot=game.race.snapshot();this.snapshotSeq=game.seq}
  if(game.seq%20===0)this.checkpoint();
  else for(const [ws,p] of this.peers){p.seq=game.seq;this.persist(ws,p)}
  await this.hub!.publish(frame);
  if(this.finish)return;
  this.flush();
  if(game.ended)return this.seal();
  this.schedule(Math.max(Date.now(),due+interval));
 }
 private seal(reason?:string){
  if(this.finish)return;
  this.clock.stop();this.checkpoint();
  const game=this.match!;
  if(reason)game.stop(reason);
  this.flush();
  this.finish={assisted:game.tape.assisted,awayTicks:game.tape.awayTicks,reason:game.tape.reason,split:game.tape.split,unreported:game.tape.unreported};
  this.finish.counters=this.counters;
  this.write(-2,this.finish);
  const play=game.highlights.result(game.race,game.tape);
  if(this.between&&this.life.night)score(this.life.night,this.life.round??1,game.race,game.drivers,play,this.life.admitted);
  this.sql.exec("DELETE FROM recovery WHERE id<2");this.saveLife();
  for(const [ws,p] of this.peers)send(ws,{type:"end",round:this.life.round??1,...this.finish,play,
   counters:p.member.id===game.drivers[0].id?this.counters:undefined});
  if(!this.between)return;
  for(const off of this.off.values())off();
  this.off.clear();this.hub=undefined;this.match=undefined;
  for(const ws of this.returning.keys())ws.close(1000,"Race finished");
  this.returning.clear();
  for(const [ws,p] of this.peers){
   delete p.seq;delete p.last;delete p.inputs;delete p.reports;this.persist(ws,p);
  }
  delete this.life.startBy;delete this.life.admitted;
  this.life.last=Date.now();this.life.hard=Math.min(this.life.last+5*minute,this.life.born+30*minute);
  this.saveLife();void this.arm();this.lobby();
 }
 private detach(ws:WebSocket,reason="Left room"){
  if(this.peers.get(ws)?.ticket?.role==="host")this.life.hostDue=Date.now()+15000;
  this.returning.delete(ws);
  ws.close(1000,reason);
  this.off.get(ws)?.();this.off.delete(ws);this.peers.delete(ws);
 }
 webSocketClose(ws:WebSocket){
  const peer=this.peers.get(ws);this.detach(ws);
  if(!peer||this.finish&&!this.between)return;
  if(peer.ticket?.role==="host")this.saveLife();
  if(!this.match){if(!this.peers.size){this.life.empty=Date.now();this.saveLife();void this.arm()}this.lobby()}
  else if(peer.member.seat>=0){
   this.match.away(peer.member,"close");this.flush();
   if(this.match.ended)this.seal();else this.checkpoint();
  }
 }
 webSocketError(ws:WebSocket){this.webSocketClose(ws)}
}
