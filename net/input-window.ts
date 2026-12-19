import {interval,lead,maxLead,type Frame} from "./protocol";

// The time from sending input to seeing its frame includes intentional
// buffering. Measure independent ping round trips to avoid feeding that
// buffer back into the estimate.
export class InputWindow{
 private samples:number[]=[];
 private ahead=lead;
 private desired=lead;
 private calm=0;
 private lastMiss=-Infinity;
 roundTrip(ms:number){
  this.samples.push(ms);
  if(this.samples.length>5)this.samples.shift();
  const peak=Math.max(...this.samples),spread=peak-Math.min(...this.samples);
  // Reserve at most one more slot for jitter above the recent peak.
  const budget=peak+Math.min(interval,spread/2);
  this.desired=Math.max(lead,Math.min(maxLead,Math.ceil(budget/interval)));
 }
 target(frame:Frame,seat:number){
  const missed=!!(frame.idle&(1<<seat));
  const burst=missed&&frame.seq-this.lastMiss<=maxLead;
  if(missed)this.lastMiss=frame.seq;
  // Bursts can include sender stalls that ping alone doesn't see. Grow
  // one slot per frame, shrink one per second of clean, cheaper delivery.
  if(this.ahead<this.desired||burst&&this.ahead<maxLead)this.ahead++;
  if(missed||this.ahead<=this.desired)this.calm=0;
  else if(++this.calm>=1000/interval){this.ahead--;this.calm=0}
  return frame.seq+this.ahead;
 }
}
