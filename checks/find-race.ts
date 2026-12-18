import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {alternatives,best} from "../prix/decision";
const fit=survey();
for(let seed=5323;seed<5348;seed++){
 const race=new Race({seed,human:false,pick:"flatbed",round:1},fit);
 while(!race.done&&race.tick<24000)race.step();
 const winner=race.standings()[0];
 if(winner.entry!=="telehandler")continue;
 const selected=best([...alternatives(race,Array(race.tick).fill(0))]);
 console.log(selected);console.log(race.events.filter(e=>[6,7].includes(e.i)).map(e=>[e.tick,e.i,e.kind,e.text]));
 console.log(seed,selected.event.kind,selected.event.i,selected.winner,selected.rival,selected.gap,selected.changedWinner);
 if(selected.event.kind==="adjust"&&selected.changedWinner)break;
}
