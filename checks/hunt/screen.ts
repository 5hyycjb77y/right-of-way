// zsh checks/hunt/run.sh screen <first-seed> <count> [items|noitems] [circuit|bell]
// First pass: named strategies from each family against the gas-only baseline, per machine.
import {Pool,serve,isWorker} from "./pool";
import {play,gasOnly,botLike,humanTypes,type Policy} from "./gp";

const all7=0b11111111111;
export const named:Record<string,Policy>={
 gas:gasOnly(),bot:botLike(),
 sigSpam:{...gasOnly(),sig:[1,1,1]},sigBehind:{...gasOnly(),sig:[2,2,2]},sigStart:{...gasOnly(),sig:[3,3,3]},
 bridgeSpam:{...gasOnly(),sig:[1,0,0]},trainSpam:{...gasOnly(),sig:[0,1,0]},baySpam:{...gasOnly(),sig:[0,0,1]},
 insideAll:{...gasOnly(),inside:all7},wideAll:{...gasOnly(),wide:all7},
 orderNow:{...gasOnly(),order:1},
 pit0:{...gasOnly(),box:1,tool:0},pit1:{...gasOnly(),box:1,tool:1},pit2:{...gasOnly(),box:1,tool:2},
 cab:{...gasOnly(),cab:1},
 miss1:{...gasOnly(),miss:0b10},missLast:{...gasOnly(),miss:1<<10},
 laser:{...gasOnly(),laser:1},foamFront:{...gasOnly(),foam:1},foamBack:{...gasOnly(),foam:2},
 itemsAll:{...gasOnly(),laser:1,foam:2,order:2},
 combo:{...gasOnly(),sig:[2,2,2],laser:1,foam:2,order:2},
};
serve({play:({seed,bell,pick,name,items}:any)=>{const r=play(seed,bell,pick,named[name],{items});return {...r,tape:undefined,name}}});
if(!isWorker)(async()=>{
 const [a,n,it,cs]=process.argv.slice(2),first=Number(a??6000),count=Number(n??4),items=it!=="noitems",bell=cs==="bell";
 const pool=new Pool(),jobs:any[]=[];
 const picks=process.env.HUNT_PICKS?.split(",")??humanTypes,names=process.env.HUNT_NAMES?.split(",")??Object.keys(named);
 for(const pick of picks)for(const name of names)for(let s=first;s<first+count;s++)jobs.push({seed:s,bell,pick,name,items});
 const t0=Date.now();
 const res:any[]=await pool.map("play",jobs);pool.close();
 const key=(r:any)=>r.pick+"|"+r.name;const agg=new Map<string,any[]>();
 for(const r of res){if(!agg.has(key(r)))agg.set(key(r),[]);agg.get(key(r))!.push(r)}
 const base=new Map<string,number>();
 for(const r of res)if(r.name==="gas")base.set(r.pick+"|"+r.seed,r.human);
 console.log("pick name mean_s vs_gas_s vs_field_s wins fin bad");
 for(const [k,rs] of agg){
  const fin=rs.filter(r=>isFinite(r.human));
  const mean=fin.reduce((a,r)=>a+r.human,0)/Math.max(1,fin.length);
  const dg=fin.reduce((a,r)=>a+(base.get(r.pick+"|"+r.seed)!-r.human),0)/Math.max(1,fin.length);
  const df=fin.reduce((a,r)=>a+(r.fieldBest-r.human),0)/Math.max(1,fin.length);
  const bad=[...new Set(rs.flatMap(r=>r.bad))];
  console.log(k.replace("|"," "),mean.toFixed(2),dg.toFixed(2),df.toFixed(2),rs.filter(r=>r.place===1).length,fin.length+"/"+rs.length,bad.slice(0,3).join(";"));
 }
 console.log("ms",Date.now()-t0);
})();
