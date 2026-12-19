// EXPLOIT-HUNT · Grand Prix harness. Plays the real Race through its real keys.
// A policy is a small parameter record; the driver turns it into held keys per tick.
// Every run is recorded as a run-length key tape and can be replayed for the same fingerprint.
import {survey,type Survey} from "../../prix/course";
import {Race,Key,elapsed,complete,progress,type Config,type Runner} from "../../prix/race";
import {rules as itemRules} from "../../items/rules";
import type {BotPace} from "../../bot-pace";
import {tools} from "../../prix/pit";
import {foot} from "../../spine/boarding";

export const LIMIT=36000; // a GP room's own tick limit; solo has none
const fits=new Map<boolean,Survey>();
export const course=(bell:boolean)=>{let f=fits.get(bell);if(!f){f=survey(bell);fits.set(bell,f)}return f};
export const humanTypes=["flatbed","tender","broom","reach","telehandler","walker","chair"];

// One A button: every field below maps onto keys a solo player already holds.
export type Policy={
 sig:[number,number,number];  // per signal H/X/O: 0 never, 1 whenever ready, 2 once when I clear its gate, 3 once at the start
 inside:number;wide:number;    // gate bitmasks for the Inside and Wide keys
 order:number;                 // 0 never send the depot order, 1 the moment it lands, 2 as the native bot does
 box:number;tool:number;       // queue the pit (0/1), and which tool row to toggle (0..2)
 cab:number;                   // 1 press Cab at the swap depot
 miss:number;                  // gate bitmask: hold Miss as I cross (go back and re-enter)
 laser:number;foam:number;     // 0 never, 1 every tick (front), 2 back
 brake:number;                 // gate bitmask: brake to a stop once inside the gate's reserved stretch (blocking)
 park:number;                  // ticks to hold the brake once parked (0 = none)
 stall:number;                 // 1 never press gas after gate 0 (stalling)
};
export const gasOnly=():Policy=>({sig:[0,0,0],inside:0,wide:0,order:0,box:0,tool:0,cab:0,miss:0,laser:0,foam:0,brake:0,park:0,stall:0});
export const botLike=():Policy=>({...gasOnly(),order:2});

type Mem={sent:Set<string>;parkedAt:number;cabAt:number};
export function keyFor(race:Race,r:Runner,p:Policy,mem:Mem){
 const t=race.tick;let k=Key.Gas;
 if(p.stall&&r.gate>=1)k=Key.Brake;
 const g=r.gate,bit=(m:number)=>(m>>g)&1;
 if(bit(p.inside))k|=Key.Inside;
 if(bit(p.wide))k|=Key.Wide;
 if(p.order===1&&r.item>=0)k|=Key.Order;
 if(p.order===2){const b=race.bot(r);k|=b&Key.Order;if(r.service)k=b}
 for(let j=0;j<3;j++){
  const m=p.sig[j],ready=race.signals[j].ready<=t;if(!m||!ready)continue;
  const sw=race.fit.switches[j],tag=j+"/";
  if(m===1)k|=Key.H<<j;
  else if(m===2&&g>sw&&!mem.sent.has(tag)){k|=Key.H<<j;mem.sent.add(tag)}
  else if(m===3&&!mem.sent.has(tag)){k|=Key.H<<j;mem.sent.add(tag)}
 }
 if(p.box&&!r.queued&&!r.service&&r.gate<(race.fit.bell?3:1)&&!mem.sent.has("box")){k|=Key.Box;mem.sent.add("box")}
 if(r.service){const has=!!tools[r.c.def.type]?.[p.tool];k=r.work||!has?Key.Leave|Key.Gas:[Key.One,Key.Two,Key.Three][p.tool]}
 if(p.cab&&r.gate===3&&r.mm===0&&!r.swap)k|=Key.Cab;
 // On foot in the pit (a walker or chair start, or mid-swap): board the presented cab.
 if(r.pit&&foot(r.c)&&t-mem.cabAt>=60){k|=Key.Cab;mem.cabAt=t}
 if(r.miss)k=(k&~Key.Gas)|Key.Brake; // a solo driver reverses to the reset line on the brake
 else if(p.miss&&bit(p.miss)&&!r.retry){
  const len=race.fit.gates[g].routes[Math.max(0,r.route)].length;
  if(len-r.mm<20000)k|=Key.Miss;
 }
 if(p.laser)k|=itemRules.keys.laser;
 if(p.foam)k|=p.foam===2?itemRules.keys.back:itemRules.keys.front;
 if(bit(p.brake)&&r.route===0){
  const j=race.fit.gates[g].switchId;
  if(j!==undefined&&r.pass){
   if(mem.parkedAt<0)mem.parkedAt=t;
   if(t-mem.parkedAt<p.park)k=(k&~Key.Gas)|Key.Brake;
  }
 }
 return k;
}
export type Run={seed:number;bell:boolean;pick:string;items:boolean;bots?:BotPace;
 ticks:number;done:boolean;human:number;fieldBest:number;place:number;penalty:number;
 bad:string[];tape:[number,number][];fingerprint:string;events:number};
export function play(seed:number,bell:boolean,pick:string,p:Policy,o:{items?:boolean;bots?:BotPace;limit?:number;grid?:number}={}):Run{
 const fit=course(bell),items=o.items??true,bots=o.bots??"fast";
 const config:Config={seed,human:true,pick,round:1,grid:o.grid??0,items,bots};
 const race=new Race(config,fit),me=race.runners[0],mem:Mem={sent:new Set(),parkedAt:-1,cabAt:-999};
 const tape:[number,number][]=[];const limit=o.limit??LIMIT;
 while(!race.done&&race.tick<limit){
  const k=complete(me)?0:keyFor(race,me,p,mem);
  const last=tape.at(-1);if(last&&last[0]===k)last[1]++;else tape.push([k,1]);
  race.step(k);race.sync();
 }
 const bad=invariants(race);
 const bots_=race.runners.filter(r=>r!==me&&complete(r)).map(elapsed);
 return {seed,bell,pick,items,bots,ticks:race.tick,done:race.done,human:complete(me)?elapsed(me)/60:Infinity,
  fieldBest:bots_.length?Math.min(...bots_)/60:Infinity,place:race.standings().indexOf(me)+1,penalty:me.penalty/60,
  bad,tape,fingerprint:race.fingerprint(),events:race.events.length};
}
// Invariants the referee must never bend.
export function invariants(race:Race){
 const bad:string[]=[],n=race.fit.gates.length;
 for(const r of race.runners){
  const gates=race.events.filter(e=>e.i===r.i&&e.kind==="gate").map(e=>e.gate);
  const seen=new Set(gates);
  if(seen.size!==gates.length)bad.push("gate counted twice · crew "+r.i);
  if(complete(r)){
   if(r.verified!==n||gates.length!==n)bad.push("finish without every gate · crew "+r.i);
   if(gates.some((g,i)=>g!==i))bad.push("gates out of order · crew "+r.i);
  }
  if(r.verified!==r.gate)bad.push("verified count drifted · crew "+r.i);
  if(progress(r)>n+1e-9)bad.push("progress past the flag · crew "+r.i);
 }
 if(!race.done)bad.push("race did not end by tick "+race.tick);
 return bad;
}
// Replay a key tape from a fresh Race and return its fingerprint.
export function replayTape(run:Pick<Run,"seed"|"bell"|"pick"|"items"|"bots"|"tape">,limit=LIMIT){
 const race=new Race({seed:run.seed,human:true,pick:run.pick,round:1,grid:0,items:run.items,bots:run.bots??"fast"},course(run.bell));
 for(const [k,n] of run.tape)for(let i=0;i<n&&!race.done&&race.tick<limit;i++){race.step(k);race.sync()}
 return race.fingerprint();
}
