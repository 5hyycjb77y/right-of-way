import {ids,site,routes,type Plan} from "./plant";
import {Seat,type Order} from "./seat";
import {digest} from "../spine/history";
export function stats(xs:number[],limit:number){
 const a=[...xs].sort((a,b)=>a-b),q=(k:number)=>a[Math.max(0,Math.ceil(k*a.length)-1)]??0;
 return {n:a.length,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1),limit,miss:a.filter(x=>x>limit).length};
}
export async function trial(count:number,seed:number,post:(o:Order)=>Promise<Plan>,times?:number[],record?:(p:Plan)=>void){
 const s=await site(count,seed),b=new Seat(s.m,true),availability:number[]=[],work:number[]=[],prep:number[]=[],receive:number[]=[];
 const check=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg)};
 const tick=(n=1)=>{while(n-->0)b.step()};
 b.enabled.clear();for(const id of ids)check(!b.request(id),"Pack off");tick(120);
 const baseline=stats(b.ticks.splice(0),4);
 for(const id of ids){b.enabled.add(id);check(b.request(id),"switch "+id);b.withdraw(b.seq)}
 for(const id of ids.slice(0,4))check(b.request(id),"queue");
 check(!b.request("T06")&&!b.request("T01"),"cap");
 const canceled=b.pending[3];b.withdraw(canceled.n);
 check(b.request("T02"),"withdraw space");let ix=0;
 const itinerary=[...ids,"T03","T03"] as const;
 for(const id of itinerary){
  if(!b.pending.length)check(b.request(id),"call "+id);
  const o=b.pending[0];check(o.id===id,"FIFO");
  const t=performance.now(),plan=await post(o),ms=performance.now()-t;prep.push(ms);
  const delay=times?.[ix]??Math.ceil(ms*.06);availability.push(delay);tick(delay);
  if(!ix)check(!b.receive(canceled.n,plan)&&!b.receive(o.n,{...plan,hash:"wrong"})&&!b.receive(o.n,{...plan,witness:"altered"}),"stale");
  record?.(plan);work.push(...plan.samples);
  const before=performance.now();check(b.receive(o.n,plan),"Rejected "+id);receive.push(performance.now()-before);
  if(id==="T04"){
   b.control("reserve");tick(Math.max(0,o.due-b.tick)+1);
   check(!b.active,"incumbent still inside");b.control("reserve");
  }
  if(id==="T03"){
   const c=b.m.crews[0],x=c.pose.x;c.pose.x=145000;
   tick(Math.max(0,o.due-b.tick)+2);check(!b.active&&b.done.length===ix,"intrusion");c.pose.x=x;
   b.m.crews.push(c);tick();check(b.done.length===ix,"unknown");b.m.crews.pop();
  }
  let cut=false;
  for(let i=0;b.done.length===ix&&i<9000;i++){
   tick();
   if(!cut&&b.active?.id==="T01"&&b.elapsed>=45){
    const w=b.world;b.control("power");tick(19);b.control("power");tick(15);
    check(w===b.world,"power restored without explicit resume");b.control("brake");cut=true;
   }
  }
  check(b.done.length===++ix&&b.high===1,"stalled "+id);
  if(b.world.terrain.stage==="cut")b.decide(true);
 }
 check(b.points===2&&b.world.terrain.stage==="open"&&b.world.network.disconnected===0,"dispatch");
 const summary={count,seed,baseline,availability,events:b.events,hash:digest(b.trace),ticks:b.tick,high:b.high,nativeOnTick:0,
  peak:b.peak,stale:b.stale,held:b.held,motions:b.release,prep:stats(prep,3000),accept:stats(receive,.25),
  workerSteps:stats(work,.65),cold:stats(b.ticks.slice(0,120),4),warm:stats(b.ticks.slice(120),4),swap:stats(b.swap,.25)};
 s.game.close();return summary;
}
export const topology=()=>[true,false].flatMap(down=>[false,true].map(cut=>routes(down,cut)));
