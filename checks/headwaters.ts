// The hills meet the creek and the fence, water runs downhill all the way, and the trail can be rolled from the gate to the top.
import "./xl-globals";
import "./free-drive-page";
import assert from "node:assert/strict";
import * as H from "../station9/headwaters";
import {grade,invert,X} from "../station9/creek-grade";
import {footing} from "../station9/footing";
assert(H.headwaters(),"on with the creek");
for(let i=1;i<H.stream.length;i++)assert(H.stream[i][2]>H.stream[i-1][2],"the stream runs uphill at "+i);
assert(Math.abs(H.stream[0][0]-X)<.01&&Math.abs(H.stream[0][2]-invert(470))<.1,"the stream misses the creek");
let lip=0;for(let x=X-34;x<=X+34;x+=.5)if(Math.abs(x-H.gate.x)>3)lip=Math.max(lip,Math.abs(H.height(x,470)-grade(x,470)));
assert(lip<1.2,"a "+lip.toFixed(2)+" m step at the fence");
for(let x=H.west+12;x<H.east;x+=6)if(Math.abs(x-X)>40)assert(Math.abs(H.height(x,470))<.06,"the ground jumps at the fence, x "+x);
// Roll it both ways in 5 cm steps, down the middle and near each side.
let steep=0;
for(const side of [-1,0,1])for(const back of [false,true]){
 const line=back?[...H.trail].reverse():H.trail;let p={x:line[0][0],y:line[0][1],z:H.height(line[0][0],Math.max(line[0][1],470))};if(!back)p.z=0;
 for(let i=1;i<line.length;i++){
  const [a,b]=line[i-1],[c,d]=line[i],L=Math.hypot(c-a,d-b);
  for(let s=.05;s<=L;s+=.05){
   const x=a+(c-a)*s/L-side*(d-b)/L*.9,y=b+(d-b)*s/L+side*(c-a)/L*.9,z=footing({x,y},p);
   assert(z!==null,"stopped at "+x.toFixed(1)+", "+y.toFixed(1)+" from "+p.z.toFixed(2));p={x,y,z};
  }
  if(side===0&&!back&&i>1)steep=Math.max(steep,Math.abs(H.height(c,d)-H.height(a,b))/L);
 }
}
assert(steep<=.0834,"the trail is steeper than 1 in 12: "+steep.toFixed(3));
// The fence still holds everywhere else, and nobody walks into the water.
for(let x=-640;x<640;x+=1)if(Math.abs(x-H.gate.x)>H.gate.half)assert.equal(footing({x,y:470.5},{x,y:469,z:0}),null,"through the fence at "+x);
for(const [x,y,z] of H.stream.slice(1))assert.equal(footing({x,y},{x,y,z}),null,"in the water at "+x+", "+y);
console.log("headwaters: "+(6*H.trail.length)+" m of trail up "+H.end[2].toFixed(1)+" m, steepest 1 in "+(1/steep).toFixed(0)+", fence lip "+lip.toFixed(2)+" m");
