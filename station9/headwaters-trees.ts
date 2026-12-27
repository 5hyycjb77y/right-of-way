// The forest on the hills. Placed once from a fixed seed, off the trail, out of the stream and clear of the lookout.
import {species,type Plant} from "./tree-solids";
import {headwaters,height,toStream,toTrail,end,west,east,south,north} from "./headwaters";
let made:Plant[]|undefined;
export function hillPlants(low=false):readonly Plant[]{
 if(!headwaters())return [];
 if(!made){
  made=[];let seed=60013;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=(kind:(h:number,k:string)=>boolean)=>species.map((s,i)=>kind(s.height,s.kind)?i:-1).filter(i=>i>=0);
  const tall=pick((h,k)=>k==="trunk"&&h>6),brush=pick((h,k)=>k!=="trunk"&&h<=3);
  for(let i=0;i<2600&&made.length<1500;i++){
   // Half of it stands near the trail, where it is walked past. The rest covers the slopes.
   const near=i%2===0,x=near?-150+(rand()-.5)*230:west+60+rand()*(east-west-120),y=near?south+14+rand()*840:south+30+rand()*(north-south-90);
   const bush=near&&i%4===0,yaw=rand()*6.283,q=rand(),z=height(x,y),t=toTrail(x,y).d,s=toStream(x,y).d;
   if(z<(near?-.5:2)||t<(bush?2.4:3.4)||s<(bush?3.4:5.5)||Math.hypot(x-end[0],y-end[1])<16||y<south+10)continue;
   const list=bush?brush:tall,model=list[Math.floor(q*list.length)];
   made.push({id:"hill-"+i,model,art:species[model].art,x,y,bottom:z,yaw});
  }
 }
 return low?made.filter((_,i)=>i%3!==1):made;
}
let bins:Map<number,Plant[]>|undefined;
/** A trunk in the way of someone r metres wide. */
export function trunkAt(x:number,y:number,r:number){
 const key=(a:number,b:number)=>Math.floor(a/6)*8192+Math.floor(b/6);
 if(!bins){bins=new Map();for(const p of hillPlants())if(species[p.model].kind==="trunk"){const k=key(p.x,p.y);(bins.get(k)??bins.set(k,[]).get(k)!).push(p)}}
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const p of bins.get(key(x+6*i,y+6*j))??[])
  if(Math.hypot(p.x-x,p.y-y)<species[p.model].radius+r)return true;
 return false;
}
