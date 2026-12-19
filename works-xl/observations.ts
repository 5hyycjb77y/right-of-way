import type {Observation,ReplayLog} from "../highlights/pick";
import type {XLRoom} from "./room";

// Sample only after a complete input bundle. The leader, positions,
// speeds and pending rear clearances survive a room wake in HostHighlights.order. Nothing here feeds back into the driving rules.
export function observeXL(game:XLRoom,rows:Observation[],old:number[]){
 const {yard,track,tick,drivers}=game.heat;
 const lead=game.heat.order()[0],prior=drivers[old[0]];
 if(prior&&prior!==lead&&!lead.finish&&!prior.finish&&lead.s>prior.s&&old[1+prior.i]>old[1+lead.i]){
  // The gold arches in scene.route stand just inside each named leg.
  for(const [i,p] of track.path.entries()){
   if(i&&p.name===track.path[i-1].name)continue;
   const gate=p.start+Math.min(10,p.len/2),metres=Math.ceil(Math.abs(lead.s-gate));
   if(metres<=12&&Math.abs(prior.s-gate)<=12&&
     !rows.some(o=>o.kind==="gate-lead"&&o.seat===lead.i&&tick-o.tick<600)){
    rows.push({tick,kind:"gate-lead",seat:lead.i,rival:prior.i,value:metres});
    break;
   }
  }
 }
 if(lead.finish&&!rows.some(o=>o.kind==="xl-flag"))
  rows.push({tick:lead.finish,kind:"xl-flag",seat:lead.i,value:lead.finish});
 for(const c of drivers){
  const seat=c.i;
  for(const line of yard.lines){
   if(line.id==="T05"){
    const gap=line.stop-c.s;
    if(gap>=0&&gap<.25&&old[9+seat]>1&&c.v===0&&yard.phase("T05")==="closed"&&
       !rows.some(o=>o.kind==="freight-stop"&&o.seat===seat))
     rows.push({tick,seat,kind:"freight-stop",value:Math.ceil(1000*gap)});
   }
   if(line.id==="T04"||line.id==="T20"){
    // Count the observed delay to an actual closure. Traffic can hold a
    // warning indefinitely, so the programmed clock is not a close call.
    const k=(line.id==="T04"?17:25)+seat;
    if(old[1+seat]<line.clear&&c.s>=line.clear)old[k]=tick;
    if(!old[k])continue;
    if(yard.phase(line.id)==="closed"&&tick-old[k]<=90){
     rows.push({tick:old[k],seat,kind:"bridge-beat",value:tick-old[k]});
     old[k]=0;
    }else if(tick-old[k]>90)old[k]=0;
   }
  }
  old[1+seat]=c.s;old[9+seat]=c.v;
 }
 old[0]=lead.i;
}
export function xlLog(game:XLRoom,observations:Observation[]):ReplayLog{
 return {mode:"xl",seed:game.plan.seed,endTick:game.tick,rigs:game.heat.drivers.map(()=>"flatbed"),observations};
}
