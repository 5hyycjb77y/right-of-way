import {Race,Key,elapsed,type Event} from "./race";
export type Change={event:Event;without:number[];winner:number;rival:number;shift:number;changedWinner:boolean;gap:number;actual:number[]};
export function* alternatives(race:Race,inputs:number[]):Generator<Change>{
 const rank=race.standings(),actual=rank.map(p=>p.i),winner=actual[0];
 for(const e of race.events){
  if(!e.use)continue;
  const single=e.kind==="adjust"&&race.runners[e.i].c.human&&race.events.filter(v=>v.i===e.i&&v.kind==="adjust").length===1;
  const alt=new Race(race.config,race.fit,single?"skip/"+e.i:e.use);
  // Same controls, including the recorded held keys. Allow extra driving time
  // only past the saved flag. An unfinished alternate cannot earn a claim.
  while(!alt.done&&alt.tick<inputs.length+7200){
   const p=alt.runners[0];
   alt.step(inputs[alt.tick]??(p.miss?Key.Brake:p.service?Key.Leave:Key.Gas));
  }
  if(!alt.done||alt.config.soloEnd&&alt.runners.some(r=>!r.finish))continue;
  const without=alt.standings().map(p=>p.i);
  const shift=Math.max(...actual.map((i,n)=>Math.abs(n-without.indexOf(i))));
  const changedWinner=without[0]!==winner;
  const rival=changedWinner?without[0]:actual.slice(1).sort((a,b)=>Math.abs(actual.indexOf(b)-without.indexOf(b))-Math.abs(actual.indexOf(a)-without.indexOf(a)))[0];
  yield {event:e,without,winner,rival,shift,changedWinner,actual,gap:elapsed(race.runners[rival])-elapsed(rank[0])};
 }
}
export function best(all:Change[]){
 // A winner switch outranks all other moves. Ties prefer the larger swing,
 // then a service decision and finally the original stable event order.
 return all.slice().sort((a,b)=>Number(b.changedWinner)-Number(a.changedWinner)||b.shift-a.shift||
  Number(b.event.kind==="adjust")-Number(a.event.kind==="adjust")||a.event.tick-b.event.tick)[0];
}
export const title=(e:Event)=>e.kind==="adjust"?"Pit · "+e.text:e.kind==="warning"?e.text.split(" · ")[0]:e.kind==="ping"?"Spotter Ping":e.text;
export function edit(c:Change,r:Race){
 const when=c.event.tick;
 const flag=r.runners[c.rival].finish;
 const other=c.event.i===c.winner?c.rival:c.winner;
 return [
  {i:c.event.i,start:Math.max(0,when-125),span:465},
  {i:other,start:Math.max(0,when+340),span:255},
  {i:c.winner,start:Math.max(0,r.runners[c.winner].finish-205),span:230},
  {i:c.rival,start:Math.max(0,flag-190),span:250}
 ];
}
