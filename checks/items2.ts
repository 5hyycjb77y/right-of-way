import {Race,Key,type Runner,type Config} from "../prix/race";
import {survey,point,type Survey} from "../prix/course";
import {field,movableSpan,type Site} from "../items/road";
import {rules} from "../items/rules";
import type {ItemPolicy} from "../items/dispatch";
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";

const f=[survey(false),survey(true)];
const tests=[[706,2239,170000],[760,1740,155000]] as const;
function replay(cfg:Config,fit:Survey,policy:ItemPolicy,dip=false,omit="",watch?:number) {
 let details:unknown=null;const liftWhileLive:number[]=[];const interventions:{tick:number;crew:number;was:number;minimum:number;triggers:number}[]=[];
 const r=new Race(cfg,fit,omit,policy),bot=r.bot.bind(r);
 let active:{crew:number;until:number;row:typeof interventions[number]}|undefined;
 const completed=new Set<number>();
 if(dip)r.bot=(q:Runner)=>{
  let input=bot(q);const items=r.items;
  // Same crew across matched arms. No state or resource edits: an ordinary
  // brake command before crossing a low-stock native pad.
  if(!items||q.i!==cfg.seed%8||q.finish||q.gate<1||q.route<0||q.pit||q.service||q.held>r.tick)return input;
  if(active&&r.tick>=active.until){completed.add(active.crew);active=undefined}
  const standings=r.standings(),rank=standings.indexOf(q)+1;
  if(active){active.row.minimum=Math.max(active.row.minimum,rank);active.row.triggers++;return (input&~Key.Gas)|Key.Brake}
  if(completed.has(q.i)||rank!==4||q.speed<1000)return input;
  const rival=standings[4],gap=q.mm-rival.mm;
  if(rival.gate!==q.gate||rival.route!==q.route||rival.speed<q.speed-200||gap<0||gap>1600)return input;
  const stock=items.kits[q.i];
  const p=items.pads.find(p=>p.gate===q.gate&&p.lane===q.route&&p.ready<=r.tick&&
      p.mm>q.mm&&p.mm-q.mm<=q.speed*.32&&p.mm-q.mm>=q.speed*.08&&(p.kind?stock.foam===0:stock.laser<=1));
  if(!p)return input;
  const row={tick:r.tick,crew:q.i,was:rank,minimum:rank,triggers:1};interventions.push(row);
  active={crew:q.i,until:r.tick+18,row};
  return (input&~Key.Gas)|Key.Brake;
 };
 while(!r.done&&r.tick<36000){
  const tick=r.tick;
  const before=watch===tick?{signal:{...r.signals[0]},lift:r.shut(0),held:r.held(0),reserved:r.reserved(0),boats:r.runners.map(q=>({crew:q.i,gate:q.gate,route:q.route,pose:r.pose(q)})),n:r.events.length}:undefined;
  if(watch!==undefined&&tick>=watch&&tick<watch+rules.foam.life&&r.shut(0))liftWhileLive.push(tick);
  r.step();
  if(before)details={...before,events:r.events.slice(before.n).filter(e=>e.kind==="wall"||e.kind==="refusal")};
 }
 assert(r.done,JSON.stringify(cfg));
 const standings=r.standings(),gate=r.events.filter(e=>e.kind==="gate"&&e.gate===0).map(e=>e.i),pick=cfg.seed%8;
 assert.equal(gate.length,8);
 const counts=Object.fromEntries(["tag","wall","reload","sweep","refusal"].map(k=>[k,r.events.filter(e=>e.kind===k).length]));
 const rank=standings.findIndex(q=>q.i===pick)+1;
 const stock=r.events.filter(e=>e.kind==="reload"&&e.i===pick).map(e=>({tick:e.tick,rank:e.rank,pad:e.pad,stock:e.stock}));
 return {r,summary:{winner:standings[0].entry,crew:standings[0].i,first:gate[0]===standings[0].i,last:standings.slice(0,3).some(q=>q.i===gate[7]),flag:standings[0].finish,tick:r.tick,hash:r.fingerprint(),counts,dip:{crew:pick,rank,flag:standings[rank-1].finish,interventions,stock}},details,liftWhileLive};
}
function replayDry(fit:Survey,seed:number,mm:number,raised:boolean){
 const r=new Race({seed,bell:false,items:true,human:true,pick:"flatbed",round:1},fit),q=r.runners[0];
 for(const x of r.runners)x.start=x.i?9999:0;
 q.gate=1;q.verified=1;q.route=0;q.mm=mm-rules.foam.throw;
 q.stamp=q.receipts[1][0].id;r.tick=100;
 if(raised)r.signals[0]={due:99,until:200,ready:1000,by:7};
 assert.equal(r.shut(0),raised);
 const n=r.items!.kits[0].foam;r.items!.begin(rules.keys.front);
 return {raised,rejected:r.items!.walls.length===0&&r.items!.kits[0].foam===n&&r.events.at(-1)?.kind==="refusal"};
}
function bridge(){
 for(const [seed,tick,mm] of tests){
  const fit=f[0],at={gate:1,lane:0,mm};
  const cfg={seed,bell:false,items:true,human:false,pick:"flatbed",round:1};
  const before=replay(cfg,fit,"archive-items1",false,"",tick),after=replay(cfg,fit,"last-gate",false,"",tick);
  const proof=field(fit,at,true,false);assert(proof);
  const blocked=field(fit,at,true,true);assert.equal(blocked,null);
  const p=point(fit.gates[1].routes[0],mm),memo=movableSpan(fit,p);
  assert(memo.touches);
  assert(before.r.events.some(e=>e.tick===tick&&e.kind==="wall"&&e.wall?.mm===mm));
  assert(!after.r.events.some(e=>e.kind==="wall"&&e.wall?.gate===1&&e.wall?.lane===0&&e.wall?.mm===mm));
  const raised=replayDry(fit,seed,mm,true),seated=replayDry(fit,seed,mm,false);
  assert(raised.rejected&&seated.rejected);
  for(const [label,variant] of [["before",before],["after",after]] as const){
   const d=variant.details as any,range=memo.passage!;
   const X=(x:number)=>355+x/95,Y=(y:number)=>255-y/95;
   const box=(a:readonly number[],c:string,stroke:string)=>'<rect x="'+X(a[0])+'" y="'+Y(a[3])+'" width="'+(X(a[2])-X(a[0]))+'" height="'+(Y(a[1])-Y(a[3]))+'" fill="'+c+'" stroke="'+stroke+'"/>';
   const deck=[-16000,4000,4000,16000],wall=memo.wall;
   const present=d.events.some((e:any)=>e.kind==="wall"&&e.wall?.mm===mm);
   const road=[-29000,5000,29000,15000];
   const arr=Array.from({length:65},(_,i)=>point(proof.path,proof.path.length*i/64));
   const active=label==="before"&&present;
   const title=seed+" / tick "+tick+" · "+label.toUpperCase();
   const svg='<svg xmlns="http://www.w3.org/2000/svg" width="720" height="290" viewBox="0 0 720 290"><rect width="720" height="290" fill="#111c29"/>'+
     '<g font-family="system-ui" fill="#fff"><text x="22" y="29" font-size="20">'+title+'</text><text x="22" y="53">Grand Prix bridge gate '+(d.lift?'closed / lifted signal':'open / deck seated signal')+'; angles not modeled in this race</text>'+
     '<text x="22" y="77">'+(active?'Accepted wall; static route proof only':'Movable support intersects: wall admission refused')+'</text></g>'+
     box(road,'#526278','none')+box(deck,d.lift?'#334052':'#39978a','#8af3de')+box(range,'none','#f6c662')+
     '<polyline points="'+arr.map(k=>X(k.x)+','+Y(k.y)).join(' ')+'" fill="none" stroke="'+(active?'#f6c662':'#9b9da8')+'" stroke-width="2"'+(active?'':' stroke-dasharray="5 3"')+'/>'+
     box(wall,active?'#f58972':'none','#ff9f91')+'<text x="22" y="275" font-family="system-ui" font-size="11" fill="#fff">Mint: bridge slot · yellow envelope: candidate path support · coral: foam footprint (outlined when refused)</text></svg>';
   writeFileSync("proof/items2-"+seed+"-"+label+".svg",svg);
  }
  writeFileSync("proof/items2-"+seed+".json",JSON.stringify({seed,tick,at,p,memo,before:before.details,after:after.details,old:before.summary,new:after.summary,staticProof:proof.proofs[0],manualGuardControls:{raised,seated},closedDuringNominalLife:{before:before.liftWhileLive.length,after:after.liftWhileLive.length,firstBefore:before.liftWhileLive[0],firstAfter:after.liftWhileLive[0]}},null,2)+"\n");
  console.log(seed,tick,"reproduced archived wall; permanent guard rejects",JSON.stringify({before:(before.details as any).lift,after:(after.details as any).lift}));
 }
}
const args=process.argv.slice(2);mkdirSync("proof",{recursive:true});
if(args[0]==="bridge"){bridge();process.exit(0)}
const [start,n,side,action]=args;
const m=Number(start),count=Number(n),policy=side as ItemPolicy;
assert(Number.isSafeInteger(m)&&Number.isSafeInteger(count)&&count>0);
assert(["archive-items1","last-gate","flat","live-rank"].includes(policy));
for(let seed=m;seed<m+count;seed++){
 const fit=f[seed%2],cfg={seed,bell:!!(seed%2),items:true,human:false,pick:"flatbed",round:1};
 const on=replay(cfg,fit,policy),off=(action==="final"||action==="balance")?replay({...cfg,items:false},fit,policy):undefined;
 const dip=action==="dip"?replay(cfg,fit,policy,true):undefined;
 const late=action==="final"?on.r.events.filter(e=>(e.kind==="wall"||e.kind==="tag")&&e.tick>=on.summary.flag-rules.late&&e.tick<on.summary.flag).map(e=>[e.use,replay(cfg,fit,policy,false,e.use).summary.crew!==on.summary.crew]):undefined;
 console.log(JSON.stringify({seed,bell:cfg.bell,policy,on:on.summary,off:off?.summary,dip:dip?.summary,late}));
}
