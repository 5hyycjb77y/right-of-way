import {Driven,seat} from "../royale/driven";
import {Race} from "../prix/race";
import {survey,point} from "../prix/course";
import {practice} from "../machines/free";
import {worksSite} from "../works-site";
import {nodes,path} from "../royale/roads";
import assert from "node:assert/strict";
const fit=survey(true);
const gp=(bell=true)=>new Race({seed:5308,round:1,pick:"flatbed",human:true,items:true,wheel:true,stagger:true,bots:"fast",bell},bell?fit:survey(false));
function rolling(seed=404){
 const i=seat(seed,2),m=new Driven(seed,[i],true,"fast","toybox-2");m.enableWheel();return m;
}
for(const mode of ["gp","rolling"]){
 const race=gp(),road=rolling(),car=mode==="gp"?race.wheel!.c:road.wheel!.c;
 const game=practice(["flatbed","broom"],{base:worksSite().base,obstacles:[]});
 const f=game.units[0].c;f.pose={...car.pose};game.units[1].c.pose.x=400000;
 const pick=road.crews[road.seats[0]].pick;
 for(let i=0;i<240;i++){
  const key=i<65?1:i<85?5:i<108?9:i<157?1:i<232?2:0;
  game.step([{throttle:(key&1)?1:(key&2)?-1:0,steer:(key&4)?1:(key&8)?-1:0},{}]);
  if(mode==="gp"){race.step(key);race.sync()}else road.tick([key]);
  for(const field of ["steer","v","pose"] as const)assert.deepEqual(car[field],f[field],mode+" "+i+" "+field+" "+JSON.stringify([car[field],f[field]]));
 }
 assert.equal(road.crews[road.seats[0]].pick,pick);assert(car.v<0);
 console.log(mode,"240 exact Free Drive frames",car.pose);
}
function wheel(p:any,q:any,s:number){
 const a=Math.atan2(q.y-p.y,q.x-p.x)-p.h*Math.PI/180;
 const turn=Math.atan2(Math.sin(a),Math.cos(a));
 const target=Math.atan(9980*Math.sin(turn)/Math.max(2500,Math.hypot(q.x-p.x,q.y-p.y)))*180/Math.PI;
 return target>s+1?4:target<s-1?8:0;
}
for(const bell of [true,false]){
 const race=gp(bell),r=race.runners[0];let blocked=0;
 for(let j=0;j<30000&&!r.finish;j++){
  const path=race.fit.gates[r.gate].routes[r.route<0?r.gate===0?r.startLane:r.receipts[r.gate][0].state==="clear"?0:1:r.route];
  const aim=point(path,Math.min(path.length,r.mm+10000)),g=r.gate;
  const key=1|wheel(r.c.pose,aim,r.c.steer);
  race.step(key);race.sync();
  if(r.gate!==g)console.log("crossed",bell,r.gate,j,Math.round(r.c.pose.h));
  if(!r.speed&&r.held<=race.tick&&++blocked>1550){console.log("blocked",g,j,r.mm,r.c.pose,race.wheel?.cue,race.wheel?.match.state.blocked);break}
  if(r.speed)blocked=0;
 }
 console.log("race end",bell,r.gate,r.finish);assert.equal(r.gate,11);assert(r.finish>0);assert.equal(r.verified,11);
}
for(const seed of [404,399]){
 const m=rolling(seed),c=m.crews[m.seats[0]],car=m.wheel!.c,goal=m.destination(c);
 const route=path(c.at,goal).map(n=>nodes[n]);let index=1;
 for(let j=0;j<3000&&!c.done;j++){
  const p=car.pose,d=(v:any)=>Math.hypot(v.x*1000-p.x,v.y*1000-p.y);
  while(index<route.length-1&&d(route[index])<11500)index++;
  const q=route[index],end=d(nodes[goal]);
  const key=(end<5000?car.v>1000?2:0:1)|wheel(p,{x:q.x*1000,y:q.y*1000},car.steer);
  m.tick([key]);
  if(j%300===0)console.log(seed,j,Math.round(p.x/1000),Math.round(p.y/1000),Math.round(p.h),index,Math.round(end),m.wheel!.notice,c.job);
 }
 console.log("post",seed,c.at,goal,c.done,c.score,c.ko);assert.equal(c.at,goal);assert(c.done&&c.score>0&&!c.ko);assert(m.hash());
 const old=c.pick;m.order(c.i,8);assert.notEqual(c.pick,old);
 for(let j=0;j<18000&&!m.finished;j++)m.tick([0]);assert(m.finished);console.log("round end",m.t,c.ko||"survived");
}
