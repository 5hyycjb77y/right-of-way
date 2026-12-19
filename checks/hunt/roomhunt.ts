// zsh checks/hunt/run.sh roomhunt <away|stall|fixed|rollaway|rollspam> [first-seed] [count]
// away:     away-bot gap per machine and per GP format (prix, sprint, dash). One occupied seat; the same seat is
//           then run fully away. Gap = away elapsed − driver elapsed (positive: the driver is faster).
// stall:    one connected seat holds the brake; how long do the other seven wait for the room to end?
// fixed:    every GP room uses seed 5308 and every Rolling room seed 389. Per-seat outcome on those seeds.
// rollaway: away-bot gap per role in Rolling rooms.
// rollspam: order spam in Rolling rooms (Left/Right/Cab/Safe every tick).
import {Pool,serve,isWorker} from "./pool";
import {gpRoom,rollRoom,formats,checkReplay,type RoomPolicy,type RollPolicy} from "./room";
import {seat as roleSeat} from "../../royale/driven";
import {R} from "../../royale/rules";
import {writeFileSync,mkdirSync} from "node:fs";
import {gzipSync} from "node:zlib";

serve({
 gp:({seed,seat,policy,limit}:{seed:number,seat:number,policy:RoomPolicy,limit:number})=>gpRoom(seed,[seat],policy,limit).res,
 roll:({seed,seat,policy}:{seed:number,seat:number,policy:RollPolicy})=>rollRoom(seed,[seat],policy).res,
 gpTape:({seed,seat,policy,limit}:any)=>{const {res,tape}=gpRoom(seed,[seat],policy,limit,true);return {res,ok:checkReplay(tape!),tape:gzipSync(JSON.stringify(tape)).toString("base64")}},
 rollTape:({seed,seat,policy}:any)=>{const {res,tape}=rollRoom(seed,[seat],policy,true);return {res,ok:checkReplay(tape!),tape:gzipSync(JSON.stringify(tape)).toString("base64")}},
});
const median=(a:number[])=>{const b=a.filter(Number.isFinite).sort((x,y)=>x-y);return b.length?(b[(b.length-1)>>1]+b[b.length>>1])/2:NaN};
const mean=(a:number[])=>a.reduce((x,y)=>x+y,0)/a.length;
if(!isWorker)(async()=>{
 const [mode,f,n]=process.argv.slice(2),first=Number(f??6000),count=Number(n??20),pool=new Pool();
 mkdirSync("checks/out/hunt",{recursive:true});
 const out:any={mode,first,count};
 if(mode==="away"){
  const jobs:any[]=[];
  for(const [format,limit] of Object.entries(formats))for(let s=first;s<first+count;s++){
   const seat=(s*3)%8;
   for(const policy of ["gas","gasOrder","away"] as RoomPolicy[])jobs.push({format,seed:s,seat,policy,limit});
  }
  const res:any[]=await Promise.all(jobs.map(async j=>({...j,...await pool.run<any>("gp",j)})));
  const rows:any[]=[];
  for(const format of Object.keys(formats))for(const machine of [...new Set(res.map(r=>r.machine))].sort()){
   const pick=(p:string)=>res.filter(r=>r.format===format&&r.machine===machine&&r.policy===p);
   const gas=pick("gas"),order=pick("gasOrder"),away=pick("away");if(!gas.length)continue;
   const metric=(r:any)=>format==="prix"?r.elapsed:-r.progress; // lower is better
   const gapGas=gas.map((g,i)=>metric(away[i])-metric(g)),gapOrder=order.map((g,i)=>metric(away[i])-metric(g));
   rows.push({format,machine,n:gas.length,gasMedian:median(gas.map(metric)),awayMedian:median(away.map(metric)),
    gapVsGas:median(gapGas),gapVsGasOrder:median(gapOrder),awayFaster:gapGas.filter(x=>x<0).length,
    placeGas:mean(gas.map(r=>r.place)),placeAway:mean(away.map(r=>r.place))});
  }
  out.rows=rows;out.raw=res;
  for(const r of rows)console.log(JSON.stringify(r));
 }
 if(mode==="stall"){
  const res:any[]=[];
  for(let s=first;s<first+count;s++)res.push(pool.run<any>("gp",{seed:s,seat:s%8,policy:"stall",limit:formats.prix}).then(r=>({seed:s,...r})));
  out.rows=await Promise.all(res);
  for(const r of out.rows)console.log(JSON.stringify(r));
  const t=await pool.run<any>("gpTape",{seed:first,seat:first%8,policy:"stall",limit:formats.prix});
  writeFileSync("checks/out/hunt/tape-stall-gp-"+first+".json.gz",Buffer.from(t.tape,"base64"));
  console.log("stall tape replay matched:",t.ok);
 }
 if(mode==="fixed"){
  const gp:any[]=[],roll:any[]=[];
  for(let seat=0;seat<8;seat++){
   gp.push(pool.run<any>("gp",{seed:5308,seat,policy:"gas",limit:formats.prix}));
   gp.push(pool.run<any>("gp",{seed:5308,seat,policy:"gasOrder",limit:formats.prix}));
   roll.push(pool.run<any>("roll",{seed:389,seat,policy:"gas"}));
  }
  out.gp=await Promise.all(gp);out.roll=await Promise.all(roll);
  for(const r of out.gp)console.log("gp",JSON.stringify(r));
  for(const r of out.roll)console.log("roll",JSON.stringify(r));
 }
 if(mode==="rollaway"||mode==="rollspam"){
  const pols:RollPolicy[]=mode==="rollaway"?["gas","away"]:["gas","leftSpam","rightSpam","cabSpam","safeSpam","lrSame","brakeAfterReceipt","stall"];
  const jobs:any[]=[];
  for(let role=0;role<8;role++)for(let s=first;s<first+count;s++)for(const policy of pols)jobs.push({seed:s,seat:roleSeat(s,role),roleIndex:role,policy});
  const res:any[]=await Promise.all(jobs.map(async j=>({...j,...await pool.run<any>("roll",j)})));
  const rows:any[]=[];
  for(let role=0;role<8;role++)for(const policy of pols){
   const rs=res.filter(r=>r.roleIndex===role&&r.policy===policy);
   rows.push({role:R.roles[role],policy,n:rs.length,wins:rs.filter(r=>r.win).length,alive:rs.filter(r=>r.alive).length,
    score:+mean(rs.map(r=>r.score)).toFixed(2),margin:+mean(rs.map(r=>r.margin)).toFixed(2)});
  }
  out.rows=rows;out.raw=res;
  for(const r of rows)console.log(JSON.stringify(r));
 }
 if(mode==="tapes"){
  // Seeded room tapes for the report. Each is replayed by net/game replay() and must match hash for hash.
  const want=[
   {kind:"roll",name:"kiosk-boundary-flatbed",seed:first,seat:roleSeat(first,2),policy:"kioskBoundary"},
   {kind:"roll",name:"gas-flatbed",seed:first,seat:roleSeat(first,2),policy:"gas"},
   {kind:"roll",name:"away-telehandler",seed:first,seat:roleSeat(first,6),policy:"away"},
   {kind:"roll",name:"gas-telehandler",seed:first,seat:roleSeat(first,6),policy:"gas"},
   {kind:"gp",name:"fixed-5308-seat2",seed:5308,seat:2,policy:"gas",limit:formats.prix},
  ];
  out.tapes=[];
  for(const w of want){
   const t=await pool.run<any>(w.kind==="roll"?"rollTape":"gpTape",w);
   writeFileSync("checks/out/hunt/tape-room-"+w.name+"-"+w.seed+".json.gz",Buffer.from(t.tape,"base64"));
   out.tapes.push({...w,replayMatched:t.ok,res:t.res});console.log(JSON.stringify({...w,replayMatched:t.ok,res:t.res}));
  }
 }
 writeFileSync("checks/out/hunt/room-"+mode+".json",JSON.stringify(out));
 pool.close();
})();
