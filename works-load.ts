import {createWorksToys} from "./works/toys";
import type {CrewState,Input,Match,LogEntry} from "./spine/contract";
import {crewBoxes} from "./mech/bodies";

// The automatic duty cycle holds all six available channels continuously.
// Only the equipment targets change. The host still steps the complete game,
// including eight live sweeps, reducer, sync, ordered log and checkpointing.
export function createLoadYard(m:Match){
 const rig=createWorksToys(m.model);
 for(const [id,pose] of rig.match.mech)m.mech.set(id,pose);
 let live=rig.obstacles();
 const state=m.state.worksYard={scheduled:"",clock:0};
 function advance(){
  if(m.tick!==rig.match.tick)throw Error("Yard clock diverged");
  rig.match.model=m.model;
  const step=rig.step(m.crews.flatMap(crewBoxes));
  if(step.capacityRefused.length||!step.scheduled)throw Error("Six-driver cycle interrupted");
  live=step.obstacles;
  state.scheduled=step.scheduled;state.clock=rig.match.tick;
  for(const e of step.logs)m.log.push(e as LogEntry);
 }
 return {state,advance,stats:rig.stats,obstacles:()=>live,canDrive:(c:CrewState)=>rig.loader.driveAllowed(c.id),
  action(c:CrewState,_i:Input){
   m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:"Automatic six-rig cycle in progress"}});
  }};
}
