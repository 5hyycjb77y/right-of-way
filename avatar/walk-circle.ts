import type {PathObstacle, PathSegment} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {moveSegment,poseAfter,type ChairPose,type ChairMove} from "./wheelchair";

/** Gameplay envelope, not a Mutiny certified receipt. */
export {WALK_CIRCLE_RULE} from "./walk-rule";
type Point={x:number;y:number};
type Box=Extract<PathObstacle,{kind:"box"}>;
export type WalkerBody={radius:number;z:readonly[number,number]};
const RAD=Math.PI/180, EPS=1e-7;
const clamp=(p:number,a:number,b:number)=>Math.max(a,Math.min(b,p));
const pointSegment=(p:Point,a:Point,b:Point)=>{
 const x=b.x-a.x,y=b.y-a.y,dd=x*x+y*y;
 const t=dd?clamp(((p.x-a.x)*x+(p.y-a.y)*y)/dd,0,1):0;
 return Math.hypot(p.x-(a.x+x*t),p.y-(a.y+y*t));
};
function inFrame(p:Point,o:Box){
 const x=p.x-(o.x[0]+o.x[1])/2,y=p.y-(o.y[0]+o.y[1])/2,a=(o.rotDeg??0)*RAD,c=Math.cos(a),s=Math.sin(a);
 return {x:c*x+s*y,y:-s*x+c*y};
}
function boxDistance(a:Point,b:Point,o:Box){
 const p=inFrame(a,o),q=inFrame(b,o),X=(o.x[1]-o.x[0])/2,Y=(o.y[1]-o.y[0])/2;
 let lo=0,hi=1;
 for(const [v,w,h] of [[p.x,q.x,X],[p.y,q.y,Y]] as const){
  if(v===w){if(Math.abs(v)>h){lo=1;hi=0;break}continue}
  const d=w-v,t=(-h-v)/d,u=(h-v)/d;
  lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));
 }
 if(lo<=hi)return 0;
 const endpoint=(v:Point)=>Math.hypot(Math.max(0,Math.abs(v.x)-X),Math.max(0,Math.abs(v.y)-Y));
 return Math.min(endpoint(p),endpoint(q),...[-X,X].flatMap(x=>[-Y,Y].map(y=>pointSegment({x,y},p,q))));
}
type Gap={obstacle:PathObstacle;lower:number};
function pathGap(start:ChairPose,seg:PathSegment,body:WalkerBody,obs:readonly PathObstacle[],until=1):Gap|null{
 // A chord's capsule inflated by its sagitta covers the whole exact arc,
 // including mid-arc contacts and turning around rotated boxes.
 const arc=seg.kind==="arc",n=arc?Math.max(1,Math.ceil(Math.abs(seg.deg)*until/10)):1;
 const halfAngle=arc?Math.abs(seg.deg)*until*RAD/(2*n):0;
 const sagitta=arc?2*seg.radius*Math.sin(halfAngle/2)**2:0;
 const pairs=obs.filter(o=>o.z[1]>body.z[0]&&o.z[0]<body.z[1]);
 let worst:Gap|null=null,p=start;
 for(let i=0;i<n;i++){
  const q=poseAfter(start,seg,(i+1)*until/n);
  for(const o of pairs){
   const distance=o.kind==="post"?pointSegment({x:o.at[0],y:o.at[1]},p,q)-o.radius:boxDistance(p,q,o);
   const lower=distance-body.radius-sagitta-(o.clearance??0)-EPS;
   if(!worst||lower<worst.lower)worst={obstacle:o,lower};
  }
  p=q;
 }
 return worst;
}
export type WalkCircleStep={start:ChairPose; segment:PathSegment; end:ChairPose; travelled:number;
 readonly touch: { readonly obstacle:string;readonly lower:number }|null;
 readonly state:"clear"|"blocked"; readonly assisted:boolean};
const named=(g:Gap|null)=>g?{obstacle:g.obstacle.id,lower:g.lower}:null;
const roomy=(g:Gap|null,margin:number)=>!g||g.lower>=margin;
export function moveWalkerCircle(p:ChairPose,move:ChairMove,body:WalkerBody,obstacles:readonly PathObstacle[],
 opts:{margin:number;assist?:boolean;stopShort?:boolean}):WalkCircleStep{
 const spinning=move.kind==="spin";
 const segment:PathSegment=spinning?{kind:"straight",length:0}:moveSegment(move);
 const end=spinning?{...p,headingDeg:p.headingDeg+move.deg}:poseAfter(p,segment);
 const margin=spinning?0:opts.margin,g=pathGap(p,segment,body,obstacles);
 const clean=roomy(g,margin);
 const base={start:p,segment,end:clean?end:p,travelled:clean?1:0,
  state:(clean?"clear":"blocked") as WalkCircleStep["state"],touch:named(g),assisted:false};
 if(clean||spinning)return base;
 // Keep the exact rejected proposal's obstacle on screen even when a
 // different, independently checked movement is accepted.
 const vector={x:end.x-p.x,y:end.y-p.y},len=Math.hypot(vector.x,vector.y);
 if(opts.assist&&g&&len>EPS&&len<=240&&(move.kind==="roll"?move.length>0:move.deg>0)){
  const heading=Math.atan2(vector.y,vector.x)/RAD;
  const angles=[10,-10,20,-20].map(a=>({heading:heading+a,length:len}));
  const o=g.obstacle;
  let tangent:number;
  if(o.kind==="box"){
   const d=inFrame(p,o),X=(o.x[1]-o.x[0])/2,Y=(o.y[1]-o.y[0])/2;
   tangent=(o.rotDeg??0)+(Math.abs(d.x)-X>Math.abs(d.y)-Y?90:0);
  }else tangent=Math.atan2(p.y-o.at[1],p.x-o.at[0])/RAD+90;
  for(const t of [tangent,tangent+180]){
   const length=len*Math.cos((t-heading)*RAD);
   if(length>EPS)angles.push({heading:t,length});
  }
  for(const a of angles){
   const start={...p,headingDeg:a.heading},candidate={kind:"straight" as const,length:a.length};
   if(roomy(pathGap(start,candidate,body,obstacles),margin)){
    return {...base,start,segment:candidate,end:{...poseAfter(start,candidate),headingDeg:end.headingDeg},travelled:1,assisted:true};
   }
  }
 }
 if(opts.stopShort){
  let lo=0,hi=1;
  for(let i=0;i<16;i++){const t=(lo+hi)/2;if(roomy(pathGap(p,segment,body,obstacles,t),margin))lo=t;else hi=t}
  if(lo>0)return {...base,segment:segment.kind==="arc"?{...segment,deg:segment.deg*lo}:{kind:"straight",length:segment.kind==="straight"?segment.length*lo:0},end:poseAfter(p,segment,lo),travelled:lo};
 }
 return base;
}
