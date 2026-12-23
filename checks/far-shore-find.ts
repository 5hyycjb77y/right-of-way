// Finds trip/shore.json: aboard at Chester, ashore at Malahat, up the street, round the circle, back, aboard in reverse and home.
// The robot presses keys and nothing else. If the ferry or the street changes, run this again.
import {stage} from "./klitsa-trip";
import {follow,rounded,arc,HOLD,type XY} from "./trip/robot";
import type {Step} from "./trip/session";
import {spot,circle,joint} from "../station9/far-shore";
import {writeFileSync} from "node:fs";
const s=stage(true,true),u=s.truck,berth=s.berth,marks:Record<string,number>={},tape:Step[]=[];
Object.assign(u.c.pose,{x:500000,y:-536000,h:-90});
const robot:any={unit:u,step:s.step,pose:s.p};
const mark=(k:string)=>{marks[k]=s.game.match.tick;const p=s.p();console.log(k.padEnd(10),s.game.match.tick,p.x.toFixed(2),p.y.toFixed(2),p.z.toFixed(2),(p.h*180/Math.PI).toFixed(1),"| held",s.held,"|",berth.hint(),"|",u.notice,"|",s.game.match.log.length)};
const press=(gas:number,turn:number,n=HOLD)=>{const e=tape.at(-1);if(e&&e[1]===gas&&e[2]===turn)e[0]+=n;else tape.push([n,gas,turn]);for(let i=0;i<n;i++)s.step(gas,turn)};
const wait=(until:()=>boolean,limit:number)=>{for(let i=0;i<limit&&!until();i+=HOLD)press(0,0);if(!until())throw Error("Waited too long: "+berth.hint())};
const lane=(sign:number,x=500)=>{const p=s.p(),h=p.h+Math.PI/2,to=Math.max(-.065,Math.min(.065,sign*(x-p.x)*.17));return Math.abs(h-to)<.004?0:sign*Math.sign(to-h)};
const until=(gas:number,turn:()=>number,done:()=>boolean,top=1500,limit=6000)=>{for(let i=0;i<limit&&!done();i+=2)press(Math.abs(u.c.v)<top?gas:0,turn(),2);if(!done())throw Error("Lost "+JSON.stringify(s.p())+" "+u.notice+" "+berth.reason)};
wait(()=>berth.run.released,2400);mark("green");
until(1,()=>lane(1),()=>s.p().y<=-574,1700);wait(()=>berth.trip>0,600);mark("sailing");
wait(()=>berth.docked&&berth.far.gear.released,7000);mark("Malahat");
// Off the ramp and round to the west.
until(1,()=>lane(1),()=>s.p().y<=-776.6,1500);
until(1,()=>-1,()=>s.p().h<-Math.PI+.12||s.p().h>0,1300);
press(0,0,60);wait(()=>u.c.v===0,200);mark("west");
const from=s.p(),ride=(list:XY[],o={})=>tape.push(...follow(robot,list,{top:5.5,...o}));
const street:XY[]=[],back:XY[]=[];for(let k=14;k<=134;k+=2)street.push(spot(k,k<60?.95:.2));for(let k=134;k>=20;k-=2)back.push(spot(k,k<60?.95:-.4));
// Keep right round the circle, as anyone would: down its west side, along the front of the hall and back up the water side.
ride(rounded([[from.x,from.y],[484,-782.55],...street,...arc(circle.x,circle.n,7.3,2.75,6.67),...back,[470,-782.55],[506.1,-782.55]],8),{near:.25,look:6,limit:9000,each(){const n=s.p().y;if(!marks.round&&n< -864)mark("round")}});mark("lookout");
// Backing on is the one tight move. Try a few places to begin the turn from the same moment and keep the first that never touches.
const save=berth.save(),kept=tape.length,last=[...tape.at(-1)!] as Step;let on=false;
for(const v of [500,650])for(const x of [505.5,505.3,505.1,505.7,504.9,505.9]){
 if(on)break;berth.load(save,u);tape.length=kept;tape[kept-1]=[...last] as Step;const held=s.held;
 const go=(turn:()=>number,done:()=>boolean,top:number)=>{for(let i=0;i<5000&&!done()&&s.held===held;i+=2)press(u.c.v> -top?-1:0,turn(),2);return done()&&s.held===held};
 on=go(()=>0,()=>s.p().x<=x,v)&&go(()=>1,()=>s.p().h<=-Math.PI/2+.03,v)&&go(()=>lane(-1),()=>s.p().y>=-745.5,1000);
 console.log("begin the turn at E",x,"at",v,on?"aboard":"touched at "+JSON.stringify(s.p())+" "+berth.reason);
}
if(!on)throw Error("No way back aboard");
press(0,0,60);mark("aboard");
wait(()=>berth.shift<171,3000);mark("away");wait(()=>!berth.trip&&berth.run.released,9000);mark("home green");
until(-1,()=>lane(-1),()=>s.p().y>=-530,1700);press(0,0,60);mark("ashore");
console.log(tape.length,"key changes",tape.reduce((a,b)=>a+b[0],0),"ticks, held",s.held,"touched",s.game.match.log.length);
writeFileSync("checks/trip/shore.json",JSON.stringify(tape));writeFileSync("checks/trip/shore-marks.json",JSON.stringify(marks));
