// Local one-metre grid. One mL per cell is one micrometre of depth.
// Ditch flow crosses into the live channel. Other exits remain unlocated.
import {X,invert,grade,channel} from "./creek-grade";
import {evaluateOutletDischargeCfs} from "../../../moves-answer/packages/bim-pack-civil/src/detention";
import {sha256Text} from "./flood-engine/hash.mjs";
import {plantHit,plantSlabs} from "./plant";

export type Floor=(x:number,n:number)=>number|null;
export const west=X+8,south=-12,nx=78,ny=66,source={x:-55.5,n:26.5};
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
const oldOffset=(5-south)*nx;
const swale=(n:number)=>n>=15&&n<21?0:n>=-1&&n<5?1:-1;
type Mouth={i:number;side:number;n:number;crest:number;bed:number};
export function spillSurvey(floor:Floor){
 const ground=new Int32Array(size),solid=new Uint8Array(size),zone=new Uint8Array(size);
 function sample(x:number,n:number){
  const h=floor(x,n);
  if(h===null||!Number.isFinite(h))throw Error("Missing XL spill survey");
  return h;
 }
 for(let i=0;i<size;i++){
  const x=west+i%nx+.5,n=south+Math.floor(i/nx)+.5;
  let z=sample(x,n),pad=false;
  for(const [l,b,r,t,h] of plantSlabs)if(x>=l&&x<r&&n>=b&&n<t){z=Math.max(h,z);pad=true}
  ground[i]=level(z);
  solid[i]=Number(plantHit(x,n,.49));
  zone[i]=pad?0:n>=5&&n<15?1:x< -80&&swale(n)>=0&&z<0?2:3;
 }
 if(solid[feed])throw Error("Screen house relief covered");
 const links:number[]=[],edges:number[]=[],mouths:Mouth[]=[];
 // Keep the Civil crown between adjacent centres. A thin ridge can
 // disappear when only the centre elevations are used.
 function link(a:number,b:number,x:number,n:number){
  if(solid[b])return;
  let sill=Math.max(ground[a],ground[b]);
  if(x<=-78&&n>=-1&&n<=21&&(n<=5||n>=15)){
   const dx=b===a+1?.25:0,dy=dx?0:.25;
   for(const t of [-1,0,1])sill=Math.max(sill,level(sample(x+t*dx,n+t*dy)));
  }
  links.push(a,b,sill);
 }
 for(let i=0;i<size;i++)if(!solid[i]){
  const j=i%nx,x=west+j+.5,n=south+Math.floor(i/nx)+.5,side=swale(n);
  if(j<nx-1)link(i,i+1,x+.5,n);
  if(i+nx<size)link(i,i+nx,x,n+.5);
  if(!j&&side>=0){
   // The driving surface ends at offset 8. Continue across the bank,
   // including the swale tie at 7.4, to the local channel centre.
   const to=channel(n).centre;
   let crest=Math.max(ground[i],level(sample(west+.25,n)),level(sample(west,n)));
   for(let r=8;r>to;r-=.1)crest=Math.max(crest,level(grade(X+r,n)));
   mouths.push({i,n,side,crest,bed:level(invert(n))});
  }else if(!j)edges.push(i,0);
  if(j===nx-1)edges.push(i,1);
  if(i<nx)edges.push(i,2);
  if(i>=size-nx)edges.push(i,3);
 }
 const model=sha256Text(JSON.stringify(["spill/2",west,south,nx,ny,feed,control,[...ratings],[...ground],[...solid],[...zone],links,edges,mouths]));
 // Former rectangle is an exact subgrid. Keep its already exported
 // totals as unknown. Only stored water may enter a new reach.
 const previous=()=>sha256Text(JSON.stringify(["spill/1",west,5,nx,49,feed-oldOffset,control,[...ratings],
  ...[ground,solid,zone].map(v=>Array.from(v.slice(oldOffset)))]));
 return {ground,solid,zone,model,previous,links:Int32Array.from(links),edges,mouths};
}
export type Survey=ReturnType<typeof spillSurvey>;
export function spread(s:Survey){
 const v=new Float64Array(size),out=[0,0,0,0],{ground,links,edges}=s;
 const creek=[0,0],first=[0,0];
 let received=0,time=0,legacy=0;
 function second(input:number,depth:readonly number[]=[0,0]){
  if(!Number.isSafeInteger(input)||input<0||!Number.isSafeInteger(received+input))throw Error("Invalid spill input");
  received+=input;time++;
  const arrivals=[0,0];
  for(let part=0;part<2;part++){
   v[feed]+=part?Math.ceil(input/2):Math.floor(input/2);
   sweep((time+part)%2);
   // Tailwater can stall export. Floodwater is never relabelled as spill.
   for(const {i,side,crest,bed} of s.mouths){
    if(!v[i])continue;
    const q=exchange(ground[i]+v[i]-Math.max(crest,bed+level(depth[side])));
    if(!q)continue;
    v[i]-=q;arrivals[side]+=q;creek[side]+=q;
    if(!first[side])first[side]=time;
   }
  }
  return arrivals;
 }
 function sweep(reverse:number){
  for(let k=0;k<links.length;k+=3){
   const j=reverse?links.length-3-k:k,a=links[j],b=links[j+1];
   if(!v[a]&&!v[b])continue;
   const ha=ground[a]+v[a],hb=ground[b]+v[b],sill=links[j+2];
   if(ha>hb){const q=exchange(ha-Math.max(sill,hb));v[a]-=q;v[b]+=q}
   else if(hb>ha){const q=exchange(hb-Math.max(sill,ha));v[b]-=q;v[a]+=q}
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
  const left=out.reduce((a,b)=>a+b,legacy),entered=creek[0]+creek[1];
  if(received!==entered+left+zones.reduce((a,b)=>a+b,0))throw Error("Surface spill out of balance");
  return {zones,left,legacy,entered,creek:creek.slice(),first:first.slice(),deepest,where,wet,received,time,out:out.slice()};
 }
 function pack(at:number,prior:number){
  const data={model:s.model,at,prior,time,received,out:out.slice(),depth:Array.from(v),legacy,creek:creek.slice(),first:first.slice()};
  return {...data,seal:sha256Text(JSON.stringify(data))};
 }
 function load(saved:unknown,at:number,total:number){
  const m=saved as ReturnType<typeof pack>;
  const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=total;
  if(!m||m.at!==at||!valid(m.prior)||!valid(m.received)||m.prior+m.received!==total||
    !Number.isSafeInteger(m.time)||m.time<1||!Array.isArray(m.out)||m.out.length!==4||!m.out.every(valid)||
    !Array.isArray(m.depth))return false;
  const old=m.model!==s.model,offset=old?oldOffset:0;
  if(old&&(m.model!==s.previous()||"creek" in m||"first" in m||"legacy" in m))return false;
  if(!old&&(!valid(m.legacy)||!Array.isArray(m.creek)||m.creek.length!==2||!m.creek.every(valid)||
   !Array.isArray(m.first)||m.first.length!==2||!m.first.every((t,j)=>Number.isSafeInteger(t)&&t>=0&&t<=m.time&&!!t===!!m.creek[j])))return false;
  if(m.depth.length!==size-offset||!m.depth.every((n,i)=>valid(n)&&(!n||!s.solid[i+offset]))||
    m.depth.concat(m.out).reduce((a,b)=>a+b,old?0:m.legacy+m.creek[0]+m.creek[1])!==m.received)return false;
  const {seal,...data}=m;
  if(seal!==sha256Text(JSON.stringify(data)))return false;
  received=m.received;time=m.time;v.fill(0);v.set(m.depth,offset);
  legacy=old?m.out.reduce((a,b)=>a+b,0):m.legacy;
  out.splice(0,4,...(old?[0,0,0,0]:m.out));
  for(let j=0;j<2;j++){creek[j]=old?0:m.creek[j];first[j]=old?0:m.first[j]}
  return true;
 }
 // Stormwatch needs the cumulative receipt, not a fresh grid scan.
 return {v,second,report,s,pack,load,get time(){return time},get creekMl(){return creek[0]+creek[1]}};
}
export type Flow=ReturnType<typeof spread>;
// A pre-survey spill has no recoverable location. Keep it separate from
// new run-on. Do not move it to the grate again when a trip is reopened.
export function spillLedger(){
 let floor:Floor|undefined,depths:readonly number[]|undefined,flow:Flow|undefined,prior=0;
 function pour(ml:number,depth?:readonly number[]){
  if(!flow&&ml&&floor)flow=spread(spillSurvey(floor));
  return flow?.second(ml,depth);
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
 function submerged(side:number){
  if(!flow||!depths)return false;
  const rise=level(depths[side+3]);
  return flow.s.mouths.filter(m=>m.side===side).every(m=>m.bed+rise>=m.crest);
 }
 return {bind(fn:Floor,stages?:readonly number[]){floor=fn;depths=stages},submerged,reset,restore,pour,
  get flow(){return flow},get prior(){return prior},
  save(at:number,total:number){
   if(!flow)return;
   if(prior+flow.report().received!==total)throw Error("Well and grade disagree");
   return flow.pack(at,prior);
  }};
}
