import assert from "node:assert/strict";
import {coast,deck,sea} from "../station9/inlet";
import {Berth,cut,pocket,crossing,voyageEnd,channel} from "../station9/klitsa/berth";
import FC from "../station9/klitsa/core.js";
const r=new Berth(true).run, set=r.set, F=FC.GEO.ferry, W=FC.GEO.swell;
assert.ok(set.start==="arrival" && set.sea==="swell" && !set.dip && !set.drift && set.landing);
assert.equal(r.trim,140);
assert.deepEqual(F.pivot,[F.loa/2,0,-1320]);
assert.deepEqual(pocket,{floor:-9,halfWidth:7.6,endNorth:-614});
const z=(sea-deck)*1000-F.draft-F.endZ, a=F.loa/2,b=F.half,d=F.pivot[2]-z;
assert.ok(d>0 && -z>=F.depth);
for(const [x,y] of FC.deckOutline(set))assert.ok(x>=0&&x<=2*a&&Math.abs(y)<=b);
// Bound the rectangular flat proxy for every phase, independent of sample rate.
// From deckFrame: |sin pitch| <= |lift|/a. Bound rotations in roll,
// pitch, yaw order about the pivot. The bottom plane bounds the solid
// vertically because its local up axis has positive vertical component.
const p=(Math.abs(r.trim)+Math.abs(W.pitch[0]))/a,q=Math.abs(W.roll[0]),w=Math.abs(W.yaw[0]);
assert.ok(Math.max(p,q,w)<.1);
const rolled=b+d*q, pitched=a+p*(d+b*q);
const radius=pitched+w*rolled+Math.abs(W.surge[0])+1;
const lateral=rolled+w*pitched+Math.abs(W.sway[0])+1;
const centre=set.length-FC.GEO.landing.nominal+a;
const minS=(centre-radius)/1000, maxS=(centre+9000+radius)/1000,L=lateral/1000;
const low=sea-(F.draft+Math.abs(W.heave[0])+p*a+q*b+1)/1000;
assert.ok(minS>0&&maxS<65&&L<pocket.halfWidth);
assert.ok(low-.30-pocket.floor>.15);
console.log("arrival + hold, all swell phases",{minS,maxS,L,nominalGap:low-pocket.floor,lowWaterGap:low-.30-pocket.floor});
// Hypothetical departure translates the docked frame by 0..69 m.
// Find a real proxy point before calling contact. A loose bound alone cannot.
const point=(t:number,shift:number,x:number,y:number)=>{
 const D=FC.deckFrame(set,t,r.trim),[u,v,h]=FC.at(D,x,y,z);
 const s=u/1000+shift,e=500+v/1000,n=-549-s,bed=cut(e,n,coast(e,n));
 return {t,shift,x,y,e,n,s,bed,gap:deck+h/1000-bed};
};
let hit=point(480,0,40000,-5800);
for(let t=480;t<=7200;t+=10){
 const shift=(t-480)*69/6720;
 for(const x of [7000,20000,30000,40000]){
  const h=point(t,shift,x,-5800);
  if(h.gap<hit.gap)hit=h;
 }
}
console.log("interior witness, 112 s synthetic departure",hit);
assert.ok(hit.gap<0 && hit.shift>0 && hit.shift<69);
// In this corridor beyond the pocket, coast is the unblended Rain Atlas.
// Each 50 m cell consists of two affine triangles. Clip each to the
// swept rectangle. A linear function reaches its maximum at a vertex.
type P=[number,number];
function upper(start:number,end:number){
 const x0=500-L,x1=500+L,y0=549+start,y1=549+end;
 assert.ok(start>=12 && end>start && x0>-800&&x1<850&&y0>300&&y1<1200);
 let top=-Infinity;
 for(let x=450;x<550;x+=50)for(let y=Math.floor(y0/50)*50;y<y1;y+=50){
  for(const tri of [[[x,y],[x+50,y],[x,y+50]],[[x+50,y+50],[x,y+50],[x+50,y]]] as P[][]){
   let poly=tri;
   for(const [k,c,sign] of [[0,x0,1],[0,x1,-1],[1,y0,1],[1,y1,-1]]){
    const out:P[]=[];
    poly.forEach((u,i)=>{
     const v=poly[(i+1)%poly.length], f=(u[k]-c)*sign,g=(v[k]-c)*sign;
     if(f>=0)out.push(u);
     if((f>=0)!==(g>=0))out.push([0,1].map(j=>u[j]+(v[j]-u[j])*f/(f-g)) as P);
    });poly=out;
   }
   for(const [e,n] of poly)top=Math.max(top,coast(e,-n));
  }
 }
 assert.ok(Number.isFinite(top));return top+1e-6;
}
const end=(centre+69000+radius)/1000;
const stopGap=low-upper(minS+69,end);
const far=(centre+crossing*1000+radius)/1000;
const sweptGap=low-.3-Math.max(pocket.floor,upper(voyageEnd,far));
console.log("full XL ride",{far,sweptGap});
assert.ok(sweptGap>.15);
assert.equal(channel(500,-549-voyageEnd,-5),-9);
assert.ok(hit.gap+hit.bed-channel(hit.e,hit.n,hit.bed)>.15);
console.log("69 m stop, nominal bound",stopGap);
assert.ok(stopGap>0);
// Visual shell uses depth below deck. The draft proxy uses depth below sea.
const offset=-z-F.depth;
const shellBound=low+offset/1000-.30-Math.max(pocket.floor,upper(65,end));
console.log("deck depth and draft comparison",{offsetMm:offset,shellLowWaterBound:shellBound});
assert.ok(shellBound>0);
function extra(length:number,step:number){
 let volume=0;
 for(let s=65+step/2;s<99;s+=step)for(let l=-30+step/2;l<30;l+=step){
  const e=500+l,n=-549-s,old=cut(e,n,coast(e,n));
  const cap=pocket.floor+Math.hypot(Math.max(0,Math.abs(l)-pocket.halfWidth),Math.max(0,s-length))/1.3;
  volume+=Math.max(0,old-cap)*step*step;
 }
 return volume;
}
for(let length=65;length<=95;length++){
 const gap=low-.30-Math.max(pocket.floor,upper(length,end));
 if(gap>.15){
  console.log("first sufficient whole-metre flat extension under conservative bound",{length,end,gap});
  const volumes=[.25,.125,.0625].map(step=>extra(length,step));
  console.log("extra cut m3 at 250, 125 and 62.5 mm spacing",volumes);
  assert.ok(Math.abs(volumes[2]-volumes[1])<.1);
  assert.ok(length>65);break;
 }
 assert.ok(length<95);
}
