import {makeGround} from '../checks/dig08/tooth/ground';
import {Shower} from './hollow-storm';
import {LoaderDuty} from './loader-duty';
import {sha256Text} from '../wet/DUET-CIVIL-02-return/src/hash.mjs';
import {createHost} from '../checks/dig08/roam/index';
import {createStroke,nothing,xlLimit,fitted,dirtOf,applied,gone,type Limit} from '../checks/dig08/roam/index';
import {keyOf,makeBlock,layOf} from '../checks/dig08/roam/dirt';
import {replay,type Tape} from '../checks/dig08/tooth/pass';
import tape from '../checks/dig08/tooth/tape.json';
import {sample} from '../overnight/civil/site-ground';
import {tile,inside,centreOf,inTravel,Crawler} from './crawler';
import {pack,unpack,settle,mark} from './dig-save';
import type {Bowl,Truck} from './bowl';
import {surfaces} from '../overnight/civil/north.json';
import cells from '../overnight/civil/north-tiles.json';
const m=surfaces.existing, zero=sample("existing",0,6).el;
const ground=makeGround({id:'xl-R09-hollow1',source:'Civil03 + SW1R-R09, inferred 28 mm centre',synthetic:false,points:m.points.flatMap(([x,n,h])=>[x,h-zero*.3048,-n]),triangles:m.triangles.flat(),faces:m.triangles.map((_,i)=>"existing/"+i),corners:m.triangles.map(ids=>ids.map(i=>m.ids[i]) as [string,string,string])});
const {joints}=replay(tape as typeof tape&Tape);
const limit:Limit={...xlLimit,floor:(x,n,lay)=>{const d=inside(x,n)?cells.depth[tile(x,n)]:null;return d===null?null:lay-Math.min(.6,Math.max(0,d/1000))}};

const ml=(l:number)=>Math.round(1000*l);
function ok(v:unknown):asserts v{if(!v)throw Error("Tooth record mismatch")}
const schema='xl-R09-hollow1-rain-09-v2',earlier='xl-R09-hollow1-rain-09-v1';
export class ToothJob {
 loader=new LoaderDuty();
 shower=new Shower(ground,limit);
 opened=nothing; dirt=dirtOf(ground,nothing); removedML=0; changed:number[]=[];
 base?:ReturnType<typeof fitted>['base'];
 pose(i:number){return joints[i]}
 start(j:Bowl,t:Truck){
  const c=j.crawler!, on=this.opened.revision;
  const support=fitted(this.dirt,c.x,c.y,c.heading,joints[0]);
  if(support.state==="unknown"){c.message="Track support unknown";return null}
  const base=this.base=support.base;
  const host=createHost({ground,opened:this.opened,limit,name:'xl-'+on+'-'});
  const stroke=createStroke({ground,opened:this.opened,limit,zero},host.issue());
  let done=false;
  return {ticks:joints.length-1,step:(i:number)=>{
   if(done)return;
   const p=stroke.feed({base,joints:joints[i]},{base,joints:joints[i+1]},i).proposal;
   if(!p){if(i===joints.length-2)c.message="No new soil · turn or reverse";return}
   done=true;
   if(p.unresolved.length||p.tiles.some(({tile:[x,n]})=>!inside(x,n)||c.nearTruck(x+.5,n+.5,t,.8))){
    c.message="Check map edge or truck · turn away";return;
   }
   const next=applied(this.opened,p.patch,on+1);
   // Round the cumulative world volume once. Recutting old air earns nothing.
   const total=Math.round(gone(ground,next).volume*1e6),delta=total-this.removedML;
   if(!Number.isSafeInteger(delta)||delta<=0){c.message="No new soil · turn or reverse";return}
   const held=Math.min(delta,ml(j.litres),Math.floor(p.loose.bucketHeaped*1e6/j.swell));
   ok(held>0);
   const answer=this.shower.take(host,p);
   if(!answer.taken){c.message=answer.why;return}
   this.opened=settle(host.opened,p.patch.map(b=>host.opened.blocks.get(keyOf(b.bx,b.bn))!));this.dirt=dirtOf(ground,this.opened);this.removedML=total;
   this.changed=p.tiles.map(({tile:[x,n]})=>tile(x,n));
   for(const id of this.changed)j.layers[id]=1;
   j.cut++;j.bite=this.changed[0];j.bucket=held/1000;
   if(delta>held)this.pile(j,c.spoilPoint(t),delta-held,true);
   c.message="";
  }};
 }
 onFill?:()=>void;
 refreshFill(j:Bowl){
  this.shower.resurface(this.opened,j.piles,j.swell);this.onFill?.();
 }
 pile(j:Bowl,at:{x:number,y:number},amount:number,side:boolean,pad=false){
  j.piles.push({x:at.x,y:at.y,litres:amount/1000,side,...pad?{pad:true as const}:{}});
  if(pad)this.refreshFill(j);
  j.dumped=(ml(j.dumped)+amount)/1000;
  if(side)j.cast=(ml(j.cast)+amount)/1000;
 }
 unload(j:Bowl){
  const take=j.side?0:Math.min(ml(j.bucket),ml(j.capacity)-ml(j.bed));
  if(j.side)this.pile(j,j.target,ml(j.bucket),true);
  j.bed=(ml(j.bed)+take)/1000;j.bucket=j.side?0:(ml(j.bucket)-take)/1000;
 }
 check(j:Bowl){
  let total=0,side=0;
  for(const p of j.piles){
   ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<180&&Math.abs(p.y)<280&&typeof p.side==="boolean"&&p.litres>0&&ml(p.litres)/1000===p.litres);
   total+=ml(p.litres);if(p.side)side+=ml(p.litres);
  }
  ok([j.bed,j.bucket,j.dumped,j.cast].every(v=>Number.isSafeInteger(ml(v))&&v>=0&&ml(v)/1000===v));
  ok(this.loader.held<=Math.floor(1450000/j.swell)&&j.bucket<=j.litres&&j.bed<=j.capacity&&total===ml(j.dumped)&&side===ml(j.cast)&&total+ml(j.bed)+ml(j.bucket)+this.loader.held===this.removedML);
 }
 encode(j:Bowl){
  const {x,y,heading,travel}=j.crawler!,ground=pack(this.opened);
  this.check(j);
  const storm=this.shower.save(),record={schema,tracks:{x,y,heading,travel},cut:j.cut,bite:j.bite,bed:j.bed,bucket:j.bucket,dumped:j.dumped,cast:j.cast,piles:j.piles,loader:this.loader.record()};
  return JSON.stringify({...record,storm,seal:sha256Text(JSON.stringify([record,storm.snapshot.seal,storm.frame,mark(ground)])),ground});
 }
 /** The ground in a save from before the small form: three numbers a cell, as they lie in memory. */
 private first(a:{schema:string,blocks:[number,number,string][]}){
  ok(a.schema===earlier&&Array.isArray(a.blocks));
  const blocks=new Map<number,ReturnType<typeof makeBlock>>();
  for(const [x,n,data] of a.blocks){
   ok(Number.isInteger(x)&&Number.isInteger(n)&&!blocks.has(keyOf(x,n))&&data.length===1600);
   const b=makeBlock(x,n),bytes=Uint8Array.from(atob(data),s=>s.charCodeAt(0));
   ok(bytes.length===1200);
   [b.floor,b.low,b.high].forEach((v,i)=>v.set(new Float32Array(bytes.buffer,400*i,100)));
   for(let q=0;q<100;q++){
    const f=b.floor[q],l=b.low[q],h=b.high[q];
    ok([f,l,h].every(v=>Number.isNaN(v)||Number.isFinite(v))&&(f!==f||l===l));
   }
   blocks.set(keyOf(x,n),b);
  }
  return settle({revision:0,blocks}).blocks;
 }
 restore(j:Bowl,raw:string){
  const a=JSON.parse(raw),layers=j.layers.map(()=>0);
  const {seal,storm,ground:packed,...record}=a;
  ok(seal===sha256Text(JSON.stringify([record,storm?.snapshot.seal,storm?.frame,...a.schema===schema?[mark(packed)]:[]])));
  ok(Number.isSafeInteger(a.cut)&&a.cut>=0);
  const blocks=a.schema===schema?unpack(packed):this.first(a);
  for(const b of blocks.values()){
   const i=tile(b.bx/5,b.bn/5),d=cells.depth[i],lay=layOf(ground,b.bx,b.bn);
   ok(inside(b.bx/5,b.bn/5)&&d!=null);
   for(let q=0;q<100;q++){
    const f=b.floor[q];
    ok(f!==f||f<=lay.h[q]+1e-5&&f>=lay.h[q]-Math.min(.6,d!/1000)-1e-5);
   }
   layers[i]=1;
  }
  const {x,y,heading,travel}=a.tracks;
  ok([x,y,heading,travel].every(Number.isFinite)&&inTravel(x,y));
  ok(a.cut?Number.isInteger(a.bite)&&layers[a.bite]:!blocks.size&&a.bite===-1);
  const probe=new Crawler();Object.assign(probe,{x,y,heading});probe.move(0,0,{x:999,y:999,h:0,v:0},layers,true);ok(!probe.message);
  const opened={revision:a.cut+1,blocks},sum=Math.round(gone(ground,opened).volume*1e6);
  const state={layers,bite:a.bite,cut:a.cut,bed:a.bed,bucket:a.bucket,dumped:a.dumped,cast:a.cast,piles:a.piles};
  const test=new ToothJob();test.loader.restore(a.loader);test.removedML=sum;test.check({...j,...state} as Bowl);
  test.shower.restore(a.storm,opened,state.piles,j.swell);this.shower=test.shower;
  this.opened=opened;this.dirt=dirtOf(ground,opened);this.removedML=sum;
  this.loader.restore(a.loader);Object.assign(j,state);Object.assign(j.crawler!,{x,y,heading,travel});j.crawler!.sync();this.onFill?.();
 }
}
