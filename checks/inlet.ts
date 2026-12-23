import {site,spawn,pose} from "../station9/site";
import {road} from "../station9/inlet";
import {practice} from "../machines/free";
import {writeFileSync} from "node:fs";
const game=spawn(practice(["flatbed","pumper"],site())),u=game.units[0];
u.c.pose.h=0;
const pts:number[][]=[];
for(let i=1;i<road.length;i++){
 const [x,y]=road[i-1],[a,b]=road[i],n=Math.ceil(Math.hypot(a-x,b-y));
 for(let j=0;j<n;j++)pts.push([x+(a-x)*j/n,y+(b-y)*j/n]);
}
pts.push(road.at(-1)!);
let best=0,err=0,ctrl:number[][]=[];
for(let t=0;t<7000;t++){
 const {x,y,h}=pose(u),dist=([a,b]:number[])=>Math.hypot(x-a,y-b);
 while(best<pts.length-1&&dist(pts[best+1])<=dist(pts[best]))best++;
 let j=best;while(j+1<pts.length&&dist(pts[j])<14)j++;
 const [a,b]=pts[j],e=Math.atan2(b-y,a-x)-h,d=Math.atan2(Math.sin(e),Math.cos(e))*180/Math.PI;
 const speed=u.c.v/1000,stop=dist(pts.at(-1)!),aim=Math.min(13,Math.max(4,13-Math.abs(d)*.35),Math.sqrt(Math.max(0,stop-3)*7));
 const steer=Math.abs(d)<1?0:Math.sign(d),throttle=stop<3?0:speed<aim?1:0;
 if(!t||ctrl.at(-1)![1]!==throttle||ctrl.at(-1)![2]!==steer)ctrl.push([0,throttle,steer]);
 ctrl.at(-1)![0]++;
 game.step([{steer,throttle},{}]);err=Math.max(err,dist(pts[best]));
 if(stop<4&&u.c.v===0)break;
 if(t%1000===999)console.log(t,Math.round(x),Math.round(y),u.notice,speed);
}
console.log(pose(u),game.match.tick,game.match.log.length,err,ctrl.length);
if(pose(u).y>-518||u.c.v!==0)throw Error("No arrival");
writeFileSync("checks/out/inlet-drive.json",JSON.stringify(ctrl));
