import {Race,soloEnd} from "../../prix/race";
import {survey} from "../../prix/course";

// An unattended live solo grid, all the way through the last bot and flag.
export function trace(write:(line:string)=>void){
 const g=new Race({seed:5308,round:1,grid:0,human:true,pick:"flatbed",items:true,bots:"fast",toys:"toybox-1",props:"props-1",soloEnd},survey(false));
 while(!g.done&&g.tick<36000){
  g.step(0);write(g.fingerprint());
 }
 if(!g.done||g.runners[0].finish||g.runners.slice(1).some(r=>!r.finish)||g.tick>=36000)throw Error("Solo end did not fire");
}
