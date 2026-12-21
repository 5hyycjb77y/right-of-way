import {Race} from "../prix/race";
import {survey} from "../prix/course";
import assert from "node:assert/strict";
const fits=[survey(false),survey(true)];
let failures=0;
for(const round of [1,2,3]){
 const race=new Race({seed:5307+round,human:true,round,pick:"flatbed",cup:true,grid:round-1,wheel:true,stagger:true,bell:round===2,bots:"fast"},fits[Number(round===2)]);
 const player=race.runners[0];
 while(!race.done&&race.tick<25000){
  race.step(race.bot(player));race.sync();
  if(race.tick%3000===0)console.log(round,race.tick,race.runners.map(r=>r.gate+":"+Math.floor(r.mm/1000)).join(" "));
 }
 console.log("cup",round,race.tick,race.runners.map(r=>r.finish).join(" "));
 for(const r of race.runners)if(!r.finish){failures++;console.log("stuck",r.i,r.c.def.type,r.gate,r.route,r.mm,r.c.pose,race.wheels.get(r.i)?.cue,r.held,r.service)}
}
assert.equal(failures,0);
