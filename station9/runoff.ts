// Time-area routing. Each step consumes one second, in whole µL. The detention
// ring stores net rainfall, so changing the soak setting cannot alter old rain.
export type RunoffState={
 model:string;next:number;rain:number;loss:number;carry:number;sent:number;rate:number;
 hold:number[];travel:number[];
};
const whole=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function runoff(model:string,area:number,delay:number,bins:number[][],start=0){
 let last=0,total=0;
 for(const [lag,size] of bins){
  if(!whole(lag)||lag<=last||lag>86400||!whole(size)||!size)throw Error("Invalid travel times");
  last=lag;total+=size;
 }
 if(!model||!whole(area)||!area||total!==area||!whole(delay)||!delay||delay>86400||!whole(start))
  throw Error("Invalid catchment");
 const hold=new Float64Array(delay),travel=new Float64Array(last+1);
 let next=start,rain=0,loss=0,carry=0,sent=0,rate=0,detained=0,moving=0;
 function save():RunoffState{return {model,next,rain,loss,carry,sent,rate,hold:[...hold],travel:[...travel]}}
 function resume(a:RunoffState,second:number){
  const ring=(v:number[],n:number)=>Array.isArray(v)&&v.length===n&&v.every(whole);
  if(!a||a.model!==model||a.next!==second||![second,a.rain,a.loss,a.carry,a.sent,a.rate].every(whole)||
   a.carry>=100||a.rate>a.sent||!ring(a.hold,delay)||!ring(a.travel,last+1))return false;
  const d=a.hold.reduce((x,y)=>x+y,0),m=a.travel.reduce((x,y)=>x+y,0);
  if(a.rain!==a.loss+a.sent+d+m||a.travel[(second+last)%(last+1)]!==0)return false;
  ({next,rain,loss,carry,sent,rate}=a);
  hold.set(a.hold);travel.set(a.travel);detained=d;moving=m;
  return true;
 }
 function step(second:number,gauge:number,soak:number){
  const gross=gauge*area;
  if(second!==next||!whole(next+1)||!whole(gauge)||!whole(rain+gross)||!whole(soak)||soak>100)
   throw Error("Invalid runoff step");
  const fraction=gross%100*soak+carry;
  const lost=Math.floor(gross/100)*soak+Math.floor(fraction/100);
  carry=fraction%100;
  const i=next%delay,j=next%travel.length,release=hold[i];
  rate=travel[j];travel[j]=0;hold[i]=gross-lost;
  rain+=gross;loss+=lost;detained+=hold[i]-release;moving+=release-rate;sent+=rate;
  if(release){
   // Assign residual single µL in ascending travel time, at most one per m².
   const unit=Math.floor(release/area);
   let extra=release%area;
   for(const [lag,size] of bins){
    const plus=Math.min(size,extra);
    travel[(j+lag)%travel.length]+=unit*size+plus;
    extra-=plus;
   }
  }
  next++;
  if(rain!==loss+detained+moving+sent)throw Error("Runoff imbalance");
  return rate;
 }
 return {step,save,resume,get second(){return next},books:()=>({rain,loss,detained,moving,sent,rate})};
}
