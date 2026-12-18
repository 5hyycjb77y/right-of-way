import {newMatch} from "../spine/match";
import {decode,digest,checkpoint} from "../spine/history";
import {roster} from "../spine/bots";
import {seatDef} from "../seats";
import {validateArena} from "../spine/record";
// Fixed local regression tapes, selected by the harness. No file/network IO.
export async function verify(text:string){
 const tape=JSON.parse(text,decode),crews=roster();
 for(const [i,c] of crews.entries()){
   const r=tape.roster[i];if(r.id!==c.id)throw Error("Wrong roster");
   c.human=r.human;c.def=seatDef(r.type,tape.map);c.mast=c.def.mast?.loweredTop??0;
 }
 const g=await newMatch(tape.seed,crews,undefined,tape.worker,tape.options);
 try{
   validateArena(tape,g.m);g.warmup();
   for(const f of tape.inputs){
     if(tape.map==="works")await g.prepareFrame(f);
     await g.step(f,true);
     if(g.m.tick%300===0&&digest(g.m.hashes.at(-1))!==digest(tape.hashes[g.m.tick/300-1]))throw Error("Mismatch at tick "+g.m.tick);
   }
   const final=checkpoint(g.m);
   if(digest(final)!==digest(tape.final)||digest(g.m.log)!==digest(tape.events))throw Error("Final state or event mismatch");
   return {ticks:g.m.tick,hashes:g.m.hashes.length,events:g.m.log.length,final:final.continuation};
 }finally{g.close()}
}
