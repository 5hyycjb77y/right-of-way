// Pull into the bay, get out, walk to the bench and the hall's door, walk back, get in and pull out again. Found by the robot, then kept as keys.
// rc.sh <you> far-shore-bay [--find | --save]   --find looks for the keys again, --save keeps the walk for the browser check.
//    --fault=kerb leaves no room round the parked truck and must turn it red.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {stage} from "./klitsa-trip";
import {follow,rounded,arc,type XY} from "./trip/robot";
import type {Step} from "./trip/session";
import {spot,bay,bench,circle,strip} from "../station9/far-shore";
import {floorAt,footing,type Foot} from "../station9/footing";
import {exitPoint,nearCab,blocksRig} from "../station9/cabs";
import {prompt} from "../station9/site";
const marks=JSON.parse(readFileSync("checks/trip/shore-marks.json","utf8")),first=JSON.parse(readFileSync("checks/trip/shore.json","utf8")) as Step[],fault=process.argv.includes("--fault=kerb");
const s=stage(true,true),u=s.truck;Object.assign(u.c.pose,{x:500000,y:-536000,h:-90});
const run=(tape:Step[],n=Infinity)=>{for(const [k,g,t] of tape)for(let i=0;i<k&&n-->0;i++)s.step(g,t)};
run(first,marks.west+60);// She is ashore, stopped and facing west.
if(process.argv.includes("--find")){
 const robot:any={unit:u,step:s.step,pose:s.p},p=s.p(),street:XY[]=[];for(let k=14;k<=98;k+=2)street.push(spot(k,k<60?.95:.2));
 const lead=follow(robot,rounded([[p.x,p.y],[484,-782.55],...street,[408,-807.5]],7),{top:4.5,look:4.5,stop:false,limit:9000}),save=s.berth.save();let into:Step[]|null=null;
 const corners=()=>{const q=s.p();return [[-2.2,-1.2],[-2.2,1.2],[6.34,-1.2],[6.34,1.2]].every(([f,l])=>Math.abs(q.x+f*Math.cos(q.h)-l*Math.sin(q.h)-bay.x)<bay.w/2-.1&&Math.abs(q.y+f*Math.sin(q.h)+l*Math.cos(q.h)-bay.n)<bay.d/2-.1)};
 for(const turn of [-809,-810,-811,-812])for(const aim of [413.2,413.4,413])for(const by of [-820,-821.5,-823])for(const look of [4,5.5]){
  if(into)break;s.berth.load(save,u);const held=s.held,log=s.game.match.log.length;
  try{const t=follow(robot,rounded([[s.p().x,s.p().y],[408,turn],[aim,by],[aim,-829]],7),{top:2.5,near:.4,look,limit:1500});if(s.held===held&&s.game.match.log.length===log&&corners()){into=[...lead,...t];console.log("in: turn at",turn,"aim",aim,"by",by,"look",look)}}catch{}
 }
 if(!into)throw Error("No way into the bay");
 console.log("in the bay",JSON.stringify(s.p()),"held",s.held,"log",s.game.match.log.length);
 const out=follow(robot,rounded([[u.c.pose.x/1000,u.c.pose.y/1000],[412.9,-831.5],[408.6,-843],[406,-851],...arc(circle.x,circle.n,7.3,2.6,6.67),[408.4,-845]],7),{top:4.5,near:.4,look:4.5,limit:9000});
 console.log("out again",JSON.stringify(s.p()),"held",s.held,"log",s.game.match.log.length);
 writeFileSync("checks/trip/shore-bay.json",JSON.stringify({into,out}));process.exit(0);
}
const {into,out}=JSON.parse(readFileSync("checks/trip/shore-bay.json","utf8")) as {into:Step[];out:Step[]};
run(into);const p=s.p(),half=1.2;
assert.ok(!s.held&&!s.game.match.log.length&&u.c.v===0&&p.supported,"it stops in the bay without a touch");
for(const [f,l] of [[-2.2,-half],[-2.2,half],[6.34,-half],[6.34,half]]){const x=p.x+f*Math.cos(p.h)-l*Math.sin(p.h),n=p.y+f*Math.sin(p.h)+l*Math.cos(p.h);assert.ok(Math.abs(x-bay.x)<bay.w/2&&Math.abs(n-bay.n)<bay.d/2,"every corner inside the paint: E "+x.toFixed(2)+" N "+n.toFixed(2))}
console.log("ok   parked in the bay at E",p.x.toFixed(2),"N",p.y.toFixed(2),"heading",(p.h*180/Math.PI).toFixed(1),"| it says:",prompt(u,true));assert.equal(prompt(u,true),"Stop here to get out");
const clear=(q:{x:number;y:number})=>floorAt(q.x,q.y)!==null&&!(fault&&q.y< -835.4&&q.y> -838);
const door=exitPoint(s.game.units,0,clear);assert.ok(door,"there is room to get out");console.log("ok   out of the cab on the",door!.x<bay.x?"street":"wall","side at E",door!.x.toFixed(2),"N",door!.y.toFixed(2));
let at:Foot={...door!,z:floorAt(door!.x,door!.y)!},metres=0;
const legs:XY[][]=[];
const walk=(line:readonly XY[],name:string)=>{legs.push([...line]);for(const [x,n] of line)for(let i=0;i<4000;i++){const d=Math.hypot(x-at.x,n-at.y);if(d<.05)break;const k=Math.min(d,2.25/60)/d,q={x:at.x+k*(x-at.x),y:at.y+k*(n-at.y)},z=footing(q,at);assert.ok(z!==null&&clear(q)&&!blocksRig(s.game.units,q),name+": stopped at E "+q.x.toFixed(2)+" N "+q.y.toFixed(2));metres+=k*d;at={...q,z:z!}}};
const down=strip.filter(([,n])=>n< -828),sit:[number,number]=[bench.x,bench.n+.62];
const round:XY[]=door!.x<bay.x?[[404.05,door!.y]]:[[door!.x,-836],[bay.x,-836.6],[404.05,-838]];
walk([...round,...down.filter(([,n])=>n< -838)],"to the hall's door");console.log("ok   at the hall's door, E",at.x.toFixed(2),"N",at.y.toFixed(2),"after",metres.toFixed(0),"m");
walk([[408,-874.4],[412.5,-873.6],sit],"to the bench");console.log("ok   at the bench, E",at.x.toFixed(2),"N",at.y.toFixed(2),"after",metres.toFixed(0),"m");
walk([[412.5,-873.6],[408,-874.4],...[...down].reverse().filter(([,n])=>n< -838),...[...round].reverse(),[door!.x,door!.y]],"back to the truck");
assert.equal(nearCab(s.game.units,at,clear),0,"the cab is in reach again");console.log("ok   back at the cab after",metres.toFixed(0),"m on foot");
run(out);const q=s.p();assert.ok(!s.held&&!s.game.match.log.length&&q.supported&&u.c.v===0&&Math.sin(q.h)>.9,"it pulls out, rounds the circle and points home without a touch");
console.log("ok   out of the bay, round the circle and facing north at E",q.x.toFixed(2),"N",q.y.toFixed(2),"| it says:",prompt(u,true));if(process.argv.includes("--save"))writeFileSync("checks/trip/shore-bay.json",JSON.stringify({into,out,walk:legs.map(l=>l.map(([x,n])=>[+x.toFixed(2),+n.toFixed(2)]))}));
console.log("In, out, a walk, and away.");
