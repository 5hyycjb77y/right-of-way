// Local spill survey, metres east and north. One m² per cell, so one mL
// is one micrometre of depth. No infiltration, creek mixing or rain added.
import {evaluateOutletDischargeCfs} from "../../../moves-answer/packages/bim-pack-civil/src/detention";
import {sha256Text} from "./flood-engine/hash.mjs";
import {plantHit,plantSlabs} from "./plant";

export type Floor=(x:number,n:number)=>number|null;
export const west=-106,south=5,nx=78,ny=49,source={x:-55.5,n:26.5};
const size=nx*ny;
export const cell=(x:number,n:number)=>Math.floor(x-west)+nx*Math.floor(n-south);
const feed=cell(source.x,source.n);
const level=(z:number)=>Math.round(z*1e6);
// A one-metre rectangular control on each open face. Mutiny Civil supplies
// the rating. XL uses excess head over tailwater or the dry sill as a
// spreading approximation, limited to half the head gap per exchange.
const ft=.3048;
const control={kind:"weir_rectangular",crestFt:0,lengthFt:1/ft,cw:3.33} as const;
function rate(head:number){
 return Math.round(evaluateOutletDischargeCfs(control,head/1e6/ft)*ft**3*1e6);
}
const ratings=Int32Array.from({length:4001},(_,i)=>rate(i*100));
export function exchange(head:number){
 if(head<2)return 0;
 const i=Math.floor(head/100);
 const q=i>=4000?rate(head):ratings[i]+Math.round((ratings[i+1]-ratings[i])*(head-i*100)/100);
 return Math.min(Math.floor(head/2),Math.round(q/2));
}
export function spillSurvey(floor:Floor){
 const ground=new Int32Array(size),solid=new Uint8Array(size),zone=new Uint8Array(size);
 for(let i=0;i<size;i++){
  const x=west+i%nx+.5,n=south+Math.floor(i/nx)+.5;
  const raw=floor(x,n);
  if(raw===null||!Number.isFinite(raw))throw Error("Missing XL spill survey");
  let z=raw,pad=false;
  for(const [l,b,r,t,h] of plantSlabs)if(x>=l&&x<r&&n>=b&&n<t){z=Math.max(h,z);pad=true}
  ground[i]=level(z);
  solid[i]=Number(plantHit(x,n,.49));
  zone[i]=pad?0:n<15?1:x< -80&&n<=21&&z<0?2:3;
 }
 if(solid[feed])throw Error("Screen house relief covered");
 const model=sha256Text(JSON.stringify(["spill/1",west,south,nx,ny,feed,control,[...ratings],[...ground],[...solid],[...zone]]));
 const links:number[]=[],edges:number[]=[];
 for(let i=0;i<size;i++)if(!solid[i]){
  const x=i%nx;
  if(x<nx-1&&!solid[i+1])links.push(i,i+1);
  if(i+nx<size&&!solid[i+nx])links.push(i,i+nx);
  if(!x)edges.push(i,0);
  if(x===nx-1)edges.push(i,1);
  if(i<nx)edges.push(i,2);
  if(i>=size-nx)edges.push(i,3);
 }
 return {ground,solid,zone,model,links:Int32Array.from(links),edges};
}
export type Survey=ReturnType<typeof spillSurvey>;
export function spread(s:Survey){
 const v=new Float64Array(size),out=[0,0,0,0],{ground,links,edges}=s;
 let received=0,time=0;
 function second(input:number){
  if(!Number.isSafeInteger(input)||input<0||!Number.isSafeInteger(received+input))throw Error("Invalid spill input");
  received+=input;time++;
  for(let part=0;part<2;part++){
   v[feed]+=part?Math.ceil(input/2):Math.floor(input/2);
   sweep((time+part)%2);
  }
 }
 function sweep(reverse:number){
  // Alternate sweep direction to reduce directional bias. Two neighbouring
  // cells cannot transfer through a dry high face or a blocked footprint.
  for(let k=0;k<links.length;k+=2){
   const j=reverse?links.length-2-k:k,a=links[j],b=links[j+1];
   if(!v[a]&&!v[b])continue;
   const d=ground[a]+v[a]-ground[b]-v[b];
   if(d>0){const q=exchange(Math.min(d,v[a]));v[a]-=q;v[b]+=q}
   else if(d<0){const q=exchange(Math.min(-d,v[b]));v[b]-=q;v[a]+=q}
  }
  for(let j=0;j<edges.length;j+=2){
   const i=edges[j],q=exchange(v[i]);v[i]-=q;out[edges[j+1]]+=q;
  }
 }
 function report(){
  const zones=[0,0,0,0];
  let deepest=0,where=feed,wet=0;
  for(let i=0;i<size;i++){
   zones[s.zone[i]]+=v[i];
   if(v[i]>deepest){deepest=v[i];where=i}
   if(v[i]>=1000)wet++;
  }
  const left=out.reduce((a,b)=>a+b,0);
  if(received!==left+zones.reduce((a,b)=>a+b,0))throw Error("Surface spill out of balance");
  return {zones,left,deepest,where,wet,received,time,out:out.slice()};
 }
 function pack(at:number,prior:number){
  const data={model:s.model,at,prior,time,received,out:out.slice(),depth:Array.from(v)};
  return {...data,seal:sha256Text(JSON.stringify(data))};
 }
 function load(saved:unknown,at:number,total:number){
  const m=saved as ReturnType<typeof pack>;
  const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=total;
  if(!m||m.at!==at||m.model!==s.model||!valid(m.prior)||!valid(m.received)||m.prior+m.received!==total||
    !Number.isSafeInteger(m.time)||m.time<1||!Array.isArray(m.out)||m.out.length!==4||!m.out.every(valid)||
    !Array.isArray(m.depth)||m.depth.length!==size||!m.depth.every((n,i)=>valid(n)&&(!n||!s.solid[i]))||
    m.depth.concat(m.out).reduce((a,b)=>a+b,0)!==m.received)return false;
  const {seal,...data}=m;
  if(seal!==sha256Text(JSON.stringify(data)))return false;
  received=m.received;time=m.time;v.set(m.depth);out.splice(0,4,...m.out);
  return true;
 }
 return {v,second,report,s,pack,load,get time(){return time}};
}
export type Flow=ReturnType<typeof spread>;
// A pre-survey spill has no recoverable location. Keep it separate from
// new run-on. Do not move it to the grate again when a trip is reopened.
export function spillLedger(){
 let floor:Floor|undefined,flow:Flow|undefined,prior=0;
 function pour(ml:number){
  if(!flow&&ml&&floor)flow=spread(spillSurvey(floor));
  flow?.second(ml);
 }
 function reset(){
  flow=undefined;prior=0;
 }
 function restore(saved:unknown,at:number,total:number){
  reset();
  if(saved===undefined){prior=total;return true}
  if(!floor)return false;
  const next=spread(spillSurvey(floor));
  if(!next.load(saved,at,total))return false;
  flow=next;prior=total-flow.report().received;
  return true;
 }
 return {bind(fn:Floor){floor=fn},reset,restore,pour,
  get flow(){return flow},get prior(){return prior},
  save(at:number,total:number){
   if(!flow)return;
   if(prior+flow.report().received!==total)throw Error("Well and grade disagree");
   return flow.pack(at,prior);
  }};
}
