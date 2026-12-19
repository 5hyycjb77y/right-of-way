import {roster} from "../spine/bots";
import {HASH_EVERY,type Match} from "../spine/contract";
import {checkpoint,digest} from "../spine/history";
import {newMatch} from "../spine/match";
import {saveRecord,validateArena} from "../spine/record";
import {seatDef} from "../seats";
import type {createView} from "../view";
import {pick} from "./pick";
import {yieldFrame,type Highlight} from "./player";

type YardView=Pick<ReturnType<typeof createView>,"draw"|"dispose">;

// Only the finished match supplies evidence. Seeking and rendering own a separate
// referee, in-memory hub, worker receipt reader and camera on each viewing.
export function yardHighlight(result:Match,viewFor:(canvas:HTMLCanvasElement,m:Match)=>YardView):Highlight|undefined{
 if(result.replay||result.tick!==result.inputs.length)return;
 const moment=pick({mode:"yard",seed:result.seed,endTick:result.tick,spine:result.log,
  crewIds:result.crews.map(c=>c.id),rigs:result.crews.map(c=>c.def.type)})[0];
 if(!moment)return;
 const tape=saveRecord(result);
 return {moment,async open(canvas,signal){
  signal.throwIfAborted();
  const crews=roster();
  for(const [i,c] of crews.entries()){
   const r=tape.roster[i];
   if(r?.id!==c.id)throw Error("Highlight roster differs");
   c.def=seatDef(r.type,tape.map);c.human=r.human;c.mast=c.def.mast?.loweredTop??0;
  }
  const game=await newMatch(tape.seed,crews,undefined,tape.worker,tape.options);
  const {m}=game;
  async function advance(tick:number){
   let slice=performance.now();
   while(m.tick<tick){
    signal.throwIfAborted();
    const input=tape.inputs[m.tick];
    if(tape.map==="works")await game.prepareFrame(input);
    await game.step(input,true);
    if(m.tick===moment.tick+1&&moment.fact.sources.some(s=>digest(m.log[s.ordinal])!==digest(s.row)))
     throw Error("Yard highlight evidence differs");
    if(m.tick%HASH_EVERY===0&&digest(m.hashes.at(-1))!==digest(tape.hashes[m.hashes.length-1]))
     throw Error("Yard highlight differs at tick "+m.tick);
    if(m.tick<tick&&performance.now()-slice>=10){await yieldFrame(signal);slice=performance.now()}
   }
   signal.throwIfAborted();
  }
  try{
   validateArena(tape,m);
   await advance(moment.startTick);
   const view=viewFor(canvas,m);
   return {
    async draw(tick){
     await advance(tick);
     if(tick===tape.inputs.length&&digest(checkpoint(m))!==digest(tape.final))throw Error("Yard highlight result differs");
     view.draw(m,[crews[moment.seat].id],!!m.state.outage);
    },
    close(){try{view.dispose()}finally{game.close()}}
   };
  }catch(error){game.close();throw error}
 }};
}
