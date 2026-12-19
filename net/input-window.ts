import {lead,type Frame} from "./protocol";

// A round trip beyond three deadlines can miss *every* bundle. Only this
// sender advances its target. Never relabel a late packet at the referee.
// Latch until reconnect so small changes in jitter cannot repeat a slot.
export class InputWindow{
 private misses=0;
 private extra=0;
 target(frame:Frame,seat:number){
  this.misses=frame.idle&(1<<seat)?this.misses+1:0;
  if(this.misses>=5)this.extra=1;
  return frame.seq+lead+this.extra;
 }
}
