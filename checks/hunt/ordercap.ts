// zsh checks/hunt/run.sh ordercap [seed]   (needs proposed.patch: net/rolling rules.orders)
// Order spam through the real Rolling adapter with and without the proposed per-wave order cap.
// Plays each room through record(), as the referee does, then sizes the end state and times one hash.
import {Rolling} from "../../net/rolling";
import {pacedRollingVersion,ordersPerWave,type Plan} from "../../net/protocol";
import {Input} from "../../royale/driven";
import {R} from "../../royale/rules";
import {encode} from "../../spine/history";
const seed=Number(process.argv[2]??6950);
for(const cap of [undefined,ordersPerWave])for(const [name,k] of Object.entries({gas:Input.Gas,lrSame:Input.Gas|Input.Left|Input.Right,leftSpam:Input.Gas|Input.Left})){
 if(cap===undefined&&name!=="gas")continue; // uncapped spam is measured by hashcost.ts (it takes minutes per room)
 const plan:Plan={version:pacedRollingVersion,rules:{bots:"fast",...(cap===undefined?{}:{orders:cap})},seed,seats:[0],limit:R.end*R.driven.hz};
 const g=new Rolling(plan);
  for(let seq=0;!g.done;seq++)(g as any).record({seq,keys:[[k,k,k]],idle:0},0);
 const t0=process.hrtime.bigint();for(let i=0;i<20;i++)g.match.hash();
 console.log(JSON.stringify({seed,cap:cap??"none",policy:name,logRows:g.match.log.length,stateKB:Math.round(JSON.stringify(g.match,encode).length/1024),hashMs:+(Number(process.hrtime.bigint()-t0)/20e6).toFixed(3),score:g.match.crews[0].score}));
}
