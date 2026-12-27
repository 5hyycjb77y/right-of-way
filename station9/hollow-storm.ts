import {fillCells,type Heap} from "./hollow-fill";
import {makeSite,advance,bind} from "./flood-engine/water.mjs";
import {keep,open} from "./flood-engine/keep.mjs";
import {layOf} from "../checks/dig08/roam/dirt";
import {supported,swGrade} from "../overnight/civil/site-ground";
import {tile} from "./crawler";
const x0=-167,n0=-16,nx=66,ny=50;
const id="XL-R09-game28-v1";
const idx=(x:number,n:number)=>Math.floor(x)-x0+(Math.floor(n)-n0)*nx;
export class Shower{
 s:any;pool:any;version=0;litres=0;peak=0;wettest=0;frame=0;
 initial:Float64Array;
 constructor(readonly ground:any,readonly limit:any){
  const zM=Array.from({length:nx*ny},(_,i)=>{
   const x=x0+i%nx,n=n0+Math.floor(i/nx);
   if(!supported(tile(x,n)))return null;
   return swGrade(x+.5,n+.5)
  });
  this.s=makeSite({nx,ny,dx:1,terrainId:id,place:[x0,n0],zM,stepMs:100});this.s.rainUmS=120/3.6;
  this.initial=this.s.z.slice();this.read()
 }
 get elapsed(){return this.s.ms/1000}
 get active(){return this.s.rainUmS>0}
 restart(){if(!this.active){this.s.rainUmS=120/3.6;this.s.generation=this.s.ms+360000;bind(this.s)}}
 get stop(){return this.s.generation===1?360:this.s.generation/1000}
 get label(){return (this.active?"Rain":"Hollow")+" · "+Math.round(this.peak)+" mm max · "+Math.round(this.litres)+" L in cuts"}
 private fill=new Map<number,number>();
 resurface(opened:any,piles:Heap[],swell:number){
  this.fill=fillCells(piles,swell,idx);
  this.s.z=this.elevations(opened);this.s.revision++;bind(this.s);this.read();
 }
 elevations(opened:any){
  const z=this.initial.slice();
  for(const b of opened.blocks.values()){
   const x=Math.floor(b.bx/5),n=Math.floor(b.bn/5);
   if(x<x0||x>=x0+nx||n<n0||n>=n0+ny)continue;
   const i=idx(x,n),l=layOf(this.ground,b.bx,b.bn);
   if(!this.s.kind[i])throw Error("Missing hollow ground");
   for(let q=0;q<100;q++)if(Number.isFinite(b.floor[q])&&Number.isFinite(b.low[q]))
    z[i]-=(l.h[q]-b.floor[q])*400;
  }
  for(const [i,v] of this.fill)z[i]+=v;
  return z.map(Math.round)
 }
 take(host:any,p:any){
  const answer=host.offer(p);
  if(answer.taken){
   this.s.z=this.elevations(host.opened);this.s.revision++;bind(this.s);
   this.read()
  }
  return answer
 }
 tick(){
  if(++this.frame%3)return;
  const s=this.s;
  if(advance(s,300).residual!==0)throw Error("Water imbalance");
  if(this.elapsed>=this.stop)s.rainUmS=0;
  this.read()
 }
 read(){
  const s=this.s,depth=new Float32Array(s.n),floor=new Float32Array(s.n);
  this.litres=this.peak=0;
  for(let i=0;i<s.n;i++){
   floor[i]=s.kind[i]?s.z[i]/1e6:NaN;depth[i]=s.V[i]/1e9;
   if(s.z[i]<this.initial[i])this.litres+=s.V[i]/1e6;
   if(s.V[i]/1e6>this.peak){this.peak=s.V[i]/1e6;this.wettest=i}
  }
  this.pool={x0,n0,nx,ny,cell:1,depth,floor,version:++this.version}
 }
 stats(){return {seconds:this.elapsed,peak:this.peak,x:x0+this.wettest%nx+.5,n:n0+Math.floor(this.wettest/nx)+.5,cutL:this.litres,totalL:this.s.V.reduce((a:number,b:number)=>a+b,0)/1e6}}
 save(){return {snapshot:keep(this.s),frame:this.frame}}
 restore(w:any,opened:any,piles:Heap[]=[],swell=1){
  this.fill=fillCells(piles,swell,idx);
  const r=open(w.snapshot),z=this.elevations(opened);
  if(r.terrainId!==id||r.nx!==nx||r.ny!==ny||r.dx!==1||r.ms!==Math.floor(w.frame/3)*300||
   !Number.isSafeInteger(w.frame)||w.frame<0||r.z.some((h:number,i:number)=>h!==z[i]||r.kind[i]!==this.s.kind[i]))throw Error("Wrong hollow revision");
  this.s=r;this.frame=w.frame;this.read()
 }
}
