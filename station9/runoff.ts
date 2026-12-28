// Time-area routing. Each step consumes one second, in whole µL. The detention
// ring stores net rainfall, so changing the soak setting cannot alter old rain.
export type RunoffState={
 model:string;next:number;rain:number;loss:number;carry:number;sent:number;rate:number;
 hold:number[];travel:number[];layers?:number[][];
};
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function runoff(model:string,area:number,delay:number,bins:number[][],start=0,bands:{area:number;bins:number[][]}[]=[]){
 let last=0,total=0;
 for(const [lag,size] of bins){
  if(!whole(lag)||lag<=last||lag>86400||!whole(size)||!size)throw Error("Invalid travel times");
  last=lag;total+=size;
 }
 if(!model||!whole(area)||!area||total!==area||!whole(delay)||!delay||delay>86400||!whole(start))
  throw Error("Invalid catchment");
 const layers=bands.map(()=>new Float64Array(delay));
 if(bands.length&&bands.reduce((v,b)=>v+b.area,0)!==area)throw Error('Inconsistent donor area');
 const hold=new Float64Array(delay),travel=new Float64Array(last+1);
 let next=start,rain=0,loss=0,carry=0,sent=0,rate=0,detained=0,moving=0;
 function save():RunoffState{return {model,next,rain,loss,carry,sent,rate,hold:[...hold],travel:[...travel],...(layers.length?{layers:layers.map(a=>[...a])}:{})}}
 function resume(a:RunoffState,second:number){
  const ring=(v:number[],n:number)=>Array.isArray(v)&&v.length===n&&v.every(whole);
  if(!a||a.model!==model||a.next!==second||![second,a.rain,a.loss,a.carry,a.sent,a.rate].every(whole)||
   a.carry>=100||a.rate>a.sent||!ring(a.hold,delay)||!ring(a.travel,last+1))return false;
  const d=a.hold.reduce((x,y)=>x+y,0),m=a.travel.reduce((x,y)=>x+y,0);
  if(a.rain!==a.loss+a.sent+d+m||a.travel[(second+last)%(last+1)]!==0)return false;
  if(a.layers!==undefined&&(!Array.isArray(a.layers)||a.layers.length!==layers.length||
   !a.layers.every(v=>ring(v,delay))||a.hold.some((v,i)=>a.layers!.reduce((s,r)=>s+r[i],0)>v)))return false;
  layers.forEach((l,i)=>{l.fill(0);if(a.layers)l.set(a.layers[i])});
  ({next,rain,loss,carry,sent,rate}=a);
  hold.set(a.hold);travel.set(a.travel);detained=d;moving=m;
  return true;
 }
 function step(second:number,gauge:number,soak:number,field?:number[]){
  if(field&&(field.length!==bands.length||!bands.length||!field.every(whole)))throw Error("Invalid band rain");
  const gross=field?field.reduce((s,r,i)=>s+r*bands[i].area,0):gauge*area;
  if(second!==next||!whole(next+1)||!whole(gauge)||!whole(rain+gross)||!whole(soak)||soak>100)
   throw Error("Invalid runoff step");
  const prior=carry,fraction=gross%100*soak+carry;
  const lost=Math.floor(gross/100)*soak+Math.floor(fraction/100);
  carry=fraction%100;
  const i=next%delay,j=next%travel.length,release=hold[i];
  rate=travel[j];travel[j]=0;hold[i]=gross-lost;
  rain+=gross;loss+=lost;detained+=hold[i]-release;moving+=release-rate;sent+=rate;
  function route(release:number,area:number,bins:number[][]){
   if(!release)return;
   // Assign residual single µL in ascending travel time, at most one per m².
   const unit=Math.floor(release/area);
   let extra=release%area;
   for(const [lag,size] of bins){
    const plus=Math.min(size,extra);
    travel[(j+lag)%travel.length]+=unit*size+plus;
    extra-=plus;
   }
  }
  // Old unpartitioned detention stays on its original routing curve. Each
  // newer band owns its net rain until release into the shared arrival ring.
  let legacy=release;
  for(let k=0;k<layers.length;k++){
   const b=bands[k],due=layers[k][i];
   legacy-=due;route(due,b.area,b.bins);
   layers[k][i]=0;
  }
  route(legacy,area,bins);
  if(field&&gross){
   // Allocate the integer loss with a running remainder. Never send water
   // to a dry band, including when only one edge of the front is wet.
   let remainder=prior;
   for(let k=0;k<bands.length;k++){
    const v=field[k]*bands[k].area,f=v%100*soak+remainder;
    layers[k][i]=v-Math.floor(v/100)*soak-Math.floor(f/100);
    remainder=f%100;
   }
   if(layers.reduce((s,a)=>s+a[i],0)!==hold[i])throw Error("Detention imbalance");
  }
  next++;
  if(rain!==loss+detained+moving+sent)throw Error("Runoff imbalance");
  return rate;
 }
 return {step,save,resume,get second(){return next},books:()=>({rain,loss,detained,moving,sent,rate})};
}
