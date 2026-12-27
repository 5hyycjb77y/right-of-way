// The hills meet the creek and the fence, water runs downhill all the way, and the trail can be rolled from the gate to the top.
import "./xl-globals";
import "./free-drive-page";
import assert from "node:assert/strict";
import * as H from "../station9/headwaters";
import {grade,invert,X} from "../station9/creek-grade";
import {footing} from "../station9/footing";
import {roll} from "../station9/hill-road";
import {surfaceAt,site,spawn,pose} from "../station9/site";
import {forest} from "../station9/tree-solids";
import {practice} from "../machines/free";
assert(H.headwaters(),"on with the creek");
for(let i=1;i<H.stream.length;i++)assert(H.stream[i][2]>H.stream[i-1][2],"the stream runs uphill at "+i);
assert(Math.abs(H.stream[0][0]-X)<.01&&Math.abs(H.stream[0][2]-invert(470))<.1,"the stream misses the creek");
let lip=0;for(let x=X-34;x<=X+34;x+=.5)if(Math.abs(x-H.gate.x)>3)lip=Math.max(lip,Math.abs(H.height(x,470)-grade(x,470)));
assert(lip<1.2,"a "+lip.toFixed(2)+" m step at the fence");
for(let x=H.west+12;x<H.east;x+=6)if(Math.abs(x-X)>40)assert(Math.abs(H.height(x,470)-roll(x,470))<.12,"the ground jumps at the fence, x "+x);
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
// The loop road: no steeper than 1 in 12, level across, and nought at every cross street, the creek and the gate.
let road=0,top=0;
for(let x=-650;x<650;x++){
 const a=surfaceAt(x,420)!,b=surfaceAt(x+1,420)!;road=Math.max(road,Math.abs(b-a));top=Math.max(top,a);
 if(Math.abs(x)<644)assert(Math.abs(surfaceAt(x,414.2)!-surfaceAt(x,425.8)!)<.04,"the road leans at "+x);
}
assert(road<=.0834,"the loop road is steeper than 1 in 12: "+road.toFixed(3));assert(top>4,"the hills reach the road");
for(const [l,r] of [[-650,-594],[X-36,12],[337,355],[594,650]])for(let x=l;x<=r;x++)for(let y=331;y<=470;y+=3)assert.equal(roll(x,y),0,"a cross street or the creek moved at "+x+", "+y);
for(let x=-640;x<640;x+=5)for(let y=-460;y<=330;y+=10)assert.equal(roll(x,y),0);
// People can stand on it, and trucks still meet every tree.
assert(footing({x:-440,y:400},{x:-440,y:400,z:surfaceAt(-440,400)!})!==null);
assert(forest.trucks.every(t=>(t.y[0]+t.y[1])/2<330000||t.z[0]===0||Math.abs(t.z[0])<9000&&t.z[0]<3000),"a tree floats over the trucks");
// Trucks stand square on the slope.
{const u=spawn(practice(["flatbed","mixer"],site())).units[0];let worst=0;
 for(let x=-600;x<600;x+=2){Object.assign(u.c.pose,{x:x*1000,y:420000,h:0});const p=pose(u);assert(p.supported);worst=Math.max(worst,p.residual)}
 assert(worst<.05,"a wheel hangs "+worst.toFixed(3)+" m off the road");console.log("loop road: up to "+top.toFixed(1)+" m, steepest 1 in "+(1/road).toFixed(0)+", worst wheel gap "+(worst*1000).toFixed(0)+" mm")}
// The fence still holds everywhere else, and nobody walks into the water.
for(let x=-640;x<640;x+=1)if(Math.abs(x-H.gate.x)>H.gate.half)assert.equal(footing({x,y:470.5},{x,y:469,z:0}),null,"through the fence at "+x);
for(const [x,y,z] of H.stream.slice(1))assert.equal(footing({x,y},{x,y,z}),null,"in the water at "+x+", "+y);
console.log("headwaters: "+(6*H.trail.length)+" m of trail up "+H.end[2].toFixed(1)+" m, steepest 1 in "+(1/steep).toFixed(0)+", fence lip "+lip.toFixed(2)+" m");
