import {createLiveGame} from "../net/live";
import {Grid} from "../net/race";
import {roomPlan} from "../net/protocol";

export function trace(emit:(s:string)=>void){
 const game=createLiveGame(roomPlan(false,{seed:5312,seats:[0,1],limit:36000},"fast","toybox-1"));
 if(!(game instanceof Grid)||!game.props)throw Error("Expected GP props");
 for(let seq=0;seq<600;seq++){
  const hashes=game.play({seq,keys:[[1,1,1],[1,1,1]],idle:0});
  for(const hash of hashes)emit(hash);
 }
 const hits=game.events.filter(e=>e.kind==="scatter").length;
 if(!hits)throw Error("Trace missed the props");
 emit(JSON.stringify({seed:game.plan.seed,version:game.plan.version,hits,biggest:game.props.biggest}));
}
