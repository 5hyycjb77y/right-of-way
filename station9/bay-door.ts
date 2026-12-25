// The folding doors Station 9's Mutiny model carries on its five bays: four leaves moved by one number, q.
// q 0 is shut, q 1 is folded flat against the jambs. The leaves fold into the bay. World mm, x east, y north.
// The sizes are the model's own stand-ins. Station 9's drawings give no mechanism, and the 7 s travel is ours.
import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import part from "./bay-door.json";
import doors from "./doors.json";

type Box=Extract<PathObstacle,{kind:"box"}>;
export type XY=readonly [number,number];
const W=part.opening_width,H=part.leaf_height,t=part.leaf_thickness,L=(W-part.seal_gap)/4,limit=part.fold_limit*Math.PI/180;
export const leafWidth=L,openingWidth=W,wallLine=part.wall_line;
/** Ticks for a full travel at 60 Hz, and how close a leaf may come to anything before it holds. The truck's own buffer is 60 mm, so a held door never pins one. */
export const travelTicks=420,keepOff=150,touch=60;
/** Side room asked for when a door opens only as far as a truck needs. */
export const sideRoom=300;
/** How far off a truck heading square at a door has it start. A quick one starts it sooner, since a full travel takes 7 s. */
export const early=30000;
export const marks=doors.map(d=>d.mark);
export const jamb=(i:number)=>Math.round(doors[i].x*1000)-W/2;
export const foldAngle=(q:number)=>q*limit;
/** Clear width between the leaves as the model's part states it, which leaves out the 3 mm centre seal. */
export const clearWidth=(q:number)=>Math.max(0,W-part.seal_gap-2*reachIn(q));
/** How far one side's leaves stand into the opening. */
export function reachIn(q:number){const a=foldAngle(q);return 2*L*Math.cos(a)+t*Math.sin(a)}

/** Each leaf's four plan corners, in the order the Mutiny part draws them. */
export function leaves(i:number,q:number){
 const a=foldAngle(q),c=Math.cos(a),s=Math.sin(a),x0=jamb(i),y0=wallLine;
 const at=(u:number,v:number):XY=>[x0+u,y0+v],east=(u:number,v:number)=>at(W-u,v);
 return [
  {name:"west jamb leaf",turn:a,corners:[at(0,0),at(L*c,L*s),at(L*c-t*s,L*s+t*c),at(-t*s,t*c)]},
  {name:"west fold leaf",turn:-a,corners:[at(L*c,L*s),at(2*L*c,0),at(2*L*c+t*s,t*c),at(L*c+t*s,L*s+t*c)]},
  {name:"east jamb leaf",turn:-a,corners:[east(-t*s,t*c),east(L*c-t*s,L*s+t*c),east(L*c,L*s),east(0,0)]},
  {name:"east fold leaf",turn:a,corners:[east(L*c+t*s,L*s+t*c),east(2*L*c+t*s,t*c),east(2*L*c,0),east(L*c,L*s)]},
 ];
}
/** The leaves as Moves obstacles: turned boxes, exact in plan. */
export function leafBoxes(i:number,q:number):Box[]{
 return leaves(i,q).map(({name,turn,corners})=>{
  const x=corners.reduce((n,p)=>n+p[0],0)/4,y=corners.reduce((n,p)=>n+p[1],0)/4;
  return {kind:"box",id:marks[i]+" / "+name,x:[x-L/2,x+L/2],y:[y-t/2,y+t/2],z:[0,H],rotDeg:turn*180/Math.PI};
 });
}

/** v only needs the right sign when a stopped driver has just asked to move. id is who the door says it is for. */
export type Rig={boxes:readonly PathObstacle[];h:number;v:number;steer:number;going:boolean;id?:string};
export function plan(o:PathObstacle):XY[]{
 if(o.kind==="post")return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[o.at[0]+a*o.radius,o.at[1]+b*o.radius] as const);
 const x=(o.x[0]+o.x[1])/2,y=(o.y[0]+o.y[1])/2,w=(o.x[1]-o.x[0])/2,d=(o.y[1]-o.y[0])/2,r=(o.rotDeg??0)*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
 return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>[x+u*c-v*s,y+u*s+v*c] as const);
}
/** Least q that lets a straight pass spanning [a,b] through the opening, or null if even a folded door is too tight.
 * One side stands 2L·cos θ + t·sin θ into the opening. That is R·cos(θ − φ), so the angle has an exact answer. */
export function foldFor(i:number,a:number,b:number):number|null{
 const room=Math.min(a-jamb(i),jamb(i)+W-b),R=Math.hypot(2*L,t),phi=Math.atan2(t,2*L);
 if(!(b>=a)||!(room>=t))return null;
 // Early in the fold the leading corner swings out before it draws back. Anything past that lobe needs the far root.
 return room>=R?0:Math.min(1,(phi+Math.acos(room/R))/limit);
}
/** Plan span of a rig driven straight on through a door's whole swing. Null when it isn't heading through square enough for a straight answer. */
export function passSpan(rig:Pick<Rig,"boxes"|"h">):XY|null{
 const s=Math.sin(rig.h),c=Math.cos(rig.h);
 if(Math.abs(s)<.98)return null;
 let a=Infinity,b=-Infinity;
 for(const o of rig.boxes)if(o.z[0]<H)for(const [x,y] of plan(o))for(const line of [wallLine,wallLine+L+t]){const at=x+(line-y)*c/s;a=Math.min(a,at);b=Math.max(b,at)}
 return a<=b?[a,b]:null;
}
/** Room between two convex plans along the best separating side: never more than the true distance, and below nothing when they overlap. */
export function between(a:readonly XY[],b:readonly XY[]){
 let best=-Infinity;
 for(const shape of [a,b])for(let k=0;k<shape.length;k++){
  const p=shape[k],q=shape[(k+1)%shape.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]);if(!l)continue;
  const nx=(p[1]-q[1])/l,ny=(q[0]-p[0])/l;let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
  for(const [x,y] of a){const v=x*nx+y*ny;if(v<a0)a0=v;if(v>a1)a1=v}
  for(const [x,y] of b){const v=x*nx+y*ny;if(v<b0)b0=v;if(v>b1)b1=v}
  best=Math.max(best,a0-b1,b0-a1);
 }
 return best;
}
/** [least x, most x, least y, most y] of some points. */
export function bounds(pts:readonly XY[]){
 const b=[Infinity,-Infinity,Infinity,-Infinity];
 for(const [x,y] of pts){if(x<b[0])b[0]=x;if(x>b[1])b[1]=x;if(y<b[2])b[2]=y;if(y>b[3])b[3]=y}
 return b;
}
/** Distance from a point to a convex plan. 0 inside it. */
export function toPlan([x,y]:XY,shape:readonly XY[]){
 let best=Infinity,side=0,inside=true;
 shape.forEach(([a,b],k)=>{
  const [c,d]=shape[(k+1)%shape.length],u=c-a,v=d-b,w=u*(y-b)-v*(x-a),l=u*u+v*v,t=l?Math.max(0,Math.min(1,((x-a)*u+(y-b)*v)/l)):0;
  if(w){if(side*w<0)inside=false;side||=w}
  best=Math.min(best,Math.hypot(x-a-t*u,y-b-t*v));
 });
 return inside?0:best;
}
/** The true distance between two convex plans, or how far they overlap, below nothing. */
export function room(a:readonly XY[],b:readonly XY[]){
 const s=between(a,b);
 return s<=0?s:Math.min(...a.map(p=>toPlan(p,b)),...b.map(p=>toPlan(p,a)));
}
/** Are they nearer than this? Settles most pairs without the full distance. */
export const nearer=(a:readonly XY[],b:readonly XY[],gap:number)=>between(a,b)<gap&&room(a,b)<gap;
/** Largest distance any leaf corner travels when q changes by dq. */
export const swing=(dq:number)=>Math.hypot(2*L,t)*Math.abs(dq)*limit;
/** What stands within `gap` of the leaves anywhere between two folds. */
export function inTheWay(i:number,from:number,to:number,things:readonly PathObstacle[],gap=keepOff){
 // Between the two ends no corner strays further than the whole swing, so widening by it covers the motion.
 const near=gap+swing(to-from),shapes=leaves(i,to).map(l=>l.corners);
 // A truck stops 60 mm short of a leaf and a person walks right up to one, which is nearer than a leaf may come to them. A leaf drawing back may still move, a tick at a time.
 const back=to!==from&&swing(to-from)<touch/2?leaves(i,from).map(l=>l.corners):null;
 const x0=jamb(i)-t-near,x1=jamb(i)+W+t+near,y0=wallLine-near,y1=wallLine+L+t+near;
 return things.find(o=>{
  if(o.z[0]>=H)return false;
  const p=plan(o),b=bounds(p);
  if(b[0]>x1||b[1]<x0||b[2]>y1||b[3]<y0)return false;
  return shapes.some((l,k)=>{if(between(l,p)>near)return false;const now=room(l,p);return now<=near&&!(back&&now>=room(back[k],p)-1e-6)});
 });
}

export type Hold="auto"|"open"|"shut";
/** by is the id of whoever the door last opened for. */
export type Door={q:number;target:number;hold:Hold;linger:number;held:string|null;by:string|null};
export type DoorSave={q:number;hold:Hold;target?:number;linger?:number;by?:string|null}[];
/** Someone or something that needs door i open to q. */
export type Call={i:number;q:number;id:string};
/** What a door sees of a truck: its bounds, and the span it would sweep straight on. */
const view=(r:Rig)=>[bounds(r.boxes.filter(o=>o.z[0]<H).flatMap(plan)),passSpan(r)] as const;
export class BayDoors{
 readonly doors:Door[]=marks.map(()=>({q:0,target:0,hold:"auto",linger:0,held:null,by:null}));
 command(i:number,hold:Hold){this.doors[i].hold=hold}
 /** Move every door one tick. Rigs are the trucks. Others are people and anything else a leaf must not touch. */
 step(rigs:readonly Rig[],others:readonly PathObstacle[]=[],calls:readonly Call[]=[]){
  const things=[...rigs.flatMap(r=>r.boxes),...others];
  const looks=rigs.map(view);
  this.doors.forEach((d,i)=>{
   const asks=[...rigs.map((r,k)=>({q:this.need(i,r,looks[k]),id:r.id??null})),...calls.filter(c=>c.i===i)];
   const most=asks.reduce((a,b)=>b.q>a.q?b:a,{q:0,id:null as string|null}),want=d.hold==="open"?1:d.hold==="shut"?0:most.q;
   if(want>0&&most.q>0&&(!d.linger||most.q>=d.target))d.by=most.id;
   if(d.hold!=="auto"){d.target=want;d.linger=0}
   else if(want>0){d.target=d.linger?Math.max(d.target,want):Math.max(d.q,want);d.linger=240}
   // It finishes opening before the wait starts, so letting go of the pedal doesn't turn it round.
   else if(d.linger>0){if(d.q>=d.target||d.held!==null)d.linger--}
   else d.target=0;
   if(d.q===d.target){d.held=null;return}
   const next=Math.abs(d.target-d.q)<=1/travelTicks?d.target:d.q+Math.sign(d.target-d.q)/travelTicks;
   const hit=inTheWay(i,d.q,next,things);
   d.held=hit?hit.id:null;if(!hit)d.q=next;
  });
 }
 /** How far door i should be open for the trucks near it. 0 means nobody needs it. */
 wanted(i:number,rigs:readonly Rig[]){return Math.max(0,...rigs.map(r=>this.need(i,r)))}
 /** The same for one truck. It asks for its own width and no more: all the way only when it stands at an angle, or too far to one side. */
 need(i:number,r:Rig,[[west,east,lo,hi],span]=view(r)):number{
  if(!(west<=east))return 0;
  const mid=jamb(i)+W/2;
  const exact=()=>span?foldFor(i,span[0]-sideRoom,span[1]+sideRoom)??1:1;
  if(lo<wallLine+L+t+keepOff&&hi>wallLine-keepOff&&east>jamb(i)&&west<jamb(i)+W)return exact();
  if(!r.going)return 0;
  const north=Math.sin(r.h)*(r.v<0?-1:1),outside=hi<=wallLine,gap=outside?wallLine-hi:lo-wallLine;
  // A stopped truck may leave either way. A moving one only counts when it is coming.
  if(r.v&&(outside?north<=0:north>=0)||gap>Math.max(early,Math.abs(r.v)*8.5))return 0;
  // Someone swinging in off the road ends up nearer to where the truck is now than to where it points, so a turning truck is met there.
  const here=(west+east)/2,turning=Math.abs(Math.cos(r.h))>.05;
  // Close in at a slant, the leading corner says which door. Heading along the front asks for none.
  const tip=()=>r.boxes.filter(o=>o.z[0]<H).flatMap(plan).reduce((a,b)=>(outside?b[1]>a[1]:b[1]<a[1])?b:a)[0];
  if(!span)return gap<12000?+(Math.abs(Math.sin(r.h))>.4&&Math.abs((gap<3000?tip():here)-mid)<W):+(outside&&Math.abs(Math.sin(r.h))>.86&&Math.abs(here-mid)<=W/2);
  const ahead=(span[0]+span[1])/2,at=turning&&gap>6000?(ahead+here)/2:ahead;
  if(Math.abs(at-mid)>W/2)return 0;
  // Still lining up, a good way off: start with the least it can need, and learn the rest as it comes.
  if((r.steer||turning)&&gap>6000)return foldFor(i,mid-(span[1]-span[0])/2-sideRoom,mid+(span[1]-span[0])/2+sideRoom)??1;
  return exact();
 }
 boxes(){return this.doors.flatMap((d,i)=>leafBoxes(i,d.q))}
 save():DoorSave{return this.doors.map(({q,hold,target,linger,by})=>({q,hold,target,linger,by}))}
 restore(s?:DoorSave){
  const part=(v:unknown)=>typeof v==="number"&&v>=0&&v<=1;
  this.doors.forEach((d,i)=>{
   const o=s?.[i],q=part(o?.q)?o!.q:0;
   Object.assign(d,{q,target:part(o?.target)?o!.target:q,hold:o?.hold==="open"||o?.hold==="shut"?o.hold:"auto",
    linger:Number.isInteger(o?.linger)&&o!.linger!>=0&&o!.linger!<=240?o!.linger:0,held:null,by:typeof o?.by==="string"?o.by:null});
  });
 }
}
