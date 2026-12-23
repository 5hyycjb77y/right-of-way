// Where would this drive feel wrong to a person? Reads the recorded tracks and measures what the driver sees and does.
// Sight: from the driving camera (render/road-camera.ts) to the road the truck is about to use, against the ground and
// every building box. Trees are not in it. They are drawn, not solid. "old" looks through the fixed camera it replaced.
import {site,openRoad,lookGround} from "../station9/site";
import {practice} from "../machines/free";
import {RoadCamera,sightline,driving} from "../render/road-camera";
import {hillHeight,coast} from "../station9/inlet";
import {computeFreeCameraPose,createFreeCameraState} from "../render/free-camera";
import {readFileSync} from "node:fs";
type Row=[tick:number,x:number,n:number,z:number,h:number,v:number,steer:number];
const world=site(true),old=process.argv.includes("old"),wheelbase=practice(["flatbed","pumper"],world).units[0].c.def.wheelbase,open=sightline(world.obstacles,lookGround);
const boxes=world.obstacles.filter((o:any)=>o.kind==="box"&&!o.rotDeg&&o.x[0]>-700000) as any[];
const fixed=createFreeCameraState(driving);let road=new RoadCamera(open),cam=computeFreeCameraPose(fixed,{split:false});
/** The camera at this tick. Rows must come in order. */
const look=(r:Row)=>{if(!old){const h=r[4]*Math.PI/180;cam=computeFreeCameraPose(road.view(fixed,{x:r[1],n:r[2],z:r[3],h,v:r[5],bend:Math.tan(r[6]*Math.PI/180)*1000/wheelbase},r[0],openRoad(r[1],r[2])),{split:false})}return cam};
const ground=(x:number,n:number)=>n<-430?(x>=60&&x<=465?hillHeight(x,n):coast(x,n)):0;
function clear(a:number[],b:number[]){
 const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],len=Math.hypot(d[0],d[1]);
 for(let s=2;s<len-1.5;s+=1){const k=s/len;if(a[2]+d[2]*k<ground(a[0]+d[0]*k,a[1]+d[1]*k)-.02)return "ground"}
 for(const o of boxes){
  if(o.z[1]<900||/^Chester/.test(o.id))continue; // The rails are drawn 1.2 m high.
  let lo=0,hi=1;
  for(const [i,r] of [[0,o.x],[1,o.y],[2,o.z]] as const){
   const p=a[i]*1000,q=d[i]*1000;
   if(Math.abs(q)<1e-9){if(p<r[0]||p>r[1]){lo=2;break}continue}
   const u=(r[0]-p)/q,v=(r[1]-p)/q;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
  }
  if(lo<hi)return o.id as string;
 }
 return "";
}
const eyeOf=(r:Row,c=cam)=>{const h=r[4]*Math.PI/180,[f,l,u]=c.eye;return [r[1]+f*Math.cos(h)-l*Math.sin(h),r[2]+f*Math.sin(h)+l*Math.cos(h),r[3]+u]};
if(!old){look([0,500,-380,0,-90,9,0]);look([999,500,-380,0,-90,9,0])}
console.log(old?"old camera":"camera",cam.eye.map(v=>+v.toFixed(2)),"over a 2.48 m body: road hidden ahead of the bumper on the flat",(()=>{const [f,,u]=cam.eye,front=6.34;return ((front-f)*u/(u-2.475)+f-front).toFixed(1)})(),"m");
for(const name of ["trip","missed","whole"]){
 const t=JSON.parse(readFileSync("checks/out/trip/track-"+name+".json","utf8")) as Row[];
 console.log("\n"+name);road=new RoadCamera(open);const views=t.map(look);
 let run=[0];for(let i=1;i<t.length;i++)run.push(run[i-1]+Math.hypot(t[i][1]-t[i-1][1],t[i][2]-t[i-1][2]));
 // Crawling: under 2.5 m/s for half a second or more.
 for(let i=0;i<t.length;i++)if(Math.abs(t[i][5])<2.5){let j=i;while(j<t.length&&Math.abs(t[j][5])<2.5)j++;if(j-i>=30)console.log("  slow",((j-i)/60).toFixed(1)+" s from tick",t[i][0],"at E",t[i][1].toFixed(0),"N",t[i][2].toFixed(0));i=j}
 // The road ahead, 25 to 60 m on, hidden by ground or a building.
 let from:any=null,low=[Infinity,0,0,0];
 const say=(end:Row)=>{if(from&&end[0]-from.tick>=20)console.log("  road",from.d,"m ahead hidden by",from.by,"for",((end[0]-from.tick)/60).toFixed(1)+" s, ticks",from.tick,"to",end[0],"from E",from.x.toFixed(0),"N",from.n.toFixed(0),"to E",end[1].toFixed(0),"N",end[2].toFixed(0));from=null};
 for(const ahead of [25,45]){
  for(let i=0;i<t.length;i+=4){
   const r=t[i];if(r[5]<1){say(r);continue}
   let j=i;while(j<t.length-1&&run[j]-run[i]<ahead+6.34)j++;
   if(j===t.length-1){say(r);break}
   const eye=eyeOf(r,views[i]),g=eye[2]-ground(eye[0],eye[1]);if(g<low[0])low=[g,r[0],r[1],r[2]];
   const q=t[j],by=clear(eye,[q[1],q[2],q[3]+.15]);
   // Out of the picture to the side also counts as unseen: 50 degree lens at 16:10.
   // The lens points from the eye to the target, 0.12 rad to the left of the truck in the old view. This once had the sign the other way.
   const c=views[i],a=Math.atan2(q[2]-eye[1],q[1]-eye[0])-r[4]*Math.PI/180-Math.atan2(c.target[1]-c.eye[1],c.target[0]-c.eye[0]),side=Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))*180/Math.PI;
   const why=by||(side>36?"the edge of the picture":"");
   if(why&&(!from||from.by!==why)){say(r);from={tick:r[0],x:r[1],n:r[2],by:why,d:ahead}}
   if(!why)say(r);
  }
  from=null;
 }
 console.log("  lowest camera above the ground",low[0].toFixed(2),"m at tick",low[1],"E",low[2].toFixed(0),"N",low[3].toFixed(0));
}
// The amber turn from the north: when does each point of the amber road come out from behind Loop hall?
if(!old){road=new RoadCamera(open);look([0,500,-380,0,-90,9,0]);look([999,500,-380,0,-90,9,0])}
for(const [x,n] of [[492,-460],[486,-462],[476,-462],[463,-464],[440,-505]]){
 let seen=0;for(let y=-330;y>-470;y-=.25){const eye=eyeOf([0,500,y,0,-90,9,0]);if(!clear(eye,[x,n,ground(x,n)+.15])){seen=y;break}}
 console.log("amber road at E",x,"N",n,"first seen with the truck at N",seen,"which is",(seen+448).toFixed(1),"m or",((seen+448)/8.96).toFixed(1),"s before the turn starts");
}
