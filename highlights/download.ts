import {authorize} from "../net/invite";
import type {Tape} from "../net/protocol";

// A missing optional replay must not open a connection error over a new race.
export async function resultTape(code:string,ticket:string,round:number,signal:AbortSignal):Promise<Tape>{
 const response=await fetch("/room/"+code+"/tape?race="+round,{headers:authorize(ticket),signal});
 if(!response.ok)throw Error("Replay unavailable");
 const tape:Tape=await response.json();
 if(tape.reason!=="finish"||tape.split)throw Error("No sealed result");
 return tape;
}
