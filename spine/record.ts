import {checkpoint} from "./history";
import type {Match} from "./contract";
import {TRAP_RECEIPTS} from "../mech/replay-worker";
import {CLASSIC_REPLAY, SURF_REPLAY, replayPhysics} from "../physics/surface";

/** The save button and the Chrome endurance run use the very same wire format. */
export function saveRecord(m:Match){
 const format=m.state.options.physics===undefined?CLASSIC_REPLAY:SURF_REPLAY;
 replayPhysics(format,m.state.options.physics);
 return {format,seed:m.seed,map:m.state.options.map,mapSha:m.state.mapSha,options:m.state.options,
  roster:m.crews.map(c=>({id:c.id,human:c.human,type:m.state.fleet?.original[c.id]??c.def.type})),
  inputs:m.inputs,worker:m.workerResults,...(m.workerResults.length?{workerSchema:TRAP_RECEIPTS}:{}),hashes:m.hashes,events:m.log,
  policy:m.state.policy,final:checkpoint(m)};
}

/** Reject a substituted map or model before consuming a single control. */
export function validateArena(record:ReturnType<typeof saveRecord>,m:Match){
 replayPhysics(record.format,record.options.physics);
 const {map,mapSha}=checkpoint(m);
 if((record.format!==CLASSIC_REPLAY&&record.format!==SURF_REPLAY)||record.map!==map||record.options.map!==map||
    record.mapSha!==mapSha||!record.final||record.final.map!==map||record.final.mapSha!==mapSha||
    record.hashes.some(h=>h.map!==map||h.mapSha!==mapSha))
  throw Error("Replay arena or starting model does not match this build.");
}
