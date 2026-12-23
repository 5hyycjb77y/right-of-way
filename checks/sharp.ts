// The picture sharpens itself while frames come on time and backs off when they run late.
//   ./rc.sh <you> sharp [stubborn|eager]     the two faults must go red
import {Sharp} from "../render/sharp";
const fault=(process.argv[2]??"").replace("--fault=","");
if(!["","stubborn","eager"].includes(fault)){console.log("no such fault:",fault);process.exit(2)}
let bad=0;const say=(ok:boolean,...a:unknown[])=>{if(!ok)bad++;console.log(ok?"  ok  ":"  FAIL",...a)};
/** Run for some seconds on a machine whose frames take gap(ratio, second) ms. */
function run(seconds:number,gap:(ratio:number,at:number)=>number,screen=2,w=1440,h=900){
 const s=new Sharp() as any;
 let ratio=1,t=0,changes=0,late=0,top=1,settled=0,blurred=0;
 while(t<seconds){const ms=gap(ratio,t),was=s.step;let next=s.frame(ms,w,h,screen);t+=ms/1000;
  if(fault==="eager")s.wait=[0,60,60];if(fault==="stubborn"&&s.step<was){s.step=was;next=ratio}
  if(ms>22)late+=ms/1000;if(next!==ratio){changes++;settled=t}if(next<ratio)blurred++;ratio=next;top=Math.max(top,ratio)}
 return {ratio,changes,late,top,settled,blurred};
}
const f=(v:number)=>v.toFixed(2);
let r=run(600,()=>16.7);
say(r.ratio===2&&r.changes===2&&r.settled<6,"a laptop that keeps up: goes to",r.ratio,"in",f(r.settled),"s and stays there for ten minutes, changes",r.changes);
r=run(60,()=>8.3);say(r.ratio===2&&r.changes===2,"a 120 Hz screen: goes to",r.ratio,"changes",r.changes);
r=run(60,()=>16.7,1);say(r.ratio===1&&!r.changes,"an ordinary screen: stays at",r.ratio);
r=run(60,()=>16.7,3,844,390);say(r.ratio===2,"a phone with three pixels a point: stops at",r.ratio);
r=run(60,()=>33.4,3,844,390);say(r.ratio===1&&!r.changes,"a phone saving its battery at 30 frames a second: stays at",r.ratio);
r=run(60,()=>16.7,2,2560,1440);say(Math.abs(r.ratio-1.188)<.01,"a very large window: stops at",f(r.ratio)+", which is",(2560*1440*r.ratio**2/1e6).toFixed(1),"million pixels");
// Two in three frames late at 2, fine at 1.5.
let k=0;r=run(600,ratio=>ratio>1.6&&k++%3?33.4:16.7);
say(r.top===2&&r.ratio===1.5&&r.blurred<=4&&r.late<6,"a laptop that can hold 1.5 but not 2: ends at",r.ratio+", tried 2",r.blurred,"times in ten minutes, late for",f(r.late),"s of 600");
r=run(600,ratio=>ratio>1.1?40:16.7);say(r.ratio===1&&r.blurred<=4&&r.late<6,"one that can only hold 1: ends at",r.ratio+", tried",r.blurred,"times, late for",f(r.late),"s of 600");
r=run(120,(ratio,t)=>t>30&&t<33?33.4:16.7);say(r.blurred>=1&&r.ratio===2,"three busy seconds: steps down",r.blurred,"and is back at",r.ratio,"after",f(r.settled),"s");
r=run(60,(ratio,t)=>t>20&&t<20.2?100:16.7);say(!r.blurred,"a hitch of a fifth of a second: steps down",r.blurred,"times");
let gone=false;r=run(60,(ratio,t)=>{if(t>20&&!gone){gone=true;return 20000}return 16.7});say(!r.blurred&&r.ratio===2,"a hidden tab for 20 s: steps down",r.blurred,"times");
console.log(bad?bad+" FAILED":"sharp passes");process.exit(bad?1:0);
