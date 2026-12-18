// Same actions as the Chrome event tape, with idle human drivers to
// isolate rig cost. Keep every fixed tick, including the three swaps.
import assert from "node:assert/strict";
import {crewLooks} from "../crew-state";
import {SAMPLE_SPECS} from "../avatar/spec";
import {writeFileSync} from "node:fs";
import {newMatch,idle} from "../spine/match";
import {roster} from "../spine/bots";
import {Button,type Input} from "../spine/contract";
import {digest,checkpoint} from "../spine/history";

const schedule=new Map([[0,"d18-transfer"],[34,"works-pick"],[68,"works-trench"],[102,"works-trench"],
 [136,"works-trench"],[170,"works-ladle"],[204,"works-ladle"],[238,"works-forge-power"],
 [272,"works-forge-power"],[306,"works-ladle"],[518,"works-ladle"]] as const);
async function run(){
 let workerCalls=0;
 const crews=roster().map(c=>({...c,human:true}));
 const g=await newMatch(5308,crews,()=>{workerCalls++;throw Error("Works should not dispatch Crossdock traps")},undefined,{map:"works",bodyMode:"ranked",crewLooks:crewLooks(crews,SAMPLE_SPECS[0]!)});
 try{
  g.warmup();globalThis.gc?.();
  const {m}=g,preparations:{tick:number;ms:number;stage:string}[]=[],times:number[]=[];
  const controls=Object.fromEntries(m.crews.map(c=>[c.id,idle])) as Record<string,Input>;
  for(let tick=0;tick<900;tick++){
   const elementId=(schedule as ReadonlyMap<number,string>).get(tick);
   const frame=elementId?{...controls,[m.crews[0].id]:{...idle,buttons:Button.Use,action:{elementId}}}:controls;
   let a=performance.now();
   if(elementId==="works-trench"){
    await g.prepareFrame(frame);
    preparations.push({tick,ms:performance.now()-a,stage:""});
   }
   a=performance.now();await g.step(frame);times.push(performance.now()-a);
   if(elementId==="works-trench")preparations.at(-1)!.stage=m.state.worksTrench.stage;
  }
  assert.deepEqual(preparations.map(p=>p.stage),["cut","boxed","open"]);
  assert.equal(m.state.worksYard.d18Transfer.stage,"delivered");
  assert.equal(m.state.worksPick.phase,"landed");
  assert.equal(m.state.worksForge.receipts.length,1);
  assert.equal(workerCalls,0);
  const windows=Object.entries({D18:[0,34],D15:[34,68],D17:[68,170],D16:[170,900],all:[0,900]}).map(([event,[start,end]])=>{
   const sorted=times.slice(start,end).sort((a,b)=>a-b);
   const slow=times.flatMap((ms,tick)=>tick>=start&&tick<end&&ms>4?[{tick,ms}]:[]);
   return {event,start,endExclusive:end,medianMs:sorted[sorted.length>>1],p95Ms:sorted[Math.ceil(.95*sorted.length)-1],maxMs:sorted.at(-1),over4ms:slow.length,slow};
  });
  return {windows,preparations,workerCalls,crews:m.crews.length,ticks:m.tick,events:m.log.length,
   eventDigest:digest(m.log),final:checkpoint(m),allTickMs:times};
 }finally{g.close()}
}
async function main(){
 const warmup=await run(),measured=await run();
 assert.deepEqual(measured.final,warmup.final);assert.equal(measured.eventDigest,warmup.eventDigest);
 writeFileSync("results/event-times.json",JSON.stringify({warmup,measured},null,2)+"\n");
 console.log(JSON.stringify({windows:measured.windows,preparations:measured.preparations,workerCalls:measured.workerCalls}));
 assert.equal(measured.windows.at(-1)!.over4ms,0,"The full 900-tick event run exceeded the 4 ms budget. See event-times.json.");
}
main().catch(e=>{console.error(e);process.exitCode=1});
