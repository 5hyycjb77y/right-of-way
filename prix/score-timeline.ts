// Presentation only. All times are integral 60Hz ticks, 140 BPM, 4/4.
export const barTicks=720/7;
export const fadeSeconds=2*barTicks/60;
export type Intensity=1|2|3;
export type Pressure={tick:number;endTick?:number;certifiedBlocked?:boolean;hold?:boolean;locked?:boolean;walkerAdvisory?:boolean;contested?:boolean;finalLeg?:boolean};
export class IntensityTimeline{
 level:Intensity=1;
 private changed=0;
 private pressure=-Infinity;
 private busyUntil=-Infinity;
 private seen=-1;
 private bar=0;
 step(e:Pressure){
  if(e.tick<this.seen)return;
  this.seen=e.tick;
  const high=e.finalLeg||e.contested||(e.endTick!==undefined&&e.endTick>=e.tick&&e.endTick-e.tick<=1800);
  const busy=e.certifiedBlocked||e.hold||e.locked||e.walkerAdvisory;
  if(busy)this.busyUntil=e.tick+480;
  if(high||busy)this.pressure=e.tick;
  const target:Intensity=high?3:e.tick<this.busyUntil?2:1;
  const bar=Math.floor(e.tick*7/720);
  if(bar===this.bar)return;
  this.bar=bar;
  if(e.tick-this.changed<240||target===this.level||target<this.level&&e.tick-this.pressure<480)return;
  this.changed=e.tick;
  this.level=target;
  return {tick:e.tick,bar,level:target};
 }
}

export function gpPressure(tick:number,events:readonly {kind:string;proof?:{state:string;contact?:unknown;witness?:unknown}}[]):Pressure{
 return {tick,hold:events.some(e=>e.kind==="hold"),
  certifiedBlocked:events.some(e=>e.proof?.state==="blocked"&&!!e.proof.contact&&!!e.proof.witness)};
}
