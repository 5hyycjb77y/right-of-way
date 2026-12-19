import {xlPlan,type Keys} from "../../net/protocol";
import {XLRoom} from "../../works-xl/room";
import {digest} from "../../spine/history";

// Same 8 driver wire plan in each shell. The per-tick proof includes both
// directions, tag attempts, a relinquished seat and a serialized checkpoint.
export function trace(write:(s:string)=>void){
 const p=xlPlan(5308,[4,7,1,3,0,5,2,6]);
 let race=new XLRoom(p);
 for(let seq=0;seq<1600;seq++){
  const keys=p.seats.map((seat):Keys=>{
   const steer=seq%80<8?4:seq%80<16?8:0;
   const held=(seq%110<seat?2:1)|steer;
   return [held|(seq%89===seat?16:0),held,held];
  });
  const frame={seq,keys,idle:0};
  const marks=race.record(frame,seq>=91&&seq<207?4:0);
  if(race.fingerprint()!==digest(race.snapshot()))throw Error("XL canonical digest mismatch");
  if(seq===479){
   const copy=new XLRoom(p);
   copy.restore(JSON.parse(JSON.stringify(race.snapshot())));
   if(copy.fingerprint()!==marks[2])throw Error("XL continuation mismatch");
   race=copy;
  }
  for(const hash of marks)write(hash);
 }
}
