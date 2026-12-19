import {DEFAULT_SETTINGS,asRevision} from "../../../moves-answer/packages/bim-kernel/src/index";
import {SyncHub,type HubConnection} from "../../../moves-answer/packages/bim-sync/src/hub";
import {Sequencer} from "../../../moves-answer/packages/bim-sync/src/sequencer";
import {InMemoryCommitStore} from "../../../moves-answer/packages/bim-sync/src/store";
import type {Frame} from "../net/protocol";

// Public clients never send raw engine messages. Only the room can speak as
// referee. One compact presence note carries all 24 controls (max 200 chars).
export async function roomHub(){
 const model={modelId:"row",revision:asRevision(0),elements:{},connections:[],settings:DEFAULT_SETTINGS};
 const hub=new SyncHub(await Sequencer.start(new InMemoryCommitStore(model)));
 const ref={id:"referee",send(){}},actor={id:ref.id,name:"Referee",kind:"human"};
 hub.join(ref,{actorId:ref.id,canWrite:false});
 return {
  attach(id:string,send:(frame:Frame)=>void){
   const peer:HubConnection={id,send(data){
    const msg=JSON.parse(data);
    if(msg.type==="presence"&&msg.connectionId===ref.id)send(JSON.parse(msg.presence.activity.note));
   }};
   hub.join(peer,{actorId:id,canWrite:false});
   return ()=>hub.leave(peer);
  },
  async publish(frame:Frame){
   const note=JSON.stringify(frame);
   if(note.length>200)throw Error("Frame exceeds working note");
   await hub.handle(ref,JSON.stringify({type:"presence",presence:{actor,activity:{kind:"working",note}}}));
  }
 };
}
