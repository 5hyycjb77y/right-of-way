// zsh checks/hunt/run.sh gsearch <pick> [iterations] [train-first] [train-count] [held-first] [held-count] [circuit|bell]
// Random search plus hill climbing over GP key policies (signals, lines, orders, pit, swap, misses, items, blocking)
// against the Fast native field. Fitness = margin over the field's best + 4 × places gained over gas-only.
import {Pool,serve,isWorker} from "./pool";
import {play,gasOnly,type Policy} from "./gp";
import {writeFileSync,mkdirSync} from "node:fs";

function evaluate({pick,p,first,count,bell}:{pick:string,p:Policy,first:number,count:number,bell:boolean}){
 const rows=[];
 for(let s=first;s<first+count;s++){const r=play(s,bell,pick,p);rows.push({seed:s,human:r.human,field:r.fieldBest,place:r.place,bad:r.bad})}
 return rows;
}
serve({evaluate});
const rnd=(n:number)=>Math.floor(Math.random()*n),coin=(q=.5)=>Math.random()<q;
const mask=(q:number)=>{let m=0;for(let g=0;g<11;g++)if(coin(q))m|=1<<g;return m};
function random():Policy{
 return {sig:[rnd(4)*+coin(.4),rnd(4)*+coin(.4),rnd(4)*+coin(.4)] as [number,number,number],inside:mask(.1),wide:mask(.1),order:rnd(3),
  box:+coin(.15),tool:rnd(3),cab:+coin(.2),miss:coin(.1)?1<<rnd(11):0,laser:+coin(.5),foam:coin(.4)?1+rnd(2):0,
  brake:coin(.15)?1<<rnd(11):0,park:coin(.5)?60*rnd(20):0,stall:0};
}
function mutate(p:Policy):Policy{
 const q:Policy=JSON.parse(JSON.stringify(p));
 switch(rnd(10)){
  case 0:q.sig[rnd(3)]=rnd(4);break;
  case 1:q.inside^=1<<rnd(11);break;
  case 2:q.wide^=1<<rnd(11);break;
  case 3:q.order=rnd(3);break;
  case 4:q.box^=1;q.tool=rnd(3);break;
  case 5:q.cab^=1;break;
  case 6:q.miss=coin()?0:1<<rnd(11);break;
  case 7:q.laser^=1;break;
  case 8:q.foam=rnd(3);break;
  default:q.brake=coin()?0:1<<rnd(11);q.park=60*rnd(30);
 }
 return q;
}
type Rows=ReturnType<typeof evaluate>;
function score(rows:Rows,base:Rows){
 let s=0;
 rows.forEach((r,i)=>{
  const h=Number.isFinite(r.human)?r.human:400;
  s+=(r.field-h)+4*(base[i].place-r.place);
 });
 return s/rows.length;
}
const summary=(rows:Rows,base:Rows)=>({margin:+(rows.reduce((a,r)=>a+(r.field-r.human),0)/rows.length).toFixed(2),
 vsGas:+(rows.reduce((a,r,i)=>a+(base[i].human-r.human),0)/rows.length).toFixed(2),
 wins:rows.filter(r=>r.place===1).length,gasWins:base.filter(r=>r.place===1).length,
 placeGain:+(rows.reduce((a,r,i)=>a+(base[i].place-r.place),0)/rows.length).toFixed(2),bad:[...new Set(rows.flatMap(r=>r.bad))]});
if(!isWorker)(async()=>{
 const a=process.argv.slice(2),pick=a[0]??"flatbed",iters=Number(a[1]??15),tf=Number(a[2]??6000),tc=Number(a[3]??12),hf=Number(a[4]??6600),hc=Number(a[5]??40),bell=a[6]==="bell";
 const pool=new Pool();
 // Evaluate each policy seed-parallel: one job per seed.
 const ev=async(p:Policy,first:number,count:number)=>(await Promise.all(Array.from({length:count},(_,k)=>pool.run<Rows>("evaluate",{pick,p,first:first+k,count:1,bell})))).flat();
 const baseT=await ev(gasOnly(),tf,tc);
 let pop=await Promise.all([gasOnly(),...Array.from({length:8},random)].map(async p=>({p,rows:await ev(p,tf,tc)})));
 const fit=(x:{rows:Rows})=>score(x.rows,baseT);
 pop.sort((x,y)=>fit(y)-fit(x));
 for(let it=0;it<iters;it++){
  const kids=await Promise.all(pop.slice(0,3).map(async x=>{const p=mutate(x.p);return {p,rows:await ev(p,tf,tc)}}));
  pop=[...pop,...kids].sort((x,y)=>fit(y)-fit(x)).slice(0,8);
  console.log("iter",it,pick,fit(pop[0]).toFixed(2),JSON.stringify(summary(pop[0].rows,baseT)));
 }
 const baseH=await ev(gasOnly(),hf,hc);
 const top=[];
 for(const x of pop.slice(0,2)){const held=await ev(x.p,hf,hc);top.push({p:x.p,train:summary(x.rows,baseT),held:summary(held,baseH),heldRows:held})}
 for(const t of top)console.log("HELD",pick,JSON.stringify(t.p),JSON.stringify(t.held));
 mkdirSync("checks/out/hunt",{recursive:true});
 writeFileSync("checks/out/hunt/gsearch-"+pick+(bell?"-bell":"")+".json",JSON.stringify({pick,bell,baseH,top}));
 pool.close();
})();
