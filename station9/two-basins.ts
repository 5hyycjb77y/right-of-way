// SPDX-License-Identifier: Apache-2.0
// An isolated, quasi-static teaching section. Stage is prescribed, with
// sufficient supply and time to settle. No travel time or flow prediction.
import {to} from "../../../moves-answer/packages/bim-units/src/quantity";
import {decodeGradingRecord,type TinFace} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import {cutFillBetween} from "../../../moves-answer/packages/bim-pack-civil/src/tin-volume";
import {wetPaths} from "./wet-paths";

export const stages=["Fill A to 99 mm","Fill A to 100 mm","Fill A to 101 mm","Drain A to 99 mm","Empty A","Rain on B to 99 mm"];
export function basinGrade(crest:number){
 if(!Number.isInteger(crest)||crest<70||crest>130)throw Error("Ridge outside the trial");
 const z=[200,200,200,200,200,200,0,crest,0,200,200,200,200,200,200];
 const faces:TinFace[]=[];
 for(const a of [6,8]){
  const ring=[-6,-5,-4,1,6,5,4,-1];
  ring.forEach((b,i)=>faces.push({a,b:a+b,c:a+ring[(i+1)%8]}));
 }
 return {z,faces};
}
export function twoBasins(crest:number,step:number){
 if(!Number.isInteger(step)||step<0||step>=stages.length)throw Error("Unknown basin trial");
 const {z,faces}=basinGrade(crest);
 // At exact contact there is no open wet path. A previously overtopped
 // saddle traps water down to its own elevation when A is lowered.
 const rain=step===5,falling=step===3||step===4;
 const source=[99,100,101,99,0,99][step];
 const scan=wetPaths(z.length,faces,[rain?8:6]),other=rain?6:8;
 const reaches=(stage:number)=>scan(z.map(h=>stage-h)).kind[other]===1;
 const far=reaches(source)?source:falling&&reaches(101)?crest:0;
 const left=rain?far:source,right=rain?source:far;
 const head=z.map((h,i)=>(i%5<2?left:i%5>2?right:Math.max(left,right))-h);
 const linked=scan(head).kind[other]===1;
 function surface(side:number,level?:number){
  const points=z.map((mm,i)=>({id:String(i),easting:i%5,northing:Math.floor(i/5),elevation:(level??mm)/1000}));
  const result=decodeGradingRecord({id:"basin",name:"Trial",linearUnit:"m",sourceLinearUnit:"meter",role:"proposed",points,faces:faces.filter(f=>f.a===side)});
  if(!result.ok)throw Error(result.reason);
  return result.surface;
 }
 function storage(side:number,mm:number){
  const r=cutFillBetween(surface(side),surface(side,mm));
  if(r.issues.length)throw Error(r.issues.join(" "));
  return to(r.fill,"m3")*1000;
 }
 const a=storage(6,left),b=storage(8,right);
 return {left,right,a,b,linked,crest,rain,retained:falling&&!linked&&right>0};
}
