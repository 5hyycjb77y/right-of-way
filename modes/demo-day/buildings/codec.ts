import {clamp} from "../numeric";

// DEMO-DAY-1 format. The quaternion sign is chosen so the omitted channel
// is positive. A pose occupies exactly ten bytes, with no alignment padding.
export function writePose(view:DataView,at:number,x:number,y:number,z:number,q:number[]){
 for(const n of [x,y,z]){
  const mm=Math.round(n*1000);
  if(!Number.isInteger(mm)||mm< -32768||mm>32767)throw RangeError("Clip outside millimetre range");
  view.setInt16(at,mm,true);at+=2;
 }
 const largest=q.reduce((best,n,j)=>Math.abs(n)>Math.abs(q[best])?j:best,0);
 let bits=largest,shift=2;
 for(let j=0;j<4;j++)if(j!==largest){
  const m=Math.round(clamp(q[j]*Math.SQRT2*Math.sign(q[largest]),-1,1)*511)+511;
  bits|=m<<shift;shift+=10;
 }
 view.setUint32(at,bits>>>0,true);
}

export function readPose(view:DataView,at:number){
 const bits=view.getUint32(at+6,true),largest=bits&3,q=[0,0,0,0];
 let shift=2,sum=0;
 for(let i=0;i<4;i++)if(i!==largest){
  const n=(((bits>>>shift)&1023)-511)/(511*Math.SQRT2);
  q[i]=n;sum+=n*n;shift+=10;
 }
 q[largest]=Math.sqrt(Math.max(0,1-sum));
 return {x:view.getInt16(at,true)/1000,y:view.getInt16(at+2,true)/1000,z:view.getInt16(at+4,true)/1000,q};
}

// Project the decoded oriented box onto the referee's ground plane. Outward
// rounding keeps even the corners introduced by quantization inside the box.
export function footprint(p:{w:number,h:number,d:number},pose:ReturnType<typeof readPose>){
 const [x,y,z,w]=pose.q;
 const half=(a:number,b:number,c:number)=>
  Math.ceil((Math.abs(a)*p.w+Math.abs(b)*p.h+Math.abs(c)*p.d)*500)/1000;
 const l=half(1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w));
 const width=half(2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y));
 return {x:pose.x,z:pose.z,l,w:width};
}
