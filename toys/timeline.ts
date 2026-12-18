import {Seat,type Decision,type Order} from "./seat";
import type {Plan,Toy} from "./plant";
import {digest} from "../spine/history";
export function save(b:Seat,seed:number){
 return {format:"signal-desk/1",count:b.m.crews.length,seed,enabled:[...b.enabled],tick:b.tick,
  events:b.timeline.slice(),stamp:b.stamp,head:b.world.hash,release:b.release};
}
export type Tape=ReturnType<typeof save>;
// Local authority barrier. A slow worker can delay wall time, never select the arm tick.
export function barrier(b:Seat,prepared?:Plan){
 const o=b.pending[0];
 if(!o||b.active||b.ready||b.tick<o.due-1)return true;
 return !!prepared&&b.receive(o.n,prepared);
}
export async function restore(b:Seat,seed:number,tape:Tape,post:(o:Order)=>Promise<Plan>,reset:()=>Promise<void>){
 if(tape.format!=="signal-desk/1"||tape.seed!==seed||tape.count!==b.m.crews.length||!Array.isArray(tape.events)
  ||!Number.isSafeInteger(tape.tick)||tape.tick<0||tape.tick>60*60*24*60)throw Error("Wrong shift or crew count");
 b.enabled=new Set<Toy>(tape.enabled);
 for(const e of tape.events as Decision[]){
  if(!Number.isInteger(e.tick)||e.tick<b.tick||e.tick>tape.tick)throw Error("Event out of order");
  while(b.tick<e.tick)b.step();
  switch(e.kind){
   case "call":b.request(e.order.id,e.order.far,e.order.due);break;
   case "cancel":{const dirty=b.ready?.n===e.n;b.withdraw(e.n,e.reason);if(dirty)await reset();break}
   case "control":b.control(e.key);break;
   case "dispatch":if(e.wait){
    // Booking was already reduced by its preceding call.
    if(b.pending.at(-1)?.id!=="T03"||!b.cutAt)throw Error("Missing boxing call");
    b.decision="HOLD";b.timeline.push(e);b.log("dispatch","HOLD",b.world.network.trips.find(t=>t.from==="zone-forge"&&t.to==="zone-dig"),b.points);
   }else b.decide(false);break;
   case "ready":{
    const o=b.pending[0];if(!o||o.n!==e.n||!b.receive(o.n,await post(o)))throw Error("Availability mismatch");break;
   }
   case "release":if(b.timeline.at(-1)?.kind!=="release")throw Error("Missing release");break;
   default:throw Error("Unknown desk decision");
  }
 }
 while(b.tick<tape.tick)b.step();
 if(digest(save(b,seed))!==digest(tape))throw Error("Shift does not replay");
}
