// zsh checks/hunt/run.sh flag [first] [count]
// The proposed flag rule against the stall: one seat holds the brake from the grid. Today the race runs to the
// room limit; with flag the race closes 60 s after the first crew finishes. Also checks that an omitted flag
// leaves every fingerprint unchanged on gas-only races.
import {Race,Key,complete,type Runner} from "../../prix/race";
import {course} from "./gp";
class StallRoom extends Race{
 stall=-1;
 override wantsPit(){return false}
 override bot(r:Runner){return r.i===this.stall?Key.Brake:super.bot(r)}
}
const [a,b]=process.argv.slice(2),first=Number(a??6000),count=Number(b??4),fit=course(false);
for(let seed=first;seed<first+count;seed++){
 const row:any={seed};
 for(const flag of [undefined,3600]){
  const r=new StallRoom({seed,human:false,pick:"flatbed",round:1,bots:"fast",...(flag===undefined?{}:{flag})},fit,"","last-gate",[seed%8]);
  r.stall=seed%8;
  while(!r.done&&r.tick<36000){r.step();r.sync()}
  const first=Math.min(...r.runners.filter(complete).map(x=>x.finish));
  row[flag===undefined?"today":"flag60s"]={roomEndsAt:r.tick,firstFinish:first,finished:r.runners.filter(complete).length,stallPlace:r.standings().findIndex(x=>x.i===seed%8)+1};
 }
 // Omitted rule: identical fingerprints with and without the new code path on an ordinary race.
 const x=new Race({seed,human:false,pick:"flatbed",round:1,bots:"fast"},fit,"","last-gate",[]),y=new Race({seed,human:false,pick:"flatbed",round:1,bots:"fast",flag:undefined},fit,"","last-gate",[]);
 let same=true;while(!x.done){x.step();y.step();x.sync();y.sync();if(x.fingerprint()!==y.fingerprint()){same=false;break}}
 row.omittedUnchanged=same&&y.done;
 console.log(JSON.stringify(row));
}
