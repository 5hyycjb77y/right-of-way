import {Driven,seat} from "../royale/driven";
import assert from "node:assert/strict";
for(const seed of [404,399,401]){
 const m=new Driven(seed,[],true,"fast","toybox-2");m.enableWheel();
 const turns=new Set(),dist=m.crews.map(()=>0);
 while(!m.finished&&m.t<345){
  m.tick([]);
  for(const c of m.crews)if(c.axle&&!c.ko){if(c.axle.steer)turns.add(c.i);dist[c.i]+=Math.abs(c.axle.v)/60000}
 }
 console.log(seed,m.t,"turning",turns.size,"metres",dist.map(Math.round),"scores",m.crews.map(c=>c.score),"KO",m.crews.map(c=>c.ko));
 console.log(m.crews.map(c=>[c.i,c.at,c.visited.length,c.rig,c.queued,c.job?.kind,m.wheelFor(c.i)?.notice]));
 assert(m.finished&&turns.size>=3);
 assert(m.crews.every(c=>c.visited.length>0&&c.score>0),"every crew must reach a post on the three regression seeds");
 if(seed===404)assert(dist[1]>100&&m.crews[1].visited.length>=2,"reach truck must escape the first turn");
}
