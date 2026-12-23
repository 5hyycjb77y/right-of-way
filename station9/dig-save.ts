// The cut ground, packed small enough that a long dig still fits in the browser. Exact: every floor comes back as the same number.
// A floor is a whole number of hundredths of a millimetre. Each is written as its difference from what its neighbours suggest,
// in as few bits as that takes (Rice codes, after JPEG-LS), and fifteen bits go into one character.
import type {Block,Opened} from "../checks/dig08/roam/types";
import {keyOf,makeBlock} from "../checks/dig08/roam/dirt";
const SIDE=10,N=SIDE*SIDE,unit=1e5,first=0x100,offset=8192,plain=22,long=12;
/**
 * The dig keeps the floor and nothing else about a cell. The two bounds beside it (how low and how high the steel may have been)
 * are only needed while a cut is being worked out. Kept, they are two thirds of the save. The game drops them after every cut,
 * not only when it saves, so ground that was saved and opened again is the same ground.
 */
export function settle(o:Opened,changed:Iterable<Block>=o.blocks.values()){
 for(const b of changed){b.low.set(b.floor);b.high.set(b.floor)}
 return o;
}
/** What the cell west, south and south-west of this one say it should be, and how rough it is there. */
function guess(v:Int32Array,rough:Int32Array,q:number,mean:number){
 const w=q%SIDE?q-1:-1,s=q>=SIDE?q-SIDE:-1,d=w>=0&&s>=0?q-SIDE-1:-1,a=w>=0&&rough[w]>=0,b=s>=0&&rough[s]>=0,c=d>=0&&rough[d]>=0;
 const n=+a+ +b+ +c,m=n?((a?rough[w]:0)+(b?rough[s]:0)+(c?rough[d]:0))/n:mean;
 let k=0;while((1<<k)<m*.9&&k<16)k++;
 const lo=a&&b?Math.min(v[w],v[s]):0,hi=a&&b?Math.max(v[w],v[s]):0;
 return {k,at:a&&b&&c?(v[d]>=hi?lo:v[d]<=lo?hi:v[w]+v[s]-v[d]):a?v[w]:b?v[s]:NaN};
}
const done=new WeakMap<Block,string>();
function packOne(b:Block){
 const known=done.get(b);if(known!==undefined)return known;
 let out=String.fromCharCode(first+b.bx+offset,first+b.bn+offset),bits=0,held=0;
 const put=(v:number,n:number)=>{while(n){const take=Math.min(n,15-held);bits=bits*2**take+Math.floor(v/2**(n-take))%2**take;held+=take;n-=take;if(held===15){out+=String.fromCharCode(first+bits);bits=held=0}}};
 const v=new Int32Array(N),rough=new Int32Array(N).fill(-1);let mean=600,cut=0;
 for(let q=0;q<N;q++)if(b.floor[q]===b.floor[q]){v[q]=Math.round(b.floor[q]*unit);cut++;if(Math.fround(v[q]/unit)!==b.floor[q])throw Error("A floor off the grid")}
 put(+(cut===N),1);if(cut<N)for(let q=0;q<N;q++)put(+(b.floor[q]===b.floor[q]),1);
 for(let q=0;q<N;q++)if(b.floor[q]===b.floor[q]){
  const {k,at}=guess(v,rough,q,mean);
  if(at!==at){put(v[q]+2**(plain-1),plain);rough[q]=600;continue}
  const r=v[q]-at,z=r>=0?2*r:-2*r-1,h=Math.floor(z/2**k);
  if(h<long){put(2**(h+1)-2,h+1);put(z%2**k,k)}else{put(2**long-1,long);put(v[q]+2**(plain-1),plain)}
  rough[q]=2*Math.abs(r);mean=(mean*15+rough[q])/16;
 }
 if(held)put(0,15-held);
 done.set(b,out);return out;
}
export const pack=(o:Opened)=>Array.from(o.blocks.values(),packOne).join("");
export function unpack(text:string):Map<number,Block>{
 const blocks=new Map<number,Block>();let at=0,bits=0,held=0;
 const next=()=>{const c=text.charCodeAt(at++)-first;if(!(c>=0&&c<32768))throw Error("Dig cut short");return c};
 const get=(n:number)=>{let v=0;while(n){if(!held){bits=next();held=15}const take=Math.min(n,held);held-=take;v=v*2**take+(bits>>held)%2**take;n-=take}return v};
 while(at<text.length){
  const from=at,b=makeBlock(next()-offset,next()-offset),key=keyOf(b.bx,b.bn),v=new Int32Array(N),rough=new Int32Array(N).fill(-1);let mean=600;held=0;
  if(blocks.has(key))throw Error("A block twice");
  const whole=get(1),cut=Array.from({length:N},()=>whole||get(1));
  for(let q=0;q<N;q++)if(cut[q]){
   const {k,at:near}=guess(v,rough,q,mean);
   if(near!==near){v[q]=get(plain)-2**(plain-1);rough[q]=600}
   else{
    let h=0;while(h<long&&get(1))h++;
    if(h<long){const z=h*2**k+get(k);v[q]=near+(z%2?-(z+1)/2:z/2)}else v[q]=get(plain)-2**(plain-1);
    rough[q]=2*Math.abs(v[q]-near);mean=(mean*15+rough[q])/16;
   }
   b.floor[q]=v[q]/unit;
  }
  b.low.set(b.floor);b.high.set(b.floor);
  done.set(b,text.slice(from,at));blocks.set(key,b);
 }
 return blocks;
}
/** A quick sum over the packed ground, for the seal. It finds accidents. It is not a signature. */
export function mark(text:string){
 let a=0x811c9dc5,b=0x9747b28c;
 for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x5bd1e995);b^=b>>>15}
 return (a>>>0).toString(16)+"-"+(b>>>0).toString(16)+"-"+text.length;
}
