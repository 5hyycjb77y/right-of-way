// Rain gauge in microlitres per square metre. Lumped routing by reach.
import {advance,makeSite} from "./flood-engine/water.mjs";
import type {Retention} from "./ditch-retention";
import {roofDrain,roofSite} from "./roof-drain";
import type {runoff} from "./runoff";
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
// Crossing plant. Rates are game m³/s. A bypass is an internal transfer,
// never rainfall, a sink, or a second credit at the downstream reach.
export type Diversion={gate:number;pump:number;crest:number;failed:boolean;pumped:number;rate:number;
 bypass?:(head:number)=>number;gravity?:number};
export type Settings={soak:number;sea:number;blocked:boolean;boards:boolean;large:boolean;diversion?:Diversion};
export function creek(pools?:Retention,connected=false,seed=5308){
 const roof=connected&&pools?roofDrain(pools,seed):undefined;
 const gauge=makeSite({terrainId:"creek",nx:1,ny:1,dx:1,zM:[0],stepMs:1000});
 const water=ends.map(()=>0),ditches=water.slice(),soil=water.slice(),carry=water.slice();
 const flow=water.slice(),depth=water.slice(),ditch=water.slice(),diameters=design.map(p=>p.d);
 let tide=0,out=0,input=stock,northernUl=0;
 // Cumulative imports in mL by mouth, already included in input (µL).
 const reliefMl=[0,0];
 const books=()=>({input,initial:stock,tide,out,soil:sum(soil),channel:stock+sum(water),verge:sum(ditches)+(pools?.total()??0),
  ...(roof?{roof:roof.stock}:{})});
 // The one-cell rain gauge supplies only its next increment. Its fractional
 // carry matters on restart. Historical gauge volume is already in input.
 const save=()=>({water:water.slice(),ditches:ditches.slice(),soil:soil.slice(),carry:carry.slice(),
  flow:flow.slice(),rain:gauge.carry.rain,tide,out,input,pools:pools?.save(),
  ...(roof?{roof:roof.save()}:{}),...(northernUl?{northernUl}:{}),
  ...(reliefMl[0]||reliefMl[1]?{reliefMl:reliefMl.slice()}:{})});
 function resume(a:ReturnType<typeof save>,second=0,legacy=false){
  const whole=(v:number)=>Number.isSafeInteger(v)&&v>=0;
  const list=(x:number[],ok:(v:number)=>boolean)=>Array.isArray(x)&&x.length===ends.length&&x.every(ok);
  if(!a||!pools||!a.pools||!pools.valid(a.pools)||![a.tide,a.out,a.input].every(whole)||
   !whole(a.input+a.tide)||!list(a.water,whole)||!list(a.soil,whole)||!list(a.ditches,whole)||
   !list(a.carry,v=>whole(v)&&v<100)||!list(a.flow,Number.isFinite)||!Number.isFinite(a.rain)||a.rain<0||a.rain>=1||
   (a.roof!==undefined?legacy||!roof||!roof.valid(a.roof,second):!!roof&&!legacy)||
   a.input+a.tide!==a.out+stock+sum(a.water)+sum(a.ditches)+sum(a.soil)+sum(a.pools.held.flat())+
    (a.roof?a.roof.held+a.roof.pending:0))return false;
  const r=a.reliefMl===undefined?[0,0]:a.reliefMl;
  const north=a.northernUl===undefined?0:a.northernUl;
  if(!whole(north)||!Array.isArray(r)||r.length!==2||!r.every(whole)||sum(r)*1000+north>a.input-stock)return false;
  northernUl=north;
  reliefMl.splice(0,2,...r);
  pools.restore(a.pools);
  roof?.restore(a.roof,second);
  tide=a.tide;out=a.out;input=a.input;gauge.carry.rain=a.rain;
  for(let i=0;i<ends.length;i++){
   soil[i]=a.soil[i];carry[i]=a.carry[i];flow[i]=a.flow[i];
   water[i]=a.water[i];ditches[i]=a.ditches[i];
   depth[i]=stage(i,water[i]);ditch[i]=ditches[i]/(areas[i]*.004*B);
  }
  return true;
 }
 function step(seconds:number,wet:boolean,s:Settings,receive?:(north:number,south:number)=>number[]|undefined,hill?:ReturnType<typeof runoff>,
  sample?:(second:number,rate:number,road:number)=>{hills:number[];town:number[]}){
  diameters[bad]=s.large?design[bad].d:1.8;
  for(let t=0;t<seconds;t++){
   const arriving=receive?.(depth[3],depth[4]);
   if(arriving)for(let j=0;j<2;j++){
    const ml=arriving[j];
    if(!Number.isSafeInteger(ml)||ml<0)throw Error("Invalid creek import");
    reliefMl[j]+=ml;water[3+j]+=ml*1000;input+=ml*1000;
   }
   gauge.rainUmS=wet?rain/3.6:0;
   const balance=advance(gauge,1000);
   if(balance.residual)throw Error("Rain imbalance");
   // The town ends at N 470. Only water arriving across that boundary is
   // imported. The spring, town rain and the two relief mouths remain distinct.
   const field=sample?.(t,rain/3.6,balance.in.rain);
   if(hill){
    const due=hill.step(hill.second,balance.in.rain,s.soak,field?.hills);
    northernUl+=due;water[0]+=due;input+=due;
   }
   water[0]+=spring;input+=spring;
   for(let i=0;i<ends.length;i++){
    const gaugeUL=field?.town[i]??balance.in.rain,amount=gaugeUL*areas[i];
    const drain=roof&&i===roofSite.reach?roof.step(gaugeUL):undefined;
    const ground=amount-(drain?.masked??0),part=ground*s.soak+carry[i],taken=Math.floor(part/100);
    carry[i]=part%100;input+=amount;soil[i]+=taken;
    const runoff=ground-taken;
    const local=pools&&(i===3||i===4)?pools.route(i,runoff,areas[i]):undefined;
    ditches[i]+=runoff-(local?.captured??0)+(drain?.spill??0);
    water[i]+=local?.lifted??0;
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
     // After the shell is seated, integrate strips under its half-round soffit.
     // A rough open bed replaces the old smooth barrel (game dimensions).
     if(i===bad&&s.diversion&&s.large){
      const r=2.58,base=.35;
      const area=(y:number)=>{const a=Math.max(0,Math.min(1,y/r));return r*r*(Math.asin(a)+a*Math.sqrt(1-a*a))};
      const wet=area(h-base)+2*r*Math.min(h,base);
      const perimeter=2*r+2*Math.min(h,base)+2*r*Math.asin(Math.max(0,Math.min(1,(h-base)/r)));
      q=wet*(wet/perimeter)**(2/3)*Math.sqrt(.0038)/.038*Math.min(1,Math.sqrt(head/.32));
     }
     if(i===bad&&s.blocked&&!s.large)q*=.025;
     if(i===6&&s.boards)q=Math.min(q,7*Math.max(0,h-1.1)**1.5);
     q+=5*Math.max(0,bed+h)**1.5;
     v=Math.min(water[i],Math.round(q*B),Math.ceil(head*store*.3));
    }else if(i>=6){
     v=-Math.min(i===8?Infinity:water[i+1],Math.round(-head*store*.08),20*B);
    }
    const dam=s.diversion;
    if(i===bad&&dam){
     dam.gravity=0;
     if(h>=dam.crest&&dam.gate<1)dam.failed=true;
     if(!dam.failed){
      const natural=Math.floor(v*dam.gate);
      const available=Math.floor((water[i]-natural)*(1-dam.gate));
      const lift=Math.min(available,Math.round(dam.pump*B));
      // The temporary side channel spills to the same receiving reach.
      const spill=Math.min(available-lift,Math.round((dam.bypass?.(Math.max(0,Math.min(h,head)))??0)*(1-dam.gate)*B));
      v=natural+lift+spill;dam.gravity=spill/B;dam.rate=lift/B;dam.pumped+=lift;
     }else dam.rate=0;
    }
    flow[i]=v/B; // signed cubic metres per simulated second
    water[i]-=v;
    if(i<8)water[i+1]+=v;else if(v>0)out+=v;else tide-=v;
   }
   for(let i=0;i<ends.length;i++)depth[i]=stage(i,water[i]);
   if(input+tide!==out+stock+sum(water)+sum(ditches)+sum(soil)+(pools?.total()??0)+(roof?.stock??0)||!Number.isSafeInteger(input+tide))throw Error("Creek imbalance");
  }
 }
 function flood(){return depth[bad]+invert(roads[bad])>.015}
 return {step,books,roof,get fraction(){return gauge.carry.rain},flow,depth,ditch,diameters,flood,save,resume};
}
