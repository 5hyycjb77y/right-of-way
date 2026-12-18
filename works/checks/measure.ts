import assert from "node:assert/strict";
import {obstaclesFromModel} from "../drive";
import {StrokeIndex} from "../spatial";
import {advanceTraffic,worksCrews,type LiveEquipment} from "../traffic";
import {buildWorks} from "../world";
import {insideEquipmentWorkspace} from "../workspaces";

export const {model,map}=buildWorks();
const solids=obstaclesFromModel(model);
const index=new StrokeIndex(solids);
function summarize(series:number[]){
  const s=series.slice().sort((a,b)=>a-b);
  const at=(p:number)=>Number(s[Math.ceil(s.length*p)-1].toFixed(5));
  return {median:at(.5),p95:at(.95),max:at(1),over4ms:s.filter(v=>v>4).length,overFrame:s.filter(v=>v>1000/60).length};
}
export function measure(bank?:LiveEquipment,ticks=3600){
  const fleet=worksCrews(map.flatPadsM);
  // Check every initial departure before starting the match clock, using
  // distinct crew copies and the installed bank's actual stationary geometry.
  const setup=performance.now(),initial=bank?.obstacles()??[];
  const departures=fleet.map(d=>({...d}));
  const trial=advanceTraffic(index,departures,{step:()=>({obstacles:initial}),obstacles:()=>initial,stats:()=>({})});
  assert.ok(departures.every(d=>d.moved===1&&!d.holds),"Unsafe initial departures");
  // Settle temporary authoring and commissioning allocations before the clock.
  // No forced collection, dropped sample or clock reset inside the measured run.
  global.gc?.();
  const admissionMs=performance.now()-setup;
  const tick:number[]=[], pose:number[]=[], drive:number[]=[];
  const scheduled=new Map<string,number[]>();
  const slow:{tick:number;rig?:string;totalMs:number;equipmentMs:number;driveMs:number}[]=[];
  let candidates=0,peakEquipmentBodies=0;
  const prev=new Map<string,string>(), changes=new Map<string,number>();
  for(let i=0;i<ticks;i++){
    const s=advanceTraffic(index,fleet,bank);
    if(s.tickMs>4)slow.push({tick:i,rig:s.scheduled,totalMs:s.tickMs,equipmentMs:s.equipmentAndPoseMs,driveMs:s.crewsMs});
    tick.push(s.tickMs);pose.push(s.equipmentAndPoseMs);drive.push(s.crewsMs);
    if(s.scheduled){
      if(!scheduled.has(s.scheduled))scheduled.set(s.scheduled,[]);
      scheduled.get(s.scheduled)!.push(s.tickMs);
    }
    candidates+=s.candidates;
    peakEquipmentBodies=Math.max(peakEquipmentBodies,s.equipment.length);
    // Outside the timed loop body: independently observe changing collider poses.
    const ids=new Set<string>();
    for(const o of s.equipment){
      if(!insideEquipmentWorkspace(o))assert.fail("equipment left its workspace "+JSON.stringify(o));
      assert.ok(!ids.has(o.id),"duplicate equipment ID "+o.id);
      ids.add(o.id);
      const key=JSON.stringify(o);
      if(prev.has(o.id)&&prev.get(o.id)!==key)changes.set(o.id,(changes.get(o.id)??0)+1);
      prev.set(o.id,key);
    }
  }
  const timings=summarize(tick);
  const report={ticks,admissionMs,setupCollection:!!global.gc,initialCandidates:trial.candidates,crewCount:fleet.length,staticSolids:solids.length,peakEquipmentBodies,
    checks:ticks*fleet.length,accepted:fleet.reduce((n,d)=>n+d.moved,0),
    meanCandidatesPerCheck:Number((candidates/(ticks*fleet.length)).toFixed(4)),
    totalTickMs:timings,slowTicks:slow,worstTick:tick.indexOf(Math.max(...tick)),crewPhaseMs:summarize(drive),equipmentAndPoseMs:summarize(pose),
    meets4msMedian:timings.median<=4,meets4msEveryTick:timings.max<=4,
    movingColliders:Object.fromEntries(changes),rigs:bank?.stats(),
    tickByScheduledRigMs:Object.fromEntries([...scheduled].map(([id,series])=>[id,{n:series.length,...summarize(series)}])),
    routes:fleet.map(({id,pad,type,moved,distance,holds,firstHold,low,high,y})=>({id,pad,type,low,high,y,moved,holds,firstHold,distanceMm:Math.round(distance)}))};
  assert.ok(fleet.every(d=>d.moved===ticks&&d.distance>0),JSON.stringify(report));
  if(bank)assert.ok(changes.size>=6,"Need actual obstacle changes from the six mechanisms: "+JSON.stringify(report));
  return report;
}
