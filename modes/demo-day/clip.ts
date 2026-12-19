import data from "./shed.json";
import {clamp} from "./numeric";
const clips=data.clips.map(s=>new DataView(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer));
export function pose(variant:number,age:number,part:number){
 const dv=clips[variant],at=(Math.floor(clamp(age/2,0,data.frames-1))*data.count+part)*10;
 const bits=dv.getUint32(at+6,true),largest=bits&3,q=[0,0,0,0];
 let shift=2,sum=0;
 for(let i=0;i<4;i++)if(i!==largest){
  const n=(((bits>>>shift)&1023)-511)/(511*Math.SQRT2);
  q[i]=n;sum+=n*n;shift+=10;
 }
 q[largest]=Math.sqrt(Math.max(0,1-sum));
 return {x:dv.getInt16(at,true)/1000,y:dv.getInt16(at+2,true)/1000,z:dv.getInt16(at+4,true)/1000,q};
}
