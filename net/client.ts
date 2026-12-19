import type {BotPace} from "../bot-pace";
import {toyRule} from "../toybox/rules";
import type {NowPlaying} from "../radio/model";
import {roomVersion,type Resync,type Assistance,lead,reportTicks,type Frame,type Member,type Split,type Plan} from "./protocol";
import {signature} from "./signature";
import {InputWindow} from "./input-window";
import type {CatchUp} from "./game";
import type {createLiveGame} from "./simulation";
import type {NightCommand,NightLobby} from "./protocol";
import type {Choice,Format} from "../night/playlist";

export type Lobby=NightLobby & {proxyCount?:number,names?:Record<number,string>,rematch:boolean,round:number,format:string,machines:string[],loading:number[],self:Member,members:Member[],host:number,counters?:import("./protocol").Counters};
type Grant={id:number,seat:number,token:string};
type Start={token?:string,seq:number,at?:number,self:Member,plan:Plan,snapshot?:CatchUp["snapshot"],frames:Frame[],hash?:string};
export type Result={round?:number,play?:import("../highlights/tape").Play,reason:string,split?:Split,counters?:Lobby["counters"]}&Partial<Assistance>;
export function roomStart(format:Format|"xl",bots:BotPace,toysOn:boolean){
 if(format==="xl")return {type:"start",format};
 const toys=toyRule(format==="rolling",toysOn&&format!=="demo"&&format!=="coop");
 return {type:"start",format,bots,...(toys?{toys}:{})};
}
export function connectRoom(code:string,ticket:string,input:()=>number,
 events:{calls?:import("../hype/room").RoomCalls,prepare?:()=>Promise<void>,promoted?:(ticket:string,invite?:string)=>void,radio?:(msg:NowPlaying)=>void,lobby:(info:Lobby)=>void,start:(me:Member,game:ReturnType<typeof createLiveGame>)=>void,frame:(seat:number,idle:boolean)=>void,end:(r:Result)=>void}){
 let runtime:typeof import("./simulation");
 let race:ReturnType<typeof createLiveGame>;
 const url=new URL("/room/"+code,location.href);
 url.protocol=location.protocol==="https:"?"wss:":"ws:";
 url.searchParams.set("v",roomVersion);
 url.searchParams.set("sig",signature());
 if(new URLSearchParams(location.search).has("watch"))url.searchParams.set("watch","1");
 const storage=roomVersion+"/"+code;
 let grant:Grant|undefined,ws:WebSocket,first=0,retries=0;
 function remember(value?:Grant){
  grant=value;
  if(globalThis.ROW_HOSTED&&window.rowActivity)return;
  try{if(value)sessionStorage.setItem(storage,JSON.stringify(value));else sessionStorage.removeItem(storage)}catch{}
 }
 if(!(globalThis.ROW_HOSTED&&window.rowActivity)&&!url.searchParams.has("watch"))try{grant=JSON.parse(sessionStorage.getItem(storage)??"null")}catch{}
 const send=(msg:unknown)=>ws.send(JSON.stringify(msg));
 const calls=events.calls;
 calls?.bind(id=>{if(!ended&&ws?.readyState===WebSocket.OPEN)send({type:"hype",id})});
 const hashes:string[]=[],latency:number[]=[],sent=new Map<number,number>();
 let revision:number|undefined;
 let round=1,finished=false,seat=-1,ended=false,idles=0,rtt=0;
 let timing=new InputWindow(),next=0;
 function stop(result:Result){
  if(ended)return;
  ended=true;remember();calls?.dispose();events.end(result);ws.close();
 }
 function sample(seq:number){
  if(seat<0||seq<first||seq*3>=race.plan.limit)return;
  const key=input(),held=key&race.heldMask;
  sent.set(seq,performance.now());
  send({type:"input",seq,keys:[key,held,held]});
 }
 function begin(msg:Start){
  if(msg.plan.version==="row-gp/1")throw Error("Archive only");
  if(finished){
   finished=false;hashes.length=latency.length=idles=0;
   race=runtime.createLiveGame(msg.plan);
  }else if(!race)race=runtime.createLiveGame(msg.plan);
  else if(JSON.stringify(race.plan)!==JSON.stringify(msg.plan))throw Error("Room plan changed");
  seat=msg.self.seat;
  if(msg.token)remember({id:msg.self.id,seat,token:msg.token});
  first=msg.at??msg.seq;retries=0;sent.clear();
  timing=new InputWindow();
  if(msg.snapshot){
   const {matched,suffix}=runtime.catchUp(race,{...msg,snapshot:msg.snapshot});
   if(!matched)throw Error("Room catch-up differs");
   hashes.length=msg.seq*3-suffix.length;hashes.push(...suffix);
  }
  events.start(msg.self,race);
  runtime.voice?.room(race,seat,true);
  if(document.hidden&&grant)return leave();
  for(next=first;next<msg.seq+lead;next++)sample(next);
  calls?.start(msg.self);
 }
 function correct(msg:CatchUp & {rule:Resync}){
  const {suffix}=runtime.catchUp(race,msg);
  hashes.splice(hashes.length-suffix.length,suffix.length,...suffix);
  runtime.voice?.room(race,seat,true);
  // Report the local result of restore + replay, never echo the host hash.
  if(hashes.length!==msg.rule.confirmTick)throw Error("Out of order correction");
  send({type:"confirm",tick:hashes.length,hash:race.fingerprint()});
 }
 function play(frame:Frame){
  const sentAt=sent.get(frame.seq);
  if(sentAt!==undefined){latency.push(performance.now()-sentAt);sent.delete(frame.seq)}
  const idle=seat>=0&&!!(frame.idle&(1<<seat));
  if(idle)idles++;
  if(seat>=0){
   // On growth fill both slots. On a downshift the target is already
   // queued, so don't resample it or consume a pending one-shot action.
   const target=timing.target(frame,seat);
   while(next<=target)sample(next++);
  }
  hashes.push(...race.play(frame));
  if(seat>=0&&hashes.length>first*3&&hashes.length%reportTicks===0)send({type:"hash",end:hashes.length,hashes:hashes.slice(-reportTicks)});
  events.frame(seat,idle);
  runtime.voice?.room(race,seat);
 }
 let me:Member;
 function open(){
  if(ended||ws&&ws.readyState!==WebSocket.CLOSED)return;
  const address=new URL(url);
  if(grant)address.searchParams.set("resume","1");
  if(events.prepare&&!runtime)address.searchParams.set("loading","1");
  ws=new WebSocket(address,["row.v1","row.auth."+ticket]);
  let probe:number|undefined;
  function ping(){
   if(probe!==undefined)return;
   probe=performance.now();send({type:"ping"});
  }

  const pending:MessageEvent[]=[];
  const receive=(e:MessageEvent)=>{
   if(ended||ws.readyState!==WebSocket.OPEN)return;
   try{
    const msg=JSON.parse(e.data);
    // Expired speech must never queue up behind asset loading or stop a race.
    if(msg.type==="hype"){
     if(!pending.length)try{calls?.hear(msg)}catch{/* Cosmetic only. */}
     return;
    }
    // Late spectators can receive a snapshot while their scene is loading.
    if(!runtime&&(pending.length||msg.type==="start")){pending.push(e);return}
    switch(msg.type){
     case "identify":send({type:"resume",...grant});break;
     case "refused":stop({reason:"Seat unavailable"});break;
     case "pong":
      if(probe!==undefined){
       rtt=performance.now()-probe;probe=undefined;
       timing.roundTrip(rtt);
      }
      if(msg.at!==undefined)send({type:"echo",at:msg.at});
      break;
     case "probe":send({type:"echo",at:msg.at});break;
     case "promoted":ticket=msg.ticket;events.promoted?.(ticket,msg.invite);break;
     case "lobby":
      if(globalThis.ROW_HOSTED&&window.rowActivity?.session)window.rowActivity.session.lobby(msg);
      if(globalThis.ROW_HOSTED&&window.rowActivity?.session)Object.assign(window.rowActivity.session.names,msg.names);
      round=msg.round;revision=msg.night?.revision;events.lobby(msg);calls?.lobby(msg);break;
     case "radio":queueMicrotask(()=>events.radio?.(msg));break;
     case "start":me=msg.self;begin(msg);break;
     case "resync":correct(msg);break;
     case "watch":remember();seat=-1;events.start({...me,seat},race);calls?.start({...me,seat});runtime.voice?.room(race,seat,true);break;
     case "frame":
      play(msg.frame);
      if(seat>=0&&msg.frame.seq%10===0)ping();
      break;
     case "end":
      if(msg.reason!=="finish"||msg.split){stop(msg);break}
      finished=true;remember();sent.clear();calls?.end();events.end(msg);break;
    }
   }catch(e){stop({reason:String(e)})}
  };
  ws.onmessage=receive;
  ws.onopen=()=>{
   if(globalThis.ROW_HOSTED&&window.rowActivity?.session)window.rowActivity.negotiated=ws.protocol==="row.v1";
   if(!grant)ping();
   if(runtime)return;
   void prepare().then(()=>{
    if(ended||ws.readyState!==WebSocket.OPEN)return;
    send({type:"ready"});
    for(const event of pending)receive(event);
    pending.length=0;
   }).catch(()=>stop({reason:"assets"}));
  };
  ws.onclose=e=>{
   if(ended)return;
   // Browsers hide HTTP errors during the WebSocket handshake behind 1006.
   if(e.code===1013)return stop({reason:"offline_fallback"});
   if(e.reason==="room_expired"||e.reason==="Seat removed")return stop({reason:e.reason});
   if(!grant||retries>=8)return stop({reason:"disconnected"});
   if(!document.hidden)setTimeout(rejoin,Math.min(2000,150*2**retries++));
  };
 }
 function rejoin(){if(grant&&runtime&&!document.hidden)open()}
 function leave(){
  if(!grant||ws.readyState!==WebSocket.OPEN)return;
  send({type:"away"});ws.close();
 }
 if(globalThis.ROW_HOSTED&&window.rowActivity?.session){
  const {signal}=window.rowActivity.session;
  signal.addEventListener("abort",()=>{ended=true;remember();calls?.dispose();ws?.close()},{once:true});
  document.addEventListener("visibilitychange",()=>document.hidden?leave():rejoin(),{signal});
  window.addEventListener("pagehide",leave,{signal});
  window.addEventListener("pageshow",rejoin,{signal});
 }else{
  document.addEventListener("visibilitychange",()=>document.hidden?leave():rejoin());
  window.addEventListener("pagehide",()=>{leave();ws.close()});
  window.addEventListener("pageshow",rejoin);
 }
 async function prepare(){
  const [simulation]=await Promise.all([import("./simulation"),events.prepare?.()]);
  runtime=simulation;
 }
 if(grant||!events.prepare)void prepare().then(open).catch(()=>{calls?.dispose();events.end({reason:"assets"})});
 else open();
 return {format:(format:string)=>send({type:"format",format}),
  night:(choice:Choice)=>send({type:"night",round,revision:revision??0,...choice} satisfies NightCommand),
  start:(format:Format|"xl",bots:BotPace,toysOn=true)=>send({...roomStart(format,bots,toysOn),round,revision}),
  radio:(song:NowPlaying)=>{if(!ended&&ws.readyState===WebSocket.OPEN)send({type:"radio",...song})},
  stats:()=>({hashes,latency,idles,rtt,seat,ended:ended||finished,tick:race?.tick??0})};
}
