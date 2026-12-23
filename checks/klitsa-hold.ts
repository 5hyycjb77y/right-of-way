// She may not leave with a tyre, a shoe or a chair wheel on either ramp, or with a ramp part way. And she must go once it is clear.
// One rule is watched on every tick of every case below. --fault=<name> breaks one part of the hold and must turn this red.
import assert from "node:assert/strict";
import {stage,type Stage} from "./klitsa-trip";
import {site} from "../station9/site";
import {Berth} from "../station9/klitsa/berth";
import FC from "../station9/klitsa/core.js";
const fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8),top=FC.GEO.ramp.raisedDeg*FC.RAD;
const rows:any[]=[],bad:string[]=[];let ticks=0,worst=Infinity,worstAt="";
const N=(s:number)=>-549-s/1000,E=(l:number)=>500+l/1000;
// Where things are, worked out here from the drawings and not borrowed from the code under test.
const hinge=229549,far={ramp:[hinge-6000,hinge] as const}; // N -778.549, from MALAHAT-05's own table
function onRamp(b:any,[e,n]:readonly [number,number]){
 const s=(-549-n)*1000,l=(e-500)*1000;
 return Math.abs(l)<=2050&&(s>=0&&s<=6000||s>=far.ramp[0]&&s<=far.ramp[1]);
}
function guard(s:Stage,name:string){
 const b=s.berth;let shift=b.shift,near=b.run.angle,span=b.far.gear.angle,q=b.far.gear.q,gq=b.run.gq,seated=b.run.phase;
 s.watch=()=>{
  ticks++;const g=b.far.gear,going=b.shift!==shift,at=" at tick "+b.run.tick+", trip "+b.trip+", shift "+b.shift.toFixed(6);
  if(going){
   for(const t of b.current?.tyres??[])if(t.owner!=="deck")bad.push(name+": left with tyre "+t.id+" on "+t.owner+at);
   // Leaving means the first 60 mm. After that the ramps are up and over open water.
   const away=shift<.06&&b.shift>shift||171-shift<.06&&b.shift<shift;
   if(away)for(const p of b.people)for(const f of p.touch)if(onRamp(b,f))bad.push(name+": left with "+p.id+" on a ramp at E "+f[0].toFixed(3)+" N "+f[1].toFixed(3)+at);
   if(away)for(const p of b.people)for(const [e,n] of p.touch){const [x,y]=FC.into(b.run.B.D,[(-549-n)*1000,(e-500)*1000,b.run.B.D.o[2]]);
    if(Math.abs(y)<3000&&(x>=0&&x<FC.GEO.ferry.gateX||x>45219&&x<=FC.GEO.ferry.loa))bad.push(name+": left with "+p.id+" outside the gate at E "+e.toFixed(3)+" N "+n.toFixed(3)+at)}
   if(Math.abs(b.run.angle-top)>1e-9||b.run.angle!==near)bad.push(name+": left with the Chester ramp part way"+at);
   if(Math.abs(g.angle-top)>1e-9||g.angle!==span||g.q!==0)bad.push(name+": left with the Malahat ramp or gate part way"+at);
  }
  // Swinging steel may not move under anyone. A seated ramp rides the deck, and that is allowed.
  const free=(moved:boolean,seat:boolean)=>moved&&!seat;
  if(free(Math.abs(b.run.angle-near)>1e-12,b.run.phase==="seated"||seated==="seated"&&b.trip<=2))for(const p of b.people)for(const f of p.touch)if((f[1]>-556))if(onRamp(b,f))bad.push(name+": Chester ramp swung under "+p.id+at);
  if(free(Math.abs(g.angle-span)>1e-12,g.phase==="seated"))for(const p of b.people)for(const f of p.touch)if(f[1]<-770&&onRamp(b,f))bad.push(name+": Malahat ramp swung under "+p.id+at);
  if(going&&b.current)for(const t of b.current.tyres){const d=Math.min(t.s-6000,far.ramp[0]-t.s);if(b.shift<.05||b.shift>170.95)if(d<worst){worst=d;worstAt=name+at}}
  shift=b.shift;near=b.run.angle;span=g.angle;q=g.q;gq=b.run.gq;seated=b.run.phase;
 };
}
function sabotage(b:any){
 if(fault==="shoes")b.standing=()=>[];
 if(fault==="tyres"){const g=Object.getPrototypeOf(b.far.gear);g.blocks=()=>[];b.unready=()=>[]}
 if(fault==="steel"){const lie=b.lie;b.lie=function(){lie.call(this);if(this.far.gear.mode==="closing"){this.trip=2401}}}
 if(fault==="forget")b.depart=function(){return this.blocks()};
}
// One real drive down and aboard, then every case starts from a save of it.
const first=stage(true);first.quay();
assert.ok(first.wait(1800,()=>first.berth.run.released));
const quay=first.berth.save();
first.roll(1,.18,()=>first.p().y<=-572.6);first.wait(20);
const bay=first.berth.save();assert.ok(first.wait(400,()=>!!first.berth.trip));
assert.ok(first.wait(2400,()=>first.berth.docked));
const landed=first.berth.save();assert.ok(first.wait(2400,()=>first.berth.far.gear.released));
const green=first.berth.save();
// One game, taken back to a save for each case. Building a new one costs more than the whole crossing.
const only=process.argv.find(a=>a.startsWith("--only="))?.slice(7);let holds=0;
function from(save:string,name:string){
 const s=first;s.watch=()=>{};assert.ok(s.berth.load(save,s.truck));sabotage(s.berth);guard(s,name);holds=s.held;return s;
}
function report(name:string,expected:string,measured:any,ok:boolean){rows.push({case:name,expected,measured:typeof measured==="string"?measured:JSON.stringify(measured),ok});if(!ok)bad.push(name+": expected "+expected+", got "+JSON.stringify(measured))}
const goes=(s:Stage,n=1500)=>{const t=s.berth.run.tick,was=s.berth.shift;return s.wait(n,()=>s.berth.shift!==was)?s.berth.run.tick-t:0};
const ashore=(s:Stage)=>{s.roll(1,.18,()=>s.all("apron")&&s.p().y<-781.6);s.wait(20)};
const aboard=(s:Stage)=>s.roll(-1,.25,()=>s.p().y>=-745.5,4000);
{
 const s=from(green,"stop on the ramp");
 s.roll(1,.18,()=>s.owners().slice(0,2).every((o:any)=>o==="span"));s.wait(40);
 const own=s.owners().join(" "),why=s.berth.depart(),left=goes(s,3000);
 report("stop on the ramp, ask, wait 3,000 ticks","stays, with a reason",{own,why,left},!left&&why.length>0&&own.includes("span"));
 ashore(s);const on=s.all("apron");aboard(s);const went=goes(s);
 report("then ashore, back aboard, park","goes once",{ashore:on,wentAfter:went,held:s.held-holds},on&&went>0);
}
{
 const s=from(green,"reversing");ashore(s);
 s.roll(-1,.25,()=>s.owners().slice(2).every((o:any)=>o==="span"));s.wait(40);
 const why=s.berth.depart(),left=goes(s,1200);
 s.roll(-1,.25,()=>s.owners().slice(2).every((o:any)=>o==="deck")&&s.owners()[0]==="span");s.wait(40);
 const half=s.berth.depart(),left2=goes(s,1200);
 report("reversing aboard, stopped twice on the way","stays both times",{why,half,left,left2},!left&&!left2&&why.length>0&&half.length>0);
 aboard(s);report("reversing aboard, then parked","goes",goes(s),true&&s.berth.shift<171);
}
{
 const s=from(quay,"half boarding");
 s.roll(1,.18,()=>s.owners()[0]==="ramp"&&s.owners()[1]==="ramp");s.wait(40);const a=s.berth.depart(),l1=goes(s,1500);
 s.roll(1,.18,()=>s.owners()[0]==="deck"&&s.owners()[1]==="deck");s.wait(40);const b=s.berth.depart(),l2=goes(s,1500);
 report("half boarded at Chester, front then all but the back axle","stays both times",{a,b,l1,l2,own:s.owners().join(" ")},!l1&&!l2&&a.length>0&&b.length>0);
 s.roll(1,.18,()=>s.p().y<=-572.6);report("then parked in the bay","goes",goes(s),s.berth.shift>0);
}
{
 const once=from(green,"ask once");once.berth.depart();const a=goes(once);
 const twice=from(green,"ask twice"),t0=twice.berth.run.tick;twice.berth.depart();twice.berth.depart();
 for(let n=0;n<1500&&twice.berth.shift===171;n++){if(n%7===0)twice.berth.depart();twice.step()}
 const b=twice.berth.run.tick-t0;
 report("ask twice, and again every 7 ticks","same tick as asking once",{once:a,again:b},a>0&&a===b);
}
for(const [who,save,place] of [["a shoe",bay,[0,3000]],["a shoe",green,[300,hinge-3000]],["a chair wheel",bay,[1700,200]],["a chair wheel",green,[-1900,hinge-5900]],["a shoe",green,[0,2000]],["a shoe",bay,[0,hinge-100]]] as [string,string,number[]][]){
 const s=from(save,who+" on a ramp at s "+place[1]),b=s.berth;
 b.people=[{id:who,touch:[[E(place[0]),N(place[1])]]}];
 const why=b.depart(),left=goes(s,1500);b.people=[];const went=goes(s);
 report(who+" at l "+place[0]+", s "+place[1]+" ("+(save===bay?"from Chester":"from Malahat")+")","stays, then goes",{why,left,went},!left&&went>0&&why.length>0);
}
{
 // Step on at every stage of casting off, at both ends.
 let left=0,stuck=0,n=0;
 for(const [save,s0] of [[bay,2500],[green,hinge-2500]] as const)for(let k=0;k<700;k+=23){
  const s=from(save,"steps on "+k+" ticks into casting off"),b=s.berth;b.depart();
  s.wait(k,()=>b.shift!==(save===bay?0:171));if(b.shift!==(save===bay?0:171))continue;n++;
  b.people=[{id:"late walker",touch:[[500,N(s0)]]}];if(goes(s,800))left++;
  b.people=[];if(!goes(s))stuck++;
 }
 report("walks on while the ramp is lifting, "+n+" moments","never leaves, always goes after",{left,stuck},!left&&!stuck&&n>20);
}
{
 // The bare end of the deck, between the gate and the edge. Nothing swings there. Nobody is to be left there either.
 const ends=[[bay,(b:any)=>FC.at(b.run.B.D,1500,900,0)],[green,(b:any)=>FC.at(b.run.B.D,46600,-900,0)]] as const;let left=0,stuck=0,n=0,slow=0;
 for(const [save,where] of ends)for(let k=0;k<640;k+=k<240?40:80){
  const s=from(save,"outside the gate, "+k+" ticks into casting off"),b=s.berth,home=save===bay?0:171;if(k)b.depart();s.wait(k,()=>b.shift!==home);if(b.shift!==home)continue;n++;
  const stand=()=>{const [u,v]=where(b);b.people=[{id:"straggler",touch:[[E(v),N(u)]]}]};
  stand();if(!k)b.depart();for(let i=0;i<700&&b.shift===home;i++){stand();s.step()}if(b.shift!==home)left++;
  b.people=[];const t=goes(s,2600);if(!t)stuck++;slow=Math.max(slow,t);
 }
 report("stands between the gate and the edge, "+n+" moments, both ends","never leaves, opens again, always goes after",{left,stuck,longestWaitAfter:slow},!left&&!stuck&&n>12);
 const s=from(green,"nobody knows where"),b=s.berth,out:any={};
 for(const [k,touch] of [["no position",[]],["not a number",[[NaN,NaN]]]] as [string,number[][]][]){b.people=[{id:"somebody",touch}];b.depart();out[k]=goes(s,900)?"left":"held"}
 b.people=[];out.then=goes(s);
 report("someone whose place is unknown","held, then goes",out,out["no position"]==="held"&&out["not a number"]==="held"&&out.then>0);
}
{
 // The page's own clock: at most 6 ticks a frame, however long the frame took.
 const s=from(green,"long stall"),b=s.berth;b.people=[{id:"walker",touch:[[500,N(hinge-2500)]]}];b.depart();
 let previous=0,debt=0,most=0;const t0=b.run.tick;
 for(const now of [16,33,50,60050,60066,180000,180016])
 {const was=b.run.tick;debt+=Math.min(6,(now-(previous||now))*.06);while(debt>=1){s.step();debt--}previous=now;most=Math.max(most,b.run.tick-was)}
 const held=b.shift===171;b.people=[];
 report("three minutes of stalled frames with a walker on the ramp","at most 6 ticks a frame, still held, then goes",{ticks:b.run.tick-t0,most,held,went:goes(s)},held&&most<=6&&b.shift<171);
}
{
 const s=from(green,"save in the hold"),b=s.berth;b.people=[{id:"walker",touch:[[500,N(hinge-2500)]]}];b.depart();s.wait(40);
 const good=b.save();let torn=0;s.wait(300);const live=s.p().y;
 const kept=()=>JSON.stringify([b.trip,b.shift,b.run.tick,b.far.gear.angle,s.truck.c.pose]),before=kept();
 for(let k=0;k<good.length;k+=31)if(b.load(good.slice(0,k),s.truck)||kept()!==before)torn++;
 const altered=good.replace('\\"shift\\":171','\\"shift\\":170');assert.notEqual(altered,good);
 const changed=b.load(altered,s.truck)||kept()!==before;
 from(good,"loaded twin").wait(300);const again=s.p().y,angle=b.far.gear.angle;
 const t=from(good,"loaded"),still=goes(t,900),same=(from(good,"loaded twice").wait(300),s.p().y===again&&b.far.gear.angle===angle);
 from(good,"loaded and cleared").wait(5);b.people=[];const went=goes(s);
 report("save torn at "+Math.ceil(good.length/31)+" places, then loaded whole","torn refused, whole one still holds, then goes",{torn,changed,still,same,driftMm:+(1000*Math.abs(live-again)).toFixed(6),went},!torn&&!changed&&!still&&went>0&&same&&Math.abs(live-again)<1e-6);
}
{
 // Jams. A passenger waiting behind a shut gate stands in the way of the leaves. A truck that never landed still wants to go home.
 const s=from(landed,"waits behind the gate"),b=s.berth;b.people=[{id:"passenger",touch:[[500,-549-(171000+5500+45219-700)/1000]]}];
 const never=!s.wait(3000,()=>b.far.gear.released),hint=b.hint();b.people=[];const then=s.wait(1500,()=>b.far.gear.released);
 report("passenger against the shut gate","gate waits and says so, opens when they step back",{never,hint,then},never&&then&&/passenger/i.test(hint));
 const w=from(landed,"never lands"),c=w.berth;c.people=[{id:"angler",touch:[[500,N(hinge-1000)]]}];
 w.wait(3700);w.roll(-1,.2,()=>w.p().y>-743.6,60);w.wait(400);const asked=c.asked,stay=c.shift===171;c.people=[];
 report("ramp never came down, driver gives up and goes home","can ask, holds, goes when the ramp is clear",{asked,stay,went:goes(w)},asked&&stay&&c.shift<171);
}
{
 // Bad drivers and wandering feet. Then everyone behaves, and she has to be able to go.
 let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;let sailed=0,jam=0;const runs=Number(process.argv.find(a=>a.startsWith("--runs="))?.slice(7)??24);
 for(let k=0;k<runs;k++){
  const s=from([quay,bay,landed,green][k%4],"random "+k),b=s.berth;let gas=0,steer=0,f:[number,number][]=[];const t0=b.shift;
  for(let i=0;i<2600;i++){
   if(i%40===0){gas=rnd()<.3?0:(rnd()<.62?1:-1)*(.1+.5*rnd());steer=rnd()<.55?0:rnd()<.5?1:-1}
   if(i%130===0)f=rnd()<.45?[]:[[498+4*rnd(),rnd()<.5?-549-7*rnd():N(hinge-7000*rnd())]];
   if(f.length){f=f.map(([e,n])=>[e+.02*(rnd()-.5),n+.03*(rnd()-.5)])}
   b.people=f.length?[{id:"wanderer",touch:f}]:[];
   if(rnd()<.02)b.depart();
   const was=b.shift;s.step(gas,steer);if(b.shift!==was&&(was===0||was===171))sailed++;
  }
  b.people=[];
  if(!b.trip||b.docked){
   // Straighten up, and if the truck is on the deck let it ask.
   s.wait(30);if(s.all("deck")&&(b.docked||b.run.released)&&!b.returned){
    const y0=b.shift;s.roll(1,.15,()=>s.p().y<=-549-y0-24.2,1200);s.roll(-1,.15,()=>s.p().y>=-549-y0-26.5,1200);s.wait(20);
    if(!b.unready().length){b.depart();if(!goes(s))jam++}
   }
  }
 }
 report(runs+" random runs, 2,600 ticks each","never leaves wrongly, never jams",{sailed,jam},!jam&&sailed>0);
}
console.table(rows);
console.log("Ticks watched",ticks,"· nearest tyre to a ramp as she left",Math.round(worst),"mm ·",worstAt);
for(const b of [...new Set(bad)].slice(0,12))console.log("RED",b);
assert.equal(bad.length,0,bad.length+" broken");
console.log("The hold stands.");
