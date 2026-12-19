// zsh checks/hunt/run.sh allseats: a full GP room on the fixed seed 5308, every seat occupied and holding gas.
import {gpRoom} from "./room";
import {Grid} from "../../net/race";
const {res}=gpRoom(5308,[0,1,2,3,4,5,6,7],"gas",36000);
const g=new Grid({version:"row-gp/3",rules:{items:"last-gate",bots:"fast"},seed:5308,seats:[0,1,2,3,4,5,6,7],limit:36000} as any);
for(let seq=0;!g.done;seq++)g.play({seq,keys:Array.from({length:8},()=>[1,1,1] as [number,number,number]),idle:0});
console.log(JSON.stringify(g.standings().map((r,k)=>({place:k+1,seat:r.i,machine:r.entry,seconds:+(r.finish/60+r.penalty/60).toFixed(2)}))));
console.log("seat 0 alone",JSON.stringify(res));
