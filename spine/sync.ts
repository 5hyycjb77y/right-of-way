import type {Command,ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {AgentSession,agentActor,InMemoryBranchHost,SyncClient,type CommitOutcome} from "../../../moves-answer/packages/bim-sync/src/index";
import {lookNotes,receiveLooks,type CrewLooks} from "../crew-state";
import type {CrewState} from "./contract";
import {encode,decode} from "./history";
import {snapshotInputFrame} from "./input-frame";
import {installFirstPartyPacks} from "../../../moves-answer/packages/bim-kernel/src/packs";
import {CIVIL_PACK} from "../../../moves-answer/packages/bim-pack-civil/src/pack";

export interface InputBundle { readonly firstTick:number; readonly ticks:readonly Readonly<Record<string,unknown>>[] }
/** Build a bounded 3-tick transport packet without changing the canonical per-tick replay log. */
export function inputBundles(frames:readonly Readonly<Record<string,unknown>>[],firstTick=0):InputBundle[]{
 const out:InputBundle[]=[];
 for(let i=0;i<frames.length;i+=3)out.push({firstTick:firstTick+i,ticks:frames.slice(i,i+3)});
 return out;
}

export async function connect(model:ModelState,crewIds:string[],looks?:CrewLooks){
 // The protocol validates unbound commands before prediction. Register Civil in
 // this isolated host as well as binding it to the yard's ModelState.
 installFirstPartyPacks([CIVIL_PACK]);
 const {main:{hub}}=await InMemoryBranchHost.start(model);
 const actor=agentActor("arena","referee","Yard referee");
 let n=0;
 const metrics={sent:0,received:0,referee:0,commits:0,bundles:0,bundledTicks:0};
 // Working notes have a 200-character limit. Carry inputs on a separate local
 // game channel and keep the most recently acknowledged packet for inspection.
 const roster=new Set(crewIds);
 let lastPacket:InputBundle|undefined;
 function receiveInputs(wire:string) {
  const packet:InputBundle=JSON.parse(wire,decode);
  if(!packet||!Number.isSafeInteger(packet.firstTick)||packet.firstTick!==metrics.bundledTicks||
     !Array.isArray(packet.ticks)||packet.ticks.length!==3)
    throw Error("Noncontiguous or incomplete crew input bundle");
  const ticks=packet.ticks.map(frame=>Object.freeze({...snapshotInputFrame(frame,roster,true)}));
  lastPacket=Object.freeze({firstTick:packet.firstTick,ticks:Object.freeze(ticks)});
  metrics.bundles++;metrics.bundledTicks+=packet.ticks.length;
 }
 const ref=await AgentSession.open({actor,modelId:model.modelId,url:"ws://localhost/sync",token:"local-in-page",
  socketFactory(_url,h){
   const conn={id:"referee",send(data:string){if(data.includes('"type":"presence"'))metrics.referee++;h.onMessage(data)}};
   hub.join(conn,{actorId:actor.id,canWrite:true});queueMicrotask(()=>h.onOpen());
   return {send(data){void hub.handle(conn,data)},close(){hub.leave(conn)}};
  }});
 const wardrobes=crewIds.map(()=>receiveLooks());
 const clients=await Promise.all(crewIds.map((id,seat)=>new Promise<SyncClient>((ready,fail)=>{
  const conn={id:"crew-"+id,send:(data:string)=>client.receive(data)};
  const client:SyncClient=new SyncClient({send:data=>{void hub.handle(conn,data)},close:()=>hub.leave(conn)},
    {id,name:id,kind:"human"},{onStatus:s=>{if(s==="live"&&client.confirmedModel())ready(client)},
     onPresence:(_id,p)=>{if(p?.activity.kind==="working"&&(!p.activity.note.startsWith("rw-kit|")||!wardrobes[seat]!.receive(p.actor.id,p.activity.note)))metrics.received++},onDenied:msg=>fail(Error(msg))},
     60000,{modelId:model.modelId,clientSessionId:"crew-"+id,meter:null});
  hub.join(conn,{actorId:id,canWrite:true});client.opened();
 })));
 if(looks){
  for(const [i,id] of crewIds.entries())for(const note of lookNotes(looks[id]!))clients[i]!.publishPresence({kind:"working",note});
 }
 return {metrics,
  get confirmedLooks(){return wardrobes.map(row=>Object.fromEntries(row.verified))},
  async apply(commands:readonly Command[],crew?:string){
   if(crew && !crewIds.includes(crew))throw Error("Unknown crew");
   for(const command of commands){
    const answer=await ref.edit(command,{idempotencyKey:"row-"+(++n)+"-"+(crew??"system")});
    if(answer.status!=="saved")throw Error(command.type+" · "+answer.message);
    if(clients.some(c=>c.confirmedRevision()!==answer.revision))throw Error("Missing commit broadcast");
    metrics.commits++;
   }
   return {model:ref.model(),seq:ref.revision()};
  },
  presence(crews:CrewState[]){
   // The protocol's working note is a bounded game-side envelope. This does not extend its schema.
   for(const [i,c] of crews.entries()){
    const p=c.pose;
    clients[i]!.publishPresence({kind:"working",note:JSON.stringify(["row",p.x,p.y,p.z,p.h,p.level,c.v])});
    metrics.sent++;
   }
  },
 inputBundle(bundle:InputBundle){
  if(bundle.ticks.length!==3)throw Error("Input packet must contain exactly three ticks");
  receiveInputs(JSON.stringify(bundle,encode));
 },
 get lastPacket(){return lastPacket},
  close(){for(const c of clients)c.dispose();ref.close()}
 };
}
