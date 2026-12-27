// Rain gauge in microlitres per square metre. Lumped routing by reach.
import {advance,makeSite} from "./flood-engine/water.mjs";
import {catchments,roads,invert,mouth,channel,radius} from "./creek-grade";
export const areas=catchments(),ends=[...roads,mouth],bad=3;
export const rain=50.9,high=-6+1.98,low=-6-1.98;
// Effective storage per metre of rise. Above the bench, wet an extra 90 m
// by 6.8 m. Invert the stage-volume curve without altering the water ledger.
const storage=ends.map((n,i)=>((ends[i-1]??470)-n)*2.5*1e9);
function stage(i:number,v:number){
 const k=storage[i],over=v-k*2.1;
 return i===7&&over>0?2.1+over/(k+612e9):v/k;
}
const B=1e9,sum=(a:number[])=>a.reduce((x,y)=>x+y,0);
// Below the outlet sills the pools retain their opening stock. Integrate
// the parabolic section at metre midpoints. Report it on both sides of
// the ledger, separately identifiable from rain and the small spring.
export const initial=ends.map((n,i)=>{
 let volume=0;
 const lower=i<roads.length?n+radius(n):mouth;
 const upper=i?roads[i-1]-radius(roads[i-1]):470;
 for(let y=lower+.5;y<upper;y++){
  const {width,scour}=channel(y);volume+=4/3*width*scour;
 }
 return Math.round(B*volume);
});
const stock=sum(initial),spring=75_000_000; // game flow, 75 L/s
export function capacity(d:number){
 const angle=2*Math.acos(-.4),area=d*d*(angle-Math.sin(angle))/8;
 return area*(area/(angle*d/2))**(2/3)*Math.sqrt(.0038)/.013;
}
export const design=roads.map((y,i)=>{
 const m2=sum(areas.slice(0,i+1)),q=rain*m2/3.6e6;
 let mm=400;while(capacity(mm/1000)<q)mm+=100;
 return {y,m2,q,d:mm/1000,flow:capacity(mm/1000)};
});
export type Settings={soak:number;sea:number;blocked:boolean;boards:boolean;large:boolean};
export function creek(){
 const gauge=makeSite({terrainId:"creek",nx:1,ny:1,dx:1,zM:[0],stepMs:1000});
 const water=ends.map(()=>0),ditches=water.slice(),soil=water.slice(),carry=water.slice();
 const flow=water.slice(),depth=water.slice(),ditch=water.slice(),diameters=design.map(p=>p.d);
 let tide=0,out=0,input=stock;
 const books=()=>({input,initial:stock,tide,out,soil:sum(soil),channel:stock+sum(water),verge:sum(ditches)});
 function step(seconds:number,wet:boolean,s:Settings){
  diameters[bad]=s.large?design[bad].d:1.8;
  for(let t=0;t<seconds;t++){
   gauge.rainUmS=wet?rain/3.6:0;
   const balance=advance(gauge,1000);
   if(balance.residual)throw Error("Rain imbalance");
   water[0]+=spring;input+=spring;
   for(let i=0;i<ends.length;i++){
    const amount=balance.in.rain*areas[i],part=amount*s.soak+carry[i],taken=Math.floor(part/100);
    carry[i]=part%100;input+=amount;soil[i]+=taken;ditches[i]+=amount-taken;
    const transfer=Math.ceil(ditches[i]/35);
    ditches[i]-=transfer;water[i]+=transfer;
    ditch[i]=ditches[i]/(areas[i]*.004*B);
   }
   for(let i=0;i<ends.length;i++){
    const bed=invert(ends[i]),store=storage[i],h=stage(i,water[i]);
    const below=i===8?s.sea:invert(ends[i+1])+stage(i+1,water[i+1]);
    const head=bed+h-below;
    let v=0;
    if(head>0){
     const d=diameters[i]??3;
     let q=capacity(d)*Math.min(1.35,(h/(.7*d))**1.5)*Math.min(1,Math.sqrt(head/.32));
     if(i===bad&&s.blocked&&!s.large)q*=.025;
     if(i===6&&s.boards)q=Math.min(q,7*Math.max(0,h-1.1)**1.5);
     q+=5*Math.max(0,bed+h)**1.5;
     v=Math.min(water[i],Math.round(q*B),Math.ceil(head*store*.3));
    }else if(i>=6){
     v=-Math.min(i===8?Infinity:water[i+1],Math.round(-head*store*.08),20*B);
    }
    flow[i]=v/B; // signed cubic metres per simulated second
    water[i]-=v;
    if(i<8)water[i+1]+=v;else if(v>0)out+=v;else tide-=v;
   }
   for(let i=0;i<ends.length;i++)depth[i]=stage(i,water[i]);
   if(input+tide!==out+stock+sum(water)+sum(ditches)+sum(soil)||!Number.isSafeInteger(input+tide))throw Error("Creek imbalance");
  }
 }
 function flood(){return depth[bad]+invert(roads[bad])>.015}
 return {step,books,flow,depth,ditch,diameters,flood};
}
