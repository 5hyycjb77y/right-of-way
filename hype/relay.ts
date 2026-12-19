import type {CrewCall,Member} from "../net/protocol";
import {allowed,hornDelay} from "./model";

// Stored only in the existing WebSocket attachment, never on the Member
// (the roster is also part of the replay). Account in whole milliseconds.
export type Bucket={at:number,credit:number,hornAt?:number};
const cost=1500,capacity=3*cost;
export function relay(peer:{member:Member,bucket?:Bucket},watching:boolean,
 message:unknown,now:number):CrewCall|undefined{
 if(peer.member.agent||!message||typeof message!=="object"||Array.isArray(message)||
    !("type" in message)||message.type!=="hype"||!("id" in message)||Object.keys(message).length!==2)return;
 const id=message.id;
 if(!allowed(id,watching))return;
 const b=peer.bucket??={at:now,credit:capacity};
 if(id==="horn"&&b.hornAt!==undefined&&now-b.hornAt<hornDelay)return;
 const credit=Math.min(capacity,b.credit+Math.max(0,now-b.at));
 if(credit<cost)return;
 b.credit=credit-cost;b.at=Math.max(b.at,now);
 if(id==="horn")b.hornAt=now;
 return {type:"hype",id,from:peer.member.id,seat:watching?-1:peer.member.seat};
}
