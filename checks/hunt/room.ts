// EXPLOIT-HUNT · room harness. Drives the real room adapters (net/race Grid, net/rolling Rolling)
// frame by frame, exactly as Lockstep does: occupied seats send keys, away seats are filled by
// record(frame,mask), which runs the native bot for that seat.
import {Grid} from "../../net/race";
import {Rolling} from "../../net/rolling";
import {replay} from "../../net/game";
import {pacedVersion,pacedRollingVersion,rules,type Plan,type Frame,type Tape} from "../../net/protocol";
import {Key,elapsed,complete,progress} from "../../prix/race";
import {Input} from "../../royale/driven";
import {R,final} from "../../royale/rules";

export const formats={prix:36000,sprint:1800,dash:720} as const;
export type RoomPolicy="gas"|"gasOrder"|"away"|"stall"|"crawl"|"sigSpam"|"brakeAtGate";
export function gpPlan(seed:number,seats:number[],limit:number):Plan{
 return {version:pacedVersion,rules:{...rules,bots:"fast"},seed,seats,limit};
}
function gpKey(g:Grid,i:number,p:RoomPolicy){
 const r=g.runners[i];
 if(p==="stall")return Key.Brake;
 if(p==="crawl")return g.tick%4?0:Key.Gas;
 let k=Key.Gas;
 if(p==="gasOrder"&&r.item>=0)k|=Key.Order;
 if(p==="sigSpam")for(let j=0;j<3;j++)if(g.signals[j].ready<=g.tick)k|=Key.H<<j;
 if(p==="brakeAtGate"&&r.gate===g.fit.gates.length-1&&r.mm>0)k=Key.Brake;
 return k;
}
export type SeatResult={seat:number;machine:string;policy:RoomPolicy;elapsed:number;progress:number;place:number;ticks:number;roomTicks:number;othersDoneAt:number;assisted:boolean};
// One room: seats[0] uses policy, every other listed seat holds gas, unlisted seats are empty (native bots).
export function gpRoom(seed:number,seats:number[],policy:RoomPolicy,limit:number,tape=false){
 const plan=gpPlan(seed,seats,limit),g=new Grid(plan),me=seats[0];
 const frames:Frame[]=[],hashes:string[]=[];let othersDoneAt=-1,roomTicks=0;
 for(let seq=0;seq*3<limit;seq++){
  const keys=seats.map((s,j)=>{const k=j===0&&policy!=="away"?gpKey(g,s,policy):Key.Gas;return [k,k,k] as [number,number,number]});
  const frame:Frame={seq,keys,idle:0};
  const h=g.record(frame,policy==="away"?1<<me:0);roomTicks=(seq+1)*3;
  if(tape){frames.push(frame);hashes.push(...h)}
  if(othersDoneAt<0&&g.runners.every(r=>r.i===me||complete(r)))othersDoneAt=g.tick;
  // Lockstep drains at a 60-tick report boundary once the race is done. Race.tick stops when the race is
  // done, so the boundary is counted on the frame sequence, as Lockstep counts it.
  if(g.done&&(seq+1)*3%60===0)break;
 }
 const r=g.runners[me];
 const res:SeatResult={seat:me,machine:r.entry,policy,elapsed:complete(r)?elapsed(r)/60:Infinity,progress:progress(r),
  place:g.standings().indexOf(r)+1,ticks:r.finish,roomTicks:roomTicks,othersDoneAt,assisted:policy==="away"};
 const t:Tape|undefined=tape?{plan,log:[],frames,hashes,reason:"finish"}:undefined;
 return {res,tape:t,fingerprint:g.fingerprint()};
}
export function checkReplay(t:Tape){return replay(t).fingerprint()===t.hashes.at(-1)}

// Rolling: seats[0] follows a policy, others hold gas. Orders are edge bits per tick, Gas/Brake held.
export type RollPolicy="kioskBoundary"|"gas"|"away"|"leftSpam"|"rightSpam"|"cabSpam"|"safeSpam"|"lrSame"|"brakeAfterReceipt"|"stall";
export function rollPlan(seed:number,seats:number[]):Plan{
 return {version:pacedRollingVersion,rules:{bots:"fast"},seed,seats,limit:R.end*R.driven.hz};
}
export function rollRoom(seed:number,seats:number[],policy:RollPolicy,tape=false){
 const plan=rollPlan(seed,seats),g=new Rolling(plan),me=seats[0],frames:Frame[]=[],hashes:string[]=[];
 const m=g.match;let banked=false,sent=false;
 for(let seq=0;seq*3<plan.limit&&!g.done;seq++){
  const keys=seats.map((s,j)=>{
   const row:[number,number,number]=[Input.Gas,Input.Gas,Input.Gas];
   if(j===0&&policy==="kioskBoundary"&&m.wave===final){
    // Last wave: step toward the Boundary post with Left/Right and send Cab in the same tick. The adapter applies
    // Left/Right before Cab, and a pick clears the kiosk toggle, so Cab must ride with (or after) the last pick.
    const c=m.crews[s];
    if(!c.done&&c.offers.length){
     const n=c.offers.length,cur=c.pick>=n?0:c.pick;
     if(cur!==2)row[0]|=((cur+1)%n===2?Input.Right:Input.Left)|Input.Cab;
     else if(!c.renew&&!c.voucher&&!c.spent&&!sent){sent=true;row[0]|=Input.Cab}
    }
    return row;
   }
   if(j!==0||policy==="away"||policy==="gas"||policy==="kioskBoundary")return row;
   for(let n=0;n<3;n++){
    let k:number=Input.Gas;
    if(policy==="leftSpam")k|=Input.Left;else if(policy==="rightSpam")k|=Input.Right;else if(policy==="cabSpam")k|=Input.Cab;
    else if(policy==="safeSpam")k|=Input.Safe;else if(policy==="lrSame")k|=Input.Left|Input.Right;
    else if(policy==="stall")k=Input.Brake;
    else if(policy==="brakeAfterReceipt"&&banked)k=Input.Brake;
    row[n]=k;
   }
   return row;
  });
  const frame:Frame={seq,keys,idle:0};
  const h=g.record(frame,policy==="away"?1<<me:0);
  if(m.crews[me].done)banked=true;
  if(tape){frames.push(frame);hashes.push(...h)}
 }
 const c=m.crews[me],best=Math.max(...m.crews.filter(x=>x.i!==me).map(x=>x.score));
 const t:Tape|undefined=tape?{plan,log:[],frames,hashes,reason:"finish"}:undefined;
 return {res:{seat:me,role:R.roles[c.role],policy,win:m.winner===me,score:c.score,margin:c.score-best,alive:!c.ko,ko:c.ko,frames:m.frame},tape:t,fingerprint:g.fingerprint()};
}
