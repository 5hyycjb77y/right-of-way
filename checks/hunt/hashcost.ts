// zsh checks/hunt/run.sh hashcost [seed]
// Order spam versus the per-tick hash, without running a whole room: plays the Driven match the Rolling
// adapter plays, samples Match.hash() time and state size every 10 game seconds, and integrates the
// hash cost a Rolling room pays over its 19,800 ticks (every client and the referee hash every tick).
import {Driven,Input} from "../../royale/driven";
import {R} from "../../royale/rules";
import {encode} from "../../spine/history";
const seed=Number(process.argv[2]??6950),hz=R.driven.hz;
const pols:Record<string,number>={gas:0,leftSpam:Input.Left,lrSame:Input.Left|Input.Right,cabSpam:Input.Cab,safeSpam:Input.Safe};
for(const [name,edge] of Object.entries(pols)){
 const m=new Driven(seed,[0],true,"fast");let total=0,lastMs=0;
 while(!m.finished){
  for(const b of [Input.Left,Input.Right,Input.Cab,Input.Safe])if(edge&b)m.order(0,b);
  m.tick([Input.Gas]);
  if(m.frame%(10*hz)===0){const t0=process.hrtime.bigint();for(let i=0;i<5;i++)m.hash();lastMs=Number(process.hrtime.bigint()-t0)/5e6;total+=lastMs*10*hz}
 }
 console.log(JSON.stringify({seed,policy:name,logRows:m.log.length,stateKB:Math.round(JSON.stringify(m,encode).length/1024),hashMsAtEnd:+lastMs.toFixed(3),hashSecondsPerMatch:+(total/1000).toFixed(1),score:m.crews[0].score,win:m.winner===0}));
}
