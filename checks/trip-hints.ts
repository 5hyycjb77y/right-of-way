// What the driver reads along the recorded drives. Written before measuring:
//  1. 519 Chester is named at least 100 m before the amber turn (28 m before this change).
//  2. No ferry hint anywhere on Chester's hill or lot.
//  3. Driving away from the quay, no hint counts metres back to it.
//  4. Past the turn, southbound, the hint says how to get back within 1 s.
//  6. Coming home, north of the last corner, no hint points back to the inlet.
//  5. The dump truck's status line shows these hints instead of the way to the dig. trip.mjs looks at that on the page.
//  7. The first words say to back up, and the driver does. "Now W" comes only when the driver's next move is forward.
//  8. Parked back at Station 9 it says Home, and nowhere else.
// Planted faults: "fault" tells the hints the truck has never been out, so rules 6 and 8 must go red. "start" tells them it has already left, so rule 7 must.
import assert from "node:assert/strict";
import {coastHint} from "../station9/inlet";
import {readFileSync} from "node:fs";
import {prompt} from "../station9/site";
import {line} from "../station9/say";
import {Bowl} from "../station9/bowl";
import {decks} from "../station9/klitsa/berth";
type Row=[tick:number,x:number,n:number,z:number,h:number,v:number,steer:number];
const track=(k:string)=>JSON.parse(readFileSync("checks/out/trip/track-"+k+".json","utf8")) as Row[];
const unit=(r:Row,metres=0)=>({t:"flatbed",metres,c:{v:r[5]*1000,pose:{x:r[1]*1000,y:r[2]*1000,h:r[4]},def:{accel:4000}}}) as any;
const wrong:string[]=[];
// The road's own prompt first, then the whole status line with say=job and say=near.
const job=new Bowl();job.excavating=false;
for(const say of ["prompt","job","near"] as const)for(const drive of ["trip","missed","whole"]){
 const rows=track(drive),name=say==="prompt"?drive:drive+" "+say;let last="",first:Row|undefined,past:Row|undefined,told:Row|undefined,metres=0;
 for(const r of rows){
  metres+=r[5]/60;const u=unit(r,process.argv[2]==="fault"?0:process.argv[2]==="start"?metres+100:metres);decks.set(u,{fit(){},hint:()=>"Klitsa · Green · Ease onto the ramp"} as any);
  const [tick,x,n,,h]=r,text=say==="prompt"?prompt(u,x>105&&n< -52):line({near:say==="near"},u,tick,job),where="tick "+tick+" at E "+x.toFixed(0)+" N "+n.toFixed(0)+": "+text;
  const shape=text.replace(/\d+/g,"#");
  if(shape!==last){console.log(name,String(tick).padStart(6),"E",x.toFixed(0).padStart(4),"N",n.toFixed(0).padStart(5),(r[5]*3.6).toFixed(0).padStart(3)+" km/h |",text);last=shape}
  if(!first&&/519 Chester/.test(text))first=r;
  if(x<465&&n< -470&&/^Klitsa/.test(text))wrong.push("ferry hint on the hill, "+where);
  if(n< -75&&n> -440&&x>308&&Math.sin(h*Math.PI/180)>.5&&/South quay|blue markers south/.test(text))wrong.push("sent back to the quay, "+where);
  if(metres>1500&&n> -52&&Math.cos(h*Math.PI/180)<.3&&/Inlet|blue east/.test(text))wrong.push("sent back to the inlet on the doorstep, "+where);
  if(say!=="prompt"){
   if(r===rows[0]&&!/^Back up first/.test(text))wrong.push("nothing says the first move is back, "+where);
   // The driver's next move, once he is rolling again.
   if(/^Back up first|^Far enough/.test(text)){const next=rows.slice(rows.indexOf(r)).find((q,i)=>i>=(/^Far/.test(text)?120:0)&&Math.abs(q[5])>.1);if(!next||(next[5]<0)!==/^Back/.test(text))wrong.push("the driver did the opposite, "+where)}
   if(/^Home/.test(text)!==(drive!=="missed"&&Math.abs(r[5])<.01&&Math.hypot(x-rows.at(-1)![1],n-rows.at(-1)![2])<.3))wrong.push("Home at the wrong time, "+where);
  }
  if(drive==="missed"&&!past&&n< -466&&x>490)past=r;
  if(past&&!told&&/turn round/.test(text))told=r;
 }
 const ahead=Math.hypot(497-first![1],-448-first![2]);
 console.log(name,"519 Chester first named",ahead.toFixed(0),"m before the turn,",(ahead/8.96).toFixed(1),"s at full speed");
 if(ahead<100)wrong.push(name+": 519 Chester named only "+ahead.toFixed(0)+" m before the turn");
 if(drive==="missed"&&(!told||told[0]-past![0]>60))wrong.push("nothing said after the missed turn at tick "+past![0]);
}
// Without a heading the hint is unchanged, for walkers and older callers.
assert.equal(coastHint(500,-430),"West to 519 Chester · South to the ferry");
assert.equal(coastHint(140,-590),"519 Chester · South hill");
console.log(wrong.length,"wrong hints");
for(const w of new Set(wrong.map(s=>s.replace(/tick \d+ at E -?\d+ N -?\d+: /,"").replace(/\d+/g,"#"))))console.log(" ",w,"| first:",wrong.find(s=>s.replace(/tick \d+ at E -?\d+ N -?\d+: /,"").replace(/\d+/g,"#")===w));
assert.equal(wrong.length,0);
