import {gunzipSync} from "three/examples/jsm/libs/fflate.module.js";
import small from "./c44-small.json";

/** Station 9's building by colour: corners in tenths of a millimetre and the triangles that join them.
 * checks/pack-c44.mjs packs c44.json this way. Every number comes back the same. */
export function c44(){
 const bytes=gunzipSync(Uint8Array.from(atob(small.gzip),c=>c.charCodeAt(0)));let at=0;
 // Three byte planes, each number a step from the last. An odd step is negative.
 const read=(out:number[],n:number,step:number,from:number)=>{
  for(let j=0,last=0;j<n;j++){const u=bytes[at+j]!|bytes[at+n+j]!<<8|bytes[at+2*n+j]!<<16;out[j*step+from]=last+=u&1?-(u+1>>1):u>>1}
  at+=n*3;
 };
 return small.batches.map(([color,corners,edges])=>{
  const p=new Array<number>(corners!*3),i=new Array<number>(edges!);
  for(let k=0;k<3;k++)read(p,corners!,3,k);
  read(i,edges!,1,0);
  return {color:color!,p,i};
 });
}
