// zsh checks/hunt/run.sh rsearch <classic|driven> [iterations] [train-first] [train-count] [held-first] [held-count]
// Random search then hill climbing over per-wave orders and spam modes, per role, against native bots (Fast).
// Training and held seeds are disjoint slices of 6000–6999. An exploit must hold on the held slice.
import {Pool,serve,isWorker} from "./pool";
import {classic,driven,quiet,type RPolicy,type RRun} from "./royale";
import {seat} from "../../royale/driven";
import {R} from "../../royale/rules";
import {writeFileSync,mkdirSync} from "node:fs";

function evaluate({mode,role,p,first,count}:{mode:string,role:number,p:RPolicy,first:number,count:number}){
 let wins=0,margin=0,alive=0,score=0,orders=0;const bad=new Set<string>();
 for(let s=first;s<first+count;s++){
  const i=seat(s,role),r:RRun=(mode==="classic"?classic:driven)(s,i,p,"fast");
  wins+=+r.win;margin+=r.margin;alive+=+r.alive;score+=r.score;orders+=r.orders;r.bad.forEach(b=>bad.add(b));
 }
 return {wins:wins/count,margin:margin/count,alive:alive/count,score:score/count,orders:orders/count,bad:[...bad]};
}
serve({evaluate});
function rnd(n:number){return Math.floor(Math.random()*n)}
const picks=[-1,0,1,2,4];
function random():RPolicy{
 return {pick:Array.from({length:5},()=>picks[rnd(5)]),cab:Array.from({length:5},()=>+(Math.random()<.25)),
  delay:rnd(4)*rnd(12),spam:Math.random()<.3?1+rnd(6):0,brake:Math.random()<.15?1:0};
}
function mutate(p:RPolicy):RPolicy{
 const q:RPolicy=JSON.parse(JSON.stringify(p)),w=rnd(5);
 if(w===0)q.pick[rnd(5)]=picks[rnd(5)];
 else if(w===1){const k=rnd(5);q.cab[k]^=1}
 else if(w===2)q.delay=Math.max(0,q.delay+(rnd(2)?3:-3));
 else if(w===3)q.spam=rnd(2)?0:rnd(7);
 else q.brake=rnd(3)===0?1-q.brake:q.brake;
 return q;
}
const fit=(e:ReturnType<typeof evaluate>)=>e.wins+e.margin/20;
if(!isWorker)(async()=>{
 const a=process.argv.slice(2),mode=a[0]??"driven",iters=Number(a[1]??60),tf=Number(a[2]??6000),tc=Number(a[3]??120),hf=Number(a[4]??6500),hc=Number(a[5]??300);
 const pool=new Pool(),out:any[]=[];
 const named:Record<string,RPolicy>={quiet:quiet(),
  leftSpam:{...quiet(),spam:1},rightSpam:{...quiet(),spam:2},cabSpam:{...quiet(),spam:3},safeCamp:{...quiet(),spam:4},
  lrAlt:{...quiet(),spam:5},lrSame:{...quiet(),spam:6},brakeCamp:{...quiet(),brake:1},depot:{...quiet(),cab:[1,0,0,0,0]},
  kiosk:{...quiet(),cab:[0,0,0,0,1]},depotKiosk:{...quiet(),cab:[1,0,0,0,1]},
  boundary:{...quiet(),pick:[-1,-1,-1,-1,2]},east:{...quiet(),pick:[-1,-1,-1,-1,1]}};
 for(let role=0;role<8;role++){
  const t0=Date.now();
  const base=await pool.run<any>("evaluate",{mode,role,p:quiet(),first:hf,count:hc});
  // Named strategies on the held seeds first.
  const namedRes=await Promise.all(Object.entries(named).map(async([name,p])=>({name,p,held:await pool.run<any>("evaluate",{mode,role,p,first:hf,count:hc})})));
  // Search on training seeds.
  let pop=[quiet(),...Object.values(named),...Array.from({length:Math.max(4,iters/3|0)},random)];
  let scored=await Promise.all(pop.map(async p=>({p,e:await pool.run<any>("evaluate",{mode,role,p,first:tf,count:tc})})));
  scored.sort((x,y)=>fit(y.e)-fit(x.e));
  for(let it=0;it<iters;it++){
   const parents=scored.slice(0,4);
   const kids=await Promise.all(parents.map(async({p})=>{const q=mutate(p);return {p:q,e:await pool.run<any>("evaluate",{mode,role,p:q,first:tf,count:tc})}}));
   scored=[...scored,...kids].sort((x,y)=>fit(y.e)-fit(x.e)).slice(0,12);
  }
  const top=await Promise.all(scored.slice(0,3).map(async s=>({p:s.p,train:s.e,held:await pool.run<any>("evaluate",{mode,role,p:s.p,first:hf,count:hc})})));
  const row={mode,role:R.roles[role],base,named:namedRes,top,ms:Date.now()-t0};
  out.push(row);
  console.log(JSON.stringify({role:row.role,base:{w:base.wins,m:+base.margin.toFixed(2),a:base.alive},
   named:namedRes.map(n=>n.name+":"+n.held.wins.toFixed(2)+"/"+n.held.margin.toFixed(1)+"/"+n.held.alive.toFixed(2)+(n.held.bad.length?"!"+n.held.bad.join(","):"")).join(" "),
   top:top.map(t=>({w:t.held.wins,m:+t.held.margin.toFixed(2),a:t.held.alive,p:t.p,bad:t.held.bad}))}));
 }
 mkdirSync("checks/out/hunt",{recursive:true});
 writeFileSync("checks/out/hunt/rsearch-"+mode+".json",JSON.stringify(out));
 pool.close();
})();
