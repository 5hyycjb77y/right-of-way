// Which way to a place, in words, from wherever the truck is. It reads the roads on the map. It draws no line and never touches the wheel.
import {road,chesterRoad} from "./inlet";
import {domeRoute} from "./dome";
import {gate} from "./build-day-gate";
import {siteAddress} from "../web/site-pass";
import {headwaters,gate as trailGate} from "./headwaters";
import {plantEnabled,siteName} from "./plant";

type Place={name:string;x:number;y:number;at:number;side:string;reach:number};
type Spot={x:number;y:number;up:number;s:number;hill:boolean};
// The roads as a tree from Station 9: blue south to the quay, amber west to the Astrodome, and Chester's hill off the blue one.
const spots:Spot[]=[{x:73,y:10,up:-1,s:0,hill:false}];
function lay(from:number,line:readonly (readonly number[])[],hill=false){
 for(const [x,y] of line){
  const a=spots[from],d=Math.hypot(x-a.x,y-a.y),n=Math.ceil(d/8);
  for(let i=1;i<=n;i++)from=spots.push({x:a.x+(x-a.x)*i/n,y:a.y+(y-a.y)*i/n,up:from,s:a.s+d*i/n,hill})-1;
 }
 return from;
}
// The amber road leaves in a curve for trucks from the north. Square it off, so coming down the hill has a left and a right too.
const fork=lay(0,[...road.slice(1,-1),[road.at(-1)![0],chesterRoad[12][1]]]);
const asked=typeof location==="undefined"?undefined:new URLSearchParams(location.search),toys=asked?.get("start")==="road-toys"||asked?.get("toys")==="xl-road-toys/1";
// Enter on the east service drive rather than crossing the retaining wall.
const toDome=asked&&["dig-west","dome",null].includes(asked.get("start"))?
 [[-145,10],[-145,-90],[-291.5,-90],[-291.5,-140],[-295.89,-150.61],[-306.5,-155],[-472.5,-155]]:domeRoute.slice(1);
/** What you can press on the map, where its name goes, and the end of the road there. */
export const places:readonly Place[]=[
 {name:"Station 9",x:73,y:10,at:0,side:"-44%,8px",reach:30},
 {name:"Astrodome",x:-472.5,y:-155,at:lay(0,toDome),side:"-42%,-50%",reach:30},
 {name:"519 Chester",x:140,y:-590,at:lay(fork,chesterRoad.slice(12),true),side:"-100%,-50%",reach:45},
 {name:"Ferry",x:500,y:-529,at:lay(fork,road.slice(-1)),side:"-42%,-50%",reach:30},
 // The gate to the hills. The road goes as far as the north loop, and the trail starts across the grass.
 ...headwaters()?[{name:"Headwaters",x:trailGate.x,y:460,at:lay(0,[[145,10],[145,150],[0,150],[0,420],[trailGate.x,420]]),side:"-50%,-60%",reach:45}]:[],
 // The gate on North Road, east of the creek.
 ...plantEnabled()?[{name:siteName,x:-60,y:15,at:lay(0,[[-60,10]]),side:"-78%,-92%",reach:22}]:[],
 ...headwaters()&&asked?.get("start")==="dig-west"?[{name:"High Lift",x:-598,y:440,at:lay(0,[[145,10],[145,150],[0,150],[0,420],[-598,420]]),side:"-3%,-60%",reach:24}]:[],
 // The wash, the turning deck and the boom are only there when the trip asked for them.
 ...toys?[{name:"Road toys",x:0,y:187,at:lay(0,[[145,10],[145,150],[0,150],[0,187]]),side:"-50%,-90%",reach:30}]:[],
 // Only on a build that was told where the Build Day site is.
 ...siteAddress?[{name:"Build Day",x:gate.x,y:gate.y,at:lay(0,[[gate.x,gate.y]]),side:"-6px,-86%",reach:14}]:[],
];
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a)),bearing=(a:Spot,b:Spot)=>Math.atan2(b.y-a.y,b.x-a.x);
/** The road ahead from one spot to another. */
function between(a:number,b:number){
 const out:number[]=[],back:number[]=[];
 while(a!==b)if(spots[a].s>=spots[b].s){out.push(a);a=spots[a].up}else{back.push(b);b=spots[b].up}
 return [...out,a,...back.reverse()].map(i=>spots[i]);
}
/** Past the edge of the quay: aboard her, or ashore at Malahat. A truck coming off her still has its front wheels on the ramp until N -542. */
const overWater=(x:number,y:number)=>y< -700||y< -549&&x>465||y< -542&&Math.abs(x-500)<5;
// One road tree feeds both the spoken turns and the map stroke. When
// two branches share a road, choose the copy on the requested approach.
function approach(to:Place,x:number,y:number){
 let near=0,off=Infinity;
 const ancestors=new Set<number>();
 for(let i=to.at;i>=0;i=spots[i].up)ancestors.add(i);
 spots.forEach((p,i)=>{
  const d=Math.hypot(p.x-x,p.y-y);
  if(d<off||d===off&&ancestors.has(i)){off=d;near=i}
 });
 return {near,off,path:between(near,to.at)};
}
export function course(to:Place,x:number,y:number){
 if(overWater(x,y)||Math.hypot(x-to.x,y-to.y)<to.reach)return [];
 return approach(to,x,y).path;
}
/** x and y in metres, h in radians. */
export function way(to:Place,x:number,y:number,h:number){
 if(y< -549&&y> -772&&x>465&&to.name==="Ferry")return "You're aboard";
 if(y> -600&&overWater(x,y))return "Off the ferry, then up the quay";
 if(overWater(x,y))return "Across the water. The ferry takes you back";
 if(Math.hypot(x-to.x,y-to.y)<to.reach)return "You're here";
 const {path,off,near}=approach(to,x,y),run=[0];
 for(let i=1;i<path.length;i++)run.push(run[i-1]+Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y));
 const far=run.at(-1)!+off,total=far<995?Math.round(far/10)*10+" m":(far/1000).toFixed(1)+" km";
 if(off>25){
  const p=spots[near],k=Math.round(Math.atan2(p.y-y,p.x-x)*4/Math.PI)+8;
  return total+". The road is "+Math.round(off/5)*5+" m "+["east","north-east","north","north-west","west","south-west","south","south-east"][k%8];
 }
 // The spot at least d metres along from i, either way.
 const along=(i:number,d:number)=>{const step=Math.sign(d),end=step>0?path.length-1:0;let j=i;while(j!==end&&Math.abs(run[j]-run[i])<Math.abs(d))j+=step;return j};
 const bend=(i:number)=>wrap(bearing(path[i],path[along(i,14)])-bearing(path[along(i,-14)],path[i]));
 let at=1;while(at<path.length-1&&Math.abs(bend(at))<1)at++;
 for(let i=at;i<path.length-1&&Math.abs(bend(i))>=1;i++)if(Math.abs(bend(i))>Math.abs(bend(at)))at=i;
 const more=at<path.length-1,side=(d:number)=>d>0?"left":"right",onto=more&&!path[0].hill&&path[along(at,14)].hill?" at the 519 sign":"";
 const turn=wrap(bearing(path[0],path[along(0,12)])-h),cap=(t:string)=>t[0].toUpperCase()+t.slice(1);
 if(Math.abs(turn)>2.3)return total+". Turn round";
 if(more&&run[at]<25)return total+". Turn "+side(bend(at))+(onto||" here");
 return total+". "+(Math.abs(turn)<.8?"Follow the road":cap(side(turn)))+(more?", then "+side(bend(at))+onto+" in "+Math.round(run[at]/10)*10+" m":Math.abs(turn)<.8?" all the way":", then follow the road");
}
/** Where you said you want to go. The map and the card both read this, so they can't disagree. It forgets the place once you are there. */
export function guide(kept?:{read():string|null;write(name:string):void}){
 let to=places.find(p=>p.name===kept?.read());
 const pick=(p?:Place)=>{to=p;kept?.write(p?.name??"")};
 return {get to(){return to},pick,
  /** x and y in metres, h in radians. Nothing when no place is picked, or on the water, where the ferry does the talking. */
  line(x:number,y:number,h:number){
   if(!to||overWater(x,y))return "";
   const says=way(to,x,y,h);
   if(says==="You're here"){pick();return ""}
   return to.name+" · "+says;
  }};
}
export type Guide=ReturnType<typeof guide>;
