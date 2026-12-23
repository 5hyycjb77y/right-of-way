import {coast,sea,deck} from "../station9/inlet";
import {cut,Berth} from "../station9/klitsa/berth";
import FC from "../station9/klitsa/core.js";
const run=new Berth(true).run, F=FC.GEO.ferry;
const z=(sea-deck)*1000-F.draft-F.endZ;
const cap=(l:number,s:number,end:number)=>-8.6+Math.hypot(Math.max(0,Math.abs(l)-7.6),Math.max(0,s-end))/1.3;
for(const step of [.25,.125,.0625]){
 let dot=0,xl=0,previous=0;
 for(let l=-65+step/2;l<65;l+=step)for(let s=step/2;s<114;s+=step){
 const e=500+l,n=-549-s,u=coast(e,n);
 dot+=Math.max(0,u-cap(l,s,57))*step**2;
 previous+=Math.max(0,u-cap(l,s,65))*step**2;
 xl+=(u-cut(e,n,u))*step**2;
 }
 console.log({step,dot,previous,xl,extra:xl-previous});
}
const l=-5.73377,s=58.37627,u=coast(500+l,-549-s);
console.log({witnessStock:u,original:sea-F.draft/1000-Math.min(u,cap(l,s,57)),current:sea-F.draft/1000-cut(500+l,-549-s,u)});
for(const [first,last] of [[0,480],[481,7200]]){
 let worst=Infinity,maxS=0,minS=Infinity,maxL=0,when=0;
 let actual=Infinity,point={};
 for(let t=first;t<=last;t++){
 const D=FC.deckFrame(run.set,t,run.trim);
 for(const [x,y] of FC.deckOutline(run.set)){
 const [s,l,h]=FC.at(D,x,y,z).map((v:number)=>v/1000);
 minS=Math.min(minS,s);maxS=Math.max(maxS,s);maxL=Math.max(maxL,Math.abs(l));
 if(s<=0||s>65||Math.abs(l)>7.6)throw Error("outside core");
 const gap=deck+h+9;
 const e=500+l,n=-549-s,bed=cut(e,n,coast(e,n));
 if(deck+h-bed<actual){actual=deck+h-bed;point={e,n,bed,t};}
 if(gap<worst){worst=gap;when=t}
 }}
 // The transformed flat underside is affine over the outline. The whole
 // polygon lies within the rectangular area whose bed is at most -9 m.
 // Offset the hull only for sensitivity. There is no live tide simulation.
 if(worst-.30<.15 || actual-.30-.40>=0)throw Error("low-water control failed");
 console.log({first,last,trim:run.trim,minS,maxS,maxL,minGapBound:worst,when,lowWaterScenarioBound:worst-.30,oldFloorLowWaterAtWitness:actual-.70,minSampledVertexGap:actual,lowWaterVertexGap:actual-.30,point});
}
