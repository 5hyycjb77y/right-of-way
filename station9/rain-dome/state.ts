// The finished stadium is scoped to Free Drive. Excavation and historical
// exhibits still own their original surfaces. Coordinates here are map metres.
import type {Contacts} from "./dome-contacts";
import type {Unit} from "../../machines/free";
import {support} from "../support";
import {wheelContacts} from "../tracks";
import {CENTRE} from "./dome-pack";

export let stadium:Contacts|undefined;
export function bind(model?:Contacts){stadium=model}
export function inBowl(e:number,n:number){
 return !!stadium&&Math.hypot(e-CENTRE.x,n-CENTRE.y)<109;
}
// A local asphalt tie-in from the raised outer promenade onto the XL street.
export const apron=(x:number)=>.63*(166-x)/15;
export function pavement(x:number,y:number){
 if(!stadium||Math.abs(x)>166||Math.abs(y)>153)return;
 const z=stadium.wheel(x,y);
 if(z!==null)return z;
 // The ramp and field have separate triangle edges. Only interpolate
 // a short, two-sided seam on the centre corridor, never a missing side.
 if(x>76&&x<87&&Math.abs(y)<6.6){
  const a=stadium.wheel(x-.12,y),b=stadium.wheel(x+.12,y);
  if(a!==null&&b!==null&&Math.abs(a-b)<.05)return (a+b)/2;
 }
 if(x>=151&&x<=166&&Math.abs(y)<=6.7)return apron(x);
}
export function grade(e:number,n:number){
 return pavement(e-CENTRE.x,n-CENTRE.y);
}
export function step(e:number,n:number,level:number,r:number){
 const x=e-CENTRE.x,y=n-CENTRE.y;
 if(!stadium||Math.abs(x)>166||Math.abs(y)>153)return;
 const z=stadium.foot(x,y,level,.205)??pavement(x,y);
 if(z===undefined&&Math.hypot(x,y)>107&&!stadium.hit(x,y,.25,2.03,r))return;
 return z===undefined||stadium.hit(x,y,z+.26,z+2.03,r)?null:z;
}
// Validate the actual deployed layer envelopes against packed solids after
// each native move. This supplements the existing planar swept path check.
export function clearRig(u:Unit){
 if(!stadium)return true;
 const p=u.c.pose,x=p.x/1000-CENTRE.x,y=p.y/1000-CENTRE.y,h=p.h*Math.PI/180;
 if(Math.abs(x)>180||Math.abs(y)>170)return true;
 const road=(a:number,b:number)=>pavement(a,b)??(Math.hypot(a,b)<107?null:0);
 const fit=support(road,x,y,h,wheelContacts(u.t));
 if(!fit.supported)return false;
 const c=Math.cos(h),s=Math.sin(h),pitch=Math.tan(fit.pitch),roll=Math.tan(fit.roll);
 for(const layer of u.c.def.layers){
  const [a,b]=layer.x,[l,r]=layer.y,[bottom,top]=layer.z;
  if(top<=240)continue;
  const m=Math.max(1,Math.ceil((b-a)/600)),k=Math.max(1,Math.ceil((r-l)/600));
  const radius=Math.hypot((b-a)/m,(r-l)/k)/2000+.01;
  for(let i=0;i<m;i++)for(let j=0;j<k;j++){
   const f=(a+(i+.5)*(b-a)/m)/1000,t=(l+(j+.5)*(r-l)/k)/1000;
   const z=fit.z+pitch*f+roll*t;
   // The graded slab is also represented by vertical solid intervals.
   // Resolve the sill relative to the local tread, not the axle chord.
   const east=x+c*f-s*t,north=y+s*f+c*t;
   const low=Math.max(z+bottom/1000,(pavement(east,north)??z)+.24),high=z+top/1000;
   if(high>low&&stadium.hit(east,north,low,high,radius))return false;
  }
 }
 return true;
}
