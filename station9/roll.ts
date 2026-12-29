// A wheelchair on the works. Its size, its wheels and the 13 mm it will roll over are avatar/wheelchair.json's own.
// It goes where it points: turn first, then push. No stairs. A lip it can't take is measured and said.
// Space tips the front wheels up for a moment, the way people do at a kerb, and that is good for a low one.
import chair from "../avatar/wheelchair.json";
import {CHAIR_STEP_UP_M} from "../avatar/walk";
import type {Foot} from "./footing";

const {abs,cos,sin,max,min,atan2,PI}=Math,clamp=(x:number,a:number,b:number)=>min(b,max(a,x));
/** Metres a second at an easy push and a hard one, radians a second on the spot, and metres of lip. */
export const push={easy:1.35,hard:2.7,turn:2.4,lip:CHAIR_STEP_UP_M,tipped:.075,drop:.11,steep:1/6};
/** The walker's floor keeps .24 m clear of everything. These places, that far out, cover the chair and the hands on its rims. */
const shoe=.24,side=chair.occupant.handsHalfWidth/1000-shoe,nose=chair.occupant.kneesFeetX[1]/1000-shoe,tail=.24+chair.occupant.handsX[0]/1000;
export const spots:readonly (readonly [number,number])[]=[[0,0],[tail,side],[tail,-side],[(tail+nose)/2,side],[(tail+nose)/2,-side],[nose,0]];
const axle=0,caster=chair.chair.casterX/1000;
const put=(p:Foot,h:number,[f,l]:readonly [number,number])=>({x:p.x+f*cos(h)-l*sin(h),y:p.y+f*sin(h)+l*cos(h)});

export type Floor=(p:{x:number;y:number},near:Foot)=>number|null;
export class Roll{
 constructor(private readonly gate?:Pick<import("./doorkeeper").Doorkeeper,"chairClear">){}
 v=0;w=0;tip=0;pitch=0;
 /** What stopped it last, in millimetres of lip or 0 for a slope, and for how many more ticks to say so. */
 lip=0;told=0;private asked=0;
 ask(){this.asked=36}
 stop(){this.v=this.w=this.tip=this.asked=0}
 /** Which of its places have no floor under them just now. Someone who got out in a tight spot may still leave it. */
 private free(p:Foot,h:number,floor:Floor,stops:(p:Foot)=>boolean){
  return spots.map(s=>{const q=put(p,h,s),z=floor(q,p);return z===null||stops({...q,z})?null:z});
 }
 fits(p:Foot,h:number,floor:Floor,stops:(p:Foot)=>boolean){return (!this.gate||this.gate.chairClear(p,h))&&this.free(p,h,floor,stops).every(z=>z!==null)}
 /** One tick toward a direction in the world, or none. Returns where the chair and its heading end up. */
 step(p:Foot,h:number,wx:number,wy:number,hard:boolean,floor:Floor,stops:(p:Foot)=>boolean):{pos:Foot;heading:number}{
  const go=wx||wy,off=go?atan2(sin(atan2(wy,wx)-h),cos(atan2(wy,wx)-h)):0;
  if(this.asked)this.asked--;this.tip+=((this.asked?1:0)-this.tip)*.16;if(this.told)this.told--;
  const grade=this.pitch,most=(hard?push.hard:push.easy)*clamp(1-max(0,grade)*4.5,.3,1);
  const want=go?most*max(0,cos(off))**2:0,turn=go?clamp(off*5,-push.turn,push.turn):0;
  this.v+=clamp(want-this.v,-.055,hard?.05:.034);if(abs(this.v)<.004&&!go)this.v=0;
  this.w+=clamp(turn-this.w,-.22,.22);if(!go&&abs(this.w)<.02)this.w=0;
  const was=this.free(p,h,floor,stops);let heading=h,pos=p;
  const allow=this.asked?push.tipped:push.lip;
  /** Every place has a floor that carries on from where it was, give or take the slope. */
  const try_=(to:Foot,a:number)=>{
   if(this.gate&&!this.gate.chairClear(to,a,p,h))return false;
   const now=this.free(to,a,floor,stops);
   for(const [i,s] of spots.entries()){
    if(was[i]===null)continue;if(now[i]===null)return false;
    const a0=put(p,h,s),a1=put(to,a,s),far=Math.hypot(a1.x-a0.x,a1.y-a0.y),up=now[i]!-was[i]!;
    if(up>allow+far*push.steep){if(go){this.lip=Math.round(up*1000);this.told=100}return false}
    if(-up>push.drop+far*push.steep)return false;
   }
   // Steeper than one in six nobody pushes themselves up. A lip under the front wheels alone is not a slope.
   const g0=was[0]!==null&&was[5]!==null?(was[5]!-was[0]!)/nose:9,g1=(now[5]!-now[0]!)/nose;
   if(was[0]!==null&&was[5]!==null&&g1>push.steep+allow/nose&&g1>g0){if(go){this.lip=0;this.told=100}return false}
   return true;
  };
  if(this.w){const a=h+this.w/60;if(try_(p,a))heading=a;else this.w=0}
  if(this.v){
   const to={x:p.x+cos(heading)*this.v/60,y:p.y+sin(heading)*this.v/60},z=floor(to,p);
   if(z!==null&&try_({...to,z},heading))pos={...to,z};else this.v=0;
  }
  const back=floor(put(pos,heading,[axle,0]),pos)??pos.z,front=floor(put(pos,heading,[caster,0]),pos)??back;
  this.pitch+=(clamp((front-back)/(caster-axle),-.3,.3)-this.pitch)*.2;
  return {pos,heading:atan2(sin(heading),cos(heading))};
 }
}
