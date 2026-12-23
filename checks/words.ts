// The status line, in both settings, at every tick of the recorded drives. Written before measuring:
//  1. The words never reach the truck. The same keys give the same state with say=job and with say=near, every second and at the end.
//  2. say=job reads exactly as the page did before the switch.
//  3. say=near never sends the truck west to the dig on this trip, nor back to the inlet from its own doorstep.
//  4. At the ferry gate, foot down and stopped, near gives the reason, and keeps giving it until the truck moves or the light changes.
//  5. In both settings: the first words are "Back up first", backing off the ferry is never a hint back to it, and parked at the end is "Home".
//  5b. With the side on, "Check your line" names the driver's own left or right, and doing as it says gets the truck aboard.
//  6. trial=N gives one of each in every pair 1-2, 3-4, ... and both orders turn up.
// ./rc.sh <you> words [trip|missed|whole|gate|side|trial|key] [nudge|mirror|forget]
// Planted faults, all must go red. nudge: near moves the truck 1 mm. mirror: left and right swapped. forget: the ferry forgets she has just brought you home.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {session,play,type Step} from "./trip/session";
import {bypass} from "../station9/detour";
import {nearby,plain,prompt} from "../station9/site";
import * as words from "../station9/say";
const read=(k:string)=>JSON.parse(readFileSync("checks/trip/"+k+".json","utf8")) as Step[];
const only=process.argv[2],nudge=process.argv.includes("nudge"),want=(k:string)=>!only||only===k||["nudge","mirror","forget"].includes(only);
type S=ReturnType<typeof session>;
const at=(s:S)=>"tick "+s.game.match.tick+" at E "+(s.unit.c.pose.x/1000).toFixed(1)+" N "+(s.unit.c.pose.y/1000).toFixed(1);
const closer=(s:S)=>s.jump.nearby?s.jump.hint:s.salvage.prompt(s.unit,false)??s.row.prompt(s.unit);
/** What the page said before the switch, copied from hud(). */
function before(s:S){
 const {unit:u,job}=s,c=u.c,t=s.truck(),dig=job.excavating,tick=s.game.match.tick;
 const cue=job.tooth&&!dig&&job.bed&&!job.spoil(t)?bypass(t):"";
 // Since then: what stopped the truck is said wherever it is, loaded or not.
 if(!dig&&u.until>tick)return plain(u.notice);
 const south=!dig&&c.pose.y< -52000&&c.pose.x>105000?u.until>tick&&plain(u.notice)||prompt(u,true):"";
 // Since then: with an empty bed, away from the dig, it never points at the dig. It says what near says.
 const away=(c.v<0?-1:1)*(t.x*Math.cos(t.h)+t.y*Math.sin(t.h))>0,here=dig||words.atDig(t)||job.bed?"":closer(s)||nearby(u)||(away?prompt(u,true):"");
 return south||here||(cue||job.hint(t))+(job.tooth?" · "+job.tooth.shower.label:"");
}
const reader=(s:S,say:words.Say)=>{const speak=words.speaker(say);return ()=>speak(s.unit,s.game.match.tick,s.job,closer(s))};
const shape=(t:string)=>t.replace(/\d+/g,"#");
// whole comes alongside at home about here, and backs off after it.
const home=23000;
for(const [name,parts] of Object.entries({trip:["up","down","home"],missed:["missed"],whole:["whole"]})){
 if(!want(name))continue;
 const ends:any[]=[],hashes:string[][]=[];let differ=0,longest="";
 for(const near of [false,true]){
  const s=session(),seen:string[]=[],now=reader(s,{near});let last="",turned=false;
  for(const part of parts)play(s,read(part),tick=>{
   const text=now();
   if(process.argv.includes("forget"))s.world.surface.crossed=false;
   assert.ok(!/west route/.test(text)||s.job.bed,"an empty truck is sent to the dig, "+at(s)+": "+text);
   if(!near)assert.equal(text,words.ends(s.unit)||before(s),"job no longer reads as it did, "+at(s));
   else{
    if(text!==before(s))differ++;
    assert.ok(!/west route/.test(text),"near sends the truck to the dig, "+at(s)+": "+text);
    assert.ok(!(s.unit.metres>1500&&s.unit.c.pose.y> -52000&&Math.cos(s.unit.c.pose.h*Math.PI/180)<.3&&/Inlet/.test(text)),"near points back to the inlet on the doorstep, "+at(s)+": "+text);
    if(nudge&&tick===3000)s.unit.c.pose.x+=1;
    if(shape(text)!==last){console.log(name.padEnd(6),String(tick).padStart(6),"E",(s.unit.c.pose.x/1000).toFixed(0).padStart(4),"N",(s.unit.c.pose.y/1000).toFixed(0).padStart(5),"|",text);last=shape(text)}
    const n=text.split(/\s+/).filter(w=>/[A-Za-z0-9]/.test(w)).length;if(n>longest.split(/\s+/).filter(w=>/[A-Za-z0-9]/.test(w)).length)longest=text;
   }
   if(name==="whole"&&tick>=home&&!turned){turned=Math.sin(s.unit.c.pose.h*Math.PI/180)>.3;assert.ok(turned||!/onto the ramp|gate for green|on to the ferry/.test(text),"sent back to the ferry, "+at(s)+": "+text)}
   if(tick===1&&name!=="work")assert.match(text,/^Back up first/,"nothing says the first move is back");
   if(tick%60===0)seen.push(s.hash());
  });
  if(name!=="missed")assert.match(now(),/^Home  ·  Parked/,"home, and nothing says so");
  seen.push(s.hash());hashes.push(seen);ends.push(s.state());
 }
 const parted=hashes[0].findIndex((h,i)=>h!==hashes[1][i]);
 assert.equal(parted,-1,name+": the settings parted within a second of tick "+(parted+1)*60);
 assert.deepEqual(ends[1],ends[0],name+": the settings end somewhere different");
 console.log(name,"same state with either setting at",hashes[0].length,"marks, last",hashes[0].at(-1)!.slice(0,12)+".","near reads differently from today for",differ,"ticks. Longest line:",longest);
}
if(only==="key"){
 // The answers to out/BLIND-TEST.md. The page never shows them.
 for(const [name,read] of [["trial",(s:words.Say)=>s.near?"the reason stays up (say=near)":"today's words, goes back to Green (say=job)"],["trial2",(s:words.Say)=>s.side?"says left or right (side=on)":"says only Check your line"]] as const)
  for(let i=1;i<=12;i++)console.log(name+"="+i,"  ",read(words.chosen(new URLSearchParams(name+"="+i))));
}
if(want("gate")){
 // Down the quay with the recorded keys, straight in without lining up, wait for green, then hold gas and let go.
 const s=session(),now=reader(s,{near:true});let left=6170;
 play(s,read("missed").flatMap(([n,g,t]):Step[]=>{const k=Math.min(n,left);left-=k;return k?[[k,g,t]]:[]}),()=>now());
 const go=(n:number,gas:number)=>{let said="";play(s,[[n,gas,0]],()=>{said=now()});return said};
 assert.match(go(560,1),/^Klitsa · Wait behind the gate for green/);
 for(let i=0;i<2400&&!s.world.surface.run.released;i++){s.step();now()}
 assert.match(now(),/^Klitsa · Green/,"the red message outlived the red light");
 const held=go(240,1);assert.equal(s.unit.c.v,0);
 console.log("gate","green, gas held, stopped,",at(s),"| near:",held,"| today:",before(s));
 assert.match(held,/^Klitsa · Check your line/);
 const lifted=go(300,0);console.log("gate","5 s after letting go | near:",lifted,"| today:",before(s));
 assert.equal(lifted,held,"the reason went away while the truck still stood there");
 assert.doesNotMatch(go(120,-1),/Check your line/,"the reason stayed after backing off");
}
if(want("side")){
 // Off line by dx metres east and turned by a little: the side named must be the driver's own, and moving the other way must get the truck aboard.
 const s=session(),u=s.unit,now=reader(s,{near:true,side:true}),wrong=process.argv.includes("mirror");
 const put=(e:number,n:number,h=-90)=>{Object.assign(u.c.pose,{x:e*1000,y:n*1000,h});u.c.v=u.c.steer=0;u.until=0};
 const go=(gas:number)=>{let said="";play(s,[[420,gas,0]],()=>{said=now()});return said};
 put(500,-530);for(let i=0;i<2400&&!s.world.surface.run.released;i++){s.step();now()}
 let n=0,least=Infinity;
 for(const dx of [-1.1,-.9,-.7,-.55,.55,.7,.9,1.1])for(const turn of [-1,0,1]){
  put(500+dx,-530,-90+turn);const said=go(1),[,side]=said.match(/^Klitsa · Check your line · Too far (left|right)$/)??[];
  if(!side){console.log("side",dx,turn,"|",said,"| N",(u.c.pose.y/1000).toFixed(1));assert.ok(!/Check your line/.test(said),"no side named at "+dx+" "+turn);continue}
  // Heading south, east is on the driver's left. Which corner touched depends on the nose, 6.34 m ahead of the rear axle.
  const nose=u.c.pose.x/1000-500+6.34*Math.cos(u.c.pose.h*Math.PI/180),truth=(nose>0)!==wrong?"left":"right";
  assert.equal(side,truth,"wrong side at dx "+dx+" turn "+turn+": "+said+", nose "+nose.toFixed(2)+" m east of centre");
  n++;least=Math.min(least,Math.abs(nose));
  // Do as it says: come again from the same place, half a metre at a time to the other side.
  const go2=(way:number)=>{for(let k=1;k<=3;k++){put(500+dx+way*.5*k,-530);go(1);if(u.c.pose.y< -545000)return k}return 0};
  const right=side==="left"?-1:1,obey=go2(right),defy=go2(-right);
  assert.ok(obey&&!defy,"doing as it says did not help at dx "+dx+": "+[obey,defy]);
 }
 assert.ok(n>=12,"only "+n+" refusals with a side");
 console.log("side",n,"refusals named the driver's own side, down to a nose",least.toFixed(2),"m off centre. Moving the other way got aboard every time, moving further over never did");
}
if(want("trial")){
 const pick=(q:string)=>words.chosen(new URLSearchParams(q)).near,key=Array.from({length:40},(_,i)=>pick("trial="+(i+1)));
 for(let i=0;i<40;i+=2)assert.notEqual(key[i],key[i+1],"numbers "+(i+1)+" and "+(i+2)+" are the same");
 const first=key.filter((k,i)=>i%2===0&&k).length;
 assert.ok(first>=6&&first<=14,"near comes first in "+first+" of 20 pairs");
 assert.deepEqual(["","say=job","say=near","say=nonsense"].map(pick),[false,false,true,false]);
 const two=Array.from({length:40},(_,i)=>words.chosen(new URLSearchParams("trial2="+(i+1))));
 assert.ok(two.every((t,i)=>t.near&&(i%2===0||t.side!==two[i-1].side)),"trial2 must be near throughout, with one of each in a pair");
 assert.ok(key.every((_,i)=>!words.chosen(new URLSearchParams("trial="+(i+1))).side),"the side must stay out of the first trial");
 console.log("trial","every pair holds one of each, near first in",first,"of 20 pairs. No option: job");
}
