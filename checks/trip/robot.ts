// A robot driver for finding tapes. It looks at the truck and a line on the ground and picks keys, ten times a second.
// It only ever presses W, S, A and D. The game knows nothing about it.
import type {session,Step} from "./session";
import {nextRack} from "../../spine/referee";
import {handling} from "../../shared-driving/pace";
type S=ReturnType<typeof session>;
export type XY=readonly [number,number];
export const HOLD=6;
export function dense(path:readonly XY[],gap=.5):XY[]{
 const out:XY[]=[];
 for(let i=1;i<path.length;i++){
  const [x,y]=path[i-1],[a,b]=path[i],n=Math.max(1,Math.ceil(Math.hypot(a-x,b-y)/gap));
  for(let k=0;k<n;k++)out.push([x+(a-x)*k/n,y+(b-y)*k/n]);
 }
 out.push(path.at(-1)!);return out;
}
/** Round every corner of a polyline with a circular arc, as a driver would. */
export function rounded(path:readonly XY[],r:number):XY[]{
 const out:XY[]=[path[0]];
 for(let i=1;i<path.length-1;i++){
  const [ax,ay]=path[i-1],[bx,by]=path[i],[cx,cy]=path[i+1];
  const u=Math.hypot(bx-ax,by-ay),v=Math.hypot(cx-bx,cy-by),dx=(bx-ax)/u,dy=(by-ay)/u,ex=(cx-bx)/v,ey=(cy-by)/v;
  const turn=Math.atan2(dx*ey-dy*ex,dx*ex+dy*ey);
  if(Math.abs(turn)<.05){out.push([bx,by]);continue}
  const cut=Math.min(r*Math.tan(Math.abs(turn)/2),u*.5,v*.5),R=cut/Math.tan(Math.abs(turn)/2),side=Math.sign(turn);
  const sx=bx-dx*cut,sy=by-dy*cut,ox=sx-dy*R*side,oy=sy+dx*R*side,n=Math.max(2,Math.ceil(Math.abs(turn)*R/.6));
  for(let k=0;k<=n;k++){const a=turn*k/n,c=Math.cos(a),s=Math.sin(a);out.push([ox+(sx-ox)*c-(sy-oy)*s,oy+(sx-ox)*s+(sy-oy)*c])}
 }
 out.push(path.at(-1)!);return out;
}
export function arc(x:number,y:number,r:number,from:number,to:number):XY[]{
 const n=Math.ceil(Math.abs(to-from)*r/.6);
 return Array.from({length:n+1},(_,i)=>{const a=from+(to-from)*i/n;return [x+r*Math.cos(a),y+r*Math.sin(a)] as const});
}
/** Follow a line, forwards or in reverse, and stop at its end (or roll on through it). Returns the keys pressed. */
export function follow(s:S,line:readonly XY[],o:{back?:boolean;stop?:boolean;top?:number;look?:number;limit?:number;near?:number;each?:()=>void}={}):Step[]{
 const dir=o.back?-1:1,top=(o.top??99)*1000,look=o.look??7,pts=dense(line),tape:Step[]=[],c=s.unit.c,L=c.def.wheelbase,max=c.def.maxSpeed*handling.speedScale;
 const run=[0];for(let i=1;i<pts.length;i++)run.push(run[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
 // Turning speed the rack can hold: slow for a tight piece of line ahead.
 const bend=pts.map((_,i)=>{if(!i||i===pts.length-1)return 0;const a=pts[Math.max(0,i-6)],b=pts[i],d=pts[Math.min(pts.length-1,i+6)];
  const u=Math.atan2(b[1]-a[1],b[0]-a[0]),v=Math.atan2(d[1]-b[1],d[0]-b[0]),t=Math.abs(Math.atan2(Math.sin(v-u),Math.cos(v-u)));
  return t/Math.max(.1,Math.hypot(b[0]-a[0],b[1]-a[1]))});
 let at=0;
 function push(gas:number,turn:number,n:number){
  const e=tape.at(-1);
  if(e&&e[1]===gas&&e[2]===turn)e[0]+=n;else tape.push([n,gas,turn]);
  for(let i=0;i<n;i++){s.step(gas,turn);o.each?.()}
 }
 const limit=o.limit??20000;let used=0;
 for(;;){
  if(used>limit)throw Error("Robot lost "+JSON.stringify({pose:s.pose(),at,left:run.at(-1)!-run[at],notice:s.unit.notice}));
  const x=c.pose.x/1000,y=c.pose.y/1000;
  const far=(i:number)=>Math.hypot(pts[i][0]-x,pts[i][1]-y);
  let best=at;for(let i=at;i<Math.min(pts.length,at+60);i++)if(far(i)<far(best))best=i;
  at=best;
  const last=pts.at(-1)!,prev=pts.at(-2)!,ux=last[0]-prev[0],uy=last[1]-prev[1],ul=Math.hypot(ux,uy);
  const left=at>pts.length-24?((last[0]-x)*ux+(last[1]-y)*uy)/ul:run.at(-1)!-run[at];
  if(o.stop!==false){if(c.v===0&&left<(o.near??.6))return tape}else if(left<1)return tape;
  // Speed the road ahead allows.
  let aim=top;
  for(let i=at;i<pts.length&&run[i]-run[at]<14;i++){
   const k=bend[i];if(k<.03)continue;
   const corner=Math.min(max,1000*Math.sqrt(3.2/k)),d=Math.max(0,run[i]-run[at]-1);
   aim=Math.min(aim,Math.sqrt(corner**2+2*4500*d*1000));
  }
  const v=Math.abs(c.v),brake=c.def.accel*handling.brake*handling.brakeScale;
  let gas=v<aim-200?dir:0;
  if(o.stop!==false&&left*1000<=v*v/(2*brake)+v*(HOLD+1)/60+20)gas=0;
  if(o.stop!==false&&v===0&&left>0&&left<2)gas=dir;
  let turn=0,score=Infinity;
  for(const key of [0,1,-1]){
   let px=x,py=y,h=c.pose.h*Math.PI/180,st=c.steer,sp=c.v;
   for(let i=0;i<HOLD+5;i++){
    const g=i<HOLD?gas:gas,k=i<HOLD?key:0,want=g*max*(g<0?handling.reverse:1);
    sp+=Math.max(-1,Math.min(1,(want-sp)/((sp*g<=0?brake:c.def.accel*handling.accelScale)/60)))*((sp*g<=0?brake:c.def.accel*handling.accelScale)/60);
    st=nextRack(st,k,c.def.maxSteerDeg,sp/max);
    h+=sp/60/L*Math.tan(st*Math.PI/180);px+=sp/60000*Math.cos(h);py+=sp/60000*Math.sin(h);
   }
   let j=at;while(j<pts.length-1&&run[j]-run[at]<look*(o.back?.8:1)*Math.max(.55,Math.min(1,v/7000))+Math.abs(sp)/8000)j++;
   let [tx,ty]=pts[j];
   if(j===pts.length-1){const more=Math.max(0,look-(run[j]-run[at]));tx+=ux/ul*more;ty+=uy/ul*more}
   const e=Math.atan2(ty-py,tx-px)-h-(o.back?Math.PI:0),err=Math.abs(Math.atan2(Math.sin(e),Math.cos(e)))+(key?.004:0);
   if(err<score-1e-9){score=err;turn=key}
  }
  push(gas,turn,HOLD);used+=HOLD;
 }
}
export function rest(s:S,n:number):Step{for(let i=0;i<n;i++)s.step();return [n,0,0]}
