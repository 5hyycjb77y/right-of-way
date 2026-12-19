// zsh heavy.sh zsh checks/run.sh bots-fast train|held [original|fast|steady]
import assert from "node:assert/strict";
import {survey} from "../prix/course";
import {Race,Key,elapsed} from "../prix/race";
import {Driven,Input,seat} from "../royale/driven";
import {R,final} from "../royale/rules";
import type {BotPace} from "../bot-pace";

const [split,only]=process.argv.slice(2);
assert(split==="train"||split==="held");
assert(!only||["original","fast","steady"].includes(only));
const [start,end]=split==="train"?[7100,7200]:[7200,7400];
const fit=survey(false);
function median(values:number[]){
 const a=values.slice().sort((a,b)=>a-b),mid=Math.floor(a.length/2);
 return (a[mid]+a[a.length-1-mid])/2;
}
function measure(bots?:BotPace){
 const places=Array<number>(8).fill(0),gaps:number[]=[],ranks:number[]=[];
 let misses=0,racesWithMiss=0,won=0;
 const closes=R.phases.slice(final-1).map(p=>({second:p[1],reached:0}));
 for(let seed=start;seed<end;seed++){
  // Default menu rig and first Casual race. Hold the pedal, take the
  // suggested lines and tickets, never use a power-up or send an order.
  const race=new Race({seed,human:true,pick:"flatbed",round:1,grid:0,items:true,...(bots?{bots}:{})},fit);
  while(!race.done&&race.tick<36000){race.step(Key.Gas);race.sync()}
  assert(race.done&&race.runners.every(r=>r.verified===fit.gates.length),"incomplete GP "+seed);
  const cars=race.standings(),rank=cars.indexOf(race.runners[0]);
  places[rank]++;ranks.push(rank+1);
  gaps.push((elapsed(cars[7])-elapsed(cars[0]))/60);
  const errors=race.events.filter(e=>e.i!==0&&e.kind==="miss").length;
  misses+=errors;racesWithMiss+=Number(errors>0);

  const i=seat(seed,R.roles.indexOf("Flatbed")),m=new Driven(seed,[i],true,bots);
  while(!m.finished&&m.frame<=R.end*R.driven.hz)m.tick([Input.Gas]);
  assert(m.finished,"incomplete Rolling "+seed);
  const {gone}=m.crews[i];
  for(const c of closes)if(m.t>=c.second&&(gone<0||gone>c.second))c.reached++;
  won+=Number(m.winner===i);
 }
 gaps.sort((a,b)=>a-b);
 const seconds=(x:number)=>Number(x.toFixed(2));
 return {split,first:start,last:end-1,bots:bots??"original",gp:{places,median:median(ranks),
  gapMedian:seconds(median(gaps)),gapP90:seconds(gaps[Math.ceil(.9*gaps.length)-1]),misses,racesWithMiss},
  rolling:{closes,won}};
}
for(const bots of [undefined,"fast","steady"] as const){
 if(only?only===(bots??"original"):bots!=="steady")console.log(JSON.stringify(measure(bots)));
}
