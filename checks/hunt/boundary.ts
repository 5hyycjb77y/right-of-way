// zsh checks/hunt/run.sh boundary <first> <count> [classic|driven]
// Ablation of the last-wave Boundary line found by rsearch: what each part is worth, per role,
// and where the points come from (post points, the first-claim bonus, the efficiency award, rivals knocked out).
import {Pool,serve,isWorker} from "./pool";
import {Driven,Input,seat} from "../../royale/driven";
import {Match} from "../../royale/match";
import {R,final} from "../../royale/rules";
import {writeFileSync,mkdirSync} from "node:fs";

type V={finalPick:number;kiosk:boolean;bots?:"fast"|"steady"};
export const variants:Record<string,V>={quiet:{finalPick:-1,kiosk:false},boundary:{finalPick:2,kiosk:false},kiosk:{finalPick:-1,kiosk:true},
 kioskBoundary:{finalPick:2,kiosk:true},west:{finalPick:0,kiosk:false},east:{finalPick:1,kiosk:false},
 boundarySteady:{finalPick:2,kiosk:false,bots:"steady"},quietSteady:{finalPick:-1,kiosk:false,bots:"steady"}};
function runDriven(s:number,role:number,v:V,keys?:number[]){
 const i=seat(s,role),m=new Driven(s,[i],true,v.bots??"fast");let sent=false;
 while(!m.finished){
  let e=0;const c=m.crews[i];
  if(m.wave===final&&!sent){sent=true;if(v.kiosk)e|=Input.Cab}
  if(m.wave===final&&v.finalPick>=0&&c.offers.length&&!c.done&&!(e&Input.Cab)||m.wave===final&&v.finalPick>=0&&sent&&c.pick!==v.finalPick&&!c.done){
   const n=c.offers.length,cur=c.pick>=n?0:c.pick;if(v.finalPick!==cur&&n)e|=(cur+1)%n===v.finalPick?Input.Right:Input.Left;
  }
  for(const b of [Input.Left,Input.Right,Input.Cab,Input.Safe])if(e&b)m.order(i,b);
  keys?.push(Input.Gas|e);m.tick([Input.Gas]);
 }
 return {m,i};
}
function runClassic(s:number,role:number,v:V){
 const i=seat(s,role),m=new Match(s,[i],true,false,v.bots??"fast");let sent=false;
 while(!m.finished){
  // A pick clears the kiosk toggle, so the pick goes first.
  if(m.wave===final&&!sent){sent=true;if(v.finalPick>=0)m.choose(i,v.finalPick);if(v.kiosk)m.choose(i,3)}
  m.step();
 }
 return {m,i};
}
function measure({first,count,role,name,mode}:{first:number,count:number,role:number,name:string,mode:string}){
 const v=variants[name];let wins=0,score=0,margin=0,alive=0,first_=0,post=0,eff=0,rivalsKo=0,boundaryFirst=0,botBoundary=0;
 for(let s=first;s<first+count;s++){
  const {m,i}=mode==="classic"?runClassic(s,role,v):runDriven(s,role,v),c=m.crews[i];
  wins+=+(m.winner===i);score+=c.score;margin+=c.score-Math.max(...m.crews.filter(x=>x.i!==i).map(x=>x.score));alive+=+!c.ko;
  for(const row of m.log){
   if(row.i===i&&row.action==="first"){first_+=row.points;if(row.detail==="Boundary")boundaryFirst++}
   if(row.i===i&&row.action==="receipt"&&row.wave===final+1)post+=row.points;
   if(row.i===i&&row.action==="efficiency")eff+=row.points;
   if(row.i!==i&&row.action==="receipt"&&row.wave===final+1&&row.detail==="Boundary")botBoundary++;
  }
  rivalsKo+=m.crews.filter(x=>x.i!==i&&x.ko).length;
 }
 const k=(x:number)=>+(x/count).toFixed(3);
 return {mode,role:R.roles[role],name,n:count,win:k(wins),score:k(score),margin:k(margin),alive:k(alive),firstPts:k(first_),boundaryFirst:k(boundaryFirst),
  lastWavePts:k(post),efficiency:k(eff),rivalsKo:k(rivalsKo),botsBankingBoundary:k(botBoundary)};
}
serve({measure,tape:({s,role,name}:any)=>{const keys:number[]=[];const {m,i}=runDriven(s,role,variants[name],keys);return {keys,hash:m.hash(),win:m.winner===i,score:m.crews[i].score}}});
if(!isWorker)(async()=>{
 const [f,n,mode]=process.argv.slice(2),first=Number(f??6700),count=Number(n??300),md=mode??"driven",pool=new Pool();
 const jobs=[];for(let role=0;role<8;role++)for(const name of Object.keys(variants))jobs.push({first,count,role,name,mode:md});
 const rows=await pool.map<any>("measure",jobs);
 for(const r of rows)console.log(JSON.stringify(r));
 mkdirSync("checks/out/hunt",{recursive:true});
 writeFileSync("checks/out/hunt/boundary-"+md+"-"+first+".json",JSON.stringify(rows));
 if(md==="driven"){
  // Seeded tapes: the Flatbed and Broom lines on the first seed of the range.
  for(const role of [2,4]){const t=await pool.run<any>("tape",{s:first,role,name:role===2?"kioskBoundary":"boundary"});
   writeFileSync("checks/out/hunt/tape-driven-"+R.roles[role].toLowerCase()+"-"+first+".json",JSON.stringify({seed:first,seat:seat(first,role),bots:"fast",version:"Driven solo, keys per 60 Hz tick: Gas=1 Left=4 Right=8 Cab=16",keys:rle(t.keys),hash:t.hash,win:t.win,score:t.score}));}
 }
 pool.close();
})();
function rle(a:number[]){const o:[number,number][]=[];for(const k of a){const l=o.at(-1);if(l&&l[0]===k)l[1]++;else o.push([k,1])}return o}
