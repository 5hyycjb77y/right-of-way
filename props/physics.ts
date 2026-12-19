import {sizes,type Body,type Spot} from "./layout";

// Integer millimetres per 60 Hz tick. Each bounded pile wakes as a unit.
// Gravity rounds to 3 mm/tick². Rebounds lose 3/4 of their vertical speed.
const slow=(v:number,n:number)=>Math.sign(v)*Math.max(0,Math.abs(v)-n)||0;
export const fallTicks=108;
export function advance(spot:Spot){
 let awake=false;
 if(spot.fall>0&&spot.fall<fallTicks){spot.fall++;awake=true}
 for(const b of spot.bodies){
  if(b.kind==="scaffold"||b.quiet>=10)continue;
  const [w,d,h]=sizes[b.kind];
  b.x+=b.vx;b.y+=b.vy;b.vz-=3;b.z+=b.vz;
  // Stay inside the authored road apron, including a margin for body size.
  const limitX=7400-w/2,limitY=5100-d/2;
  if(Math.abs(b.x)>limitX){b.x=Math.sign(b.x)*limitX;b.vx=-Math.trunc(b.vx/4)}
  if(Math.abs(b.y)>limitY){b.y=Math.sign(b.y)*limitY;b.vy=-Math.trunc(b.vy/4)}
  const ground=Math.ceil(h/2);
  if(b.z<=ground){
   b.z=ground;b.vz=b.vz< -13?Math.trunc(-b.vz/4):0;
   const drag=b.kind==="barrels"?2:4;
   b.vx=slow(b.vx,drag);b.vy=slow(b.vy,drag);b.spin=slow(b.spin,2);
  }
  b.roll=(b.roll+b.spin)%6283;
  b.quiet=b.vx||b.vy||b.vz||b.spin||b.z>ground?0:b.quiet+1;
  if(b.quiet<10)awake=true;
 }
 spot.active=awake;
}

// Ground-plane rectangle against a cylinder or projected box. Actor bounds
// are in the same road frame as the body. A raised lift can pass overhead.
export function touches(b:Body,x:number,y:number,l:number,w:number,z:number,top:number){
 const [a,d,h]=sizes[b.kind];
 if(b.z-h/2>top||b.z+h/2<z)return false;
 const dx=Math.max(0,Math.abs(x-b.x)-l),dy=Math.max(0,Math.abs(y-b.y)-w);
 return b.kind==="barrels"||b.kind==="cones"?dx*dx+dy*dy<=a*a/4:dx<=a/2&&dy<=d/2;
}
export function scatter(spot:Spot,seat:number,speed:number){
 const hard=spot.kind==="scaffold"&&speed>=4500&&!spot.fall;
 if(spot.kind==="scaffold"&&!hard){
  spot.hits|=1<<seat;
  return {count:0,mass:sizes.scaffold[3],hard};
 }
 const first=!spot.hits;
 spot.hits|=1<<seat;spot.active=true;
 if(hard)spot.fall=1;
 let count=0,mass=0;
 for(const [i,b] of spot.bodies.entries()){
  if(!first&&b.quiet>=10)continue;
  const kg=sizes[b.kind][3];mass+=kg;count++;
  if(b.kind==="scaffold")continue;
  const n=(spot.id*43+i*73+seat*13)%101,dir=(i+seat)%2?1:-1;
  const impulse=Math.max(12,Math.round(speed*(70+n)/(6000+kg*32)));
  b.vx=impulse;b.vy=dir*Math.round(impulse*(36+n)/100);
  b.vz=Math.round(impulse*(25+(i%3)*15)/100);b.spin=dir*(26+n);b.quiet=0;
 }
 return {count,mass,hard};
}
