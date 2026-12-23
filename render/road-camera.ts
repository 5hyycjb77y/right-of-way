import {computeFreeCameraPose,DEFAULT_CAMERA_LIMITS as limits,type FreeCameraState} from "./free-camera";
// The follow camera on the road. It looks into a bend, and stands a little higher once the truck is moving, so the road shows past the truck.
// It moves the picture and nothing else. The game never reads it.
/** The ordinary driving view. Any other view keeps its own framing. */
export const driving={zoom:12.8,yaw:-.12,pitch:.25};
/** Metres, radians, metres a second. bend is one over the turning radius, positive to the left. */
export type Rig={x:number;n:number;z:number;h:number;v:number;bend:number};
/** Can the truck be seen from this eye, with this many metres to spare on every side? */
export type Clear=(rig:Rig,eye:readonly [number,number,number],room:number)=>boolean;
const clamp=(v:number,most:number)=>Math.max(-most,Math.min(most,v));
export class RoadCamera{
 lean=0;rise=0;
 private turning=0;private lifting=0;private tick=-1;private following=false;
 constructor(private clear:Clear){}
 private add(cam:FreeCameraState,lean=this.lean,rise=this.rise):FreeCameraState{
  const k=Math.abs(lean)/.66,[x,y,z]=cam.pan;
  return {...cam,yaw:cam.yaw-lean,pitch:cam.pitch+.04*rise+.08*k,zoom:cam.zoom+.7*rise+1.5*k,pan:[x,y,z+.5*rise]};
 }
 private open(cam:FreeCameraState,rig:Rig,lean:number,rise:number,room:number){
  const [f,l,u]=computeFreeCameraPose(this.add(cam,lean,rise),{split:false}).eye,c=Math.cos(rig.h),s=Math.sin(rig.h);
  return this.clear(rig,[rig.x+f*c-l*s,rig.n+f*s+l*c,rig.z+u],room);
 }
 /** Forget the bend, for a new truck or a new place. */
 rest(){this.lean=this.rise=this.turning=this.lifting=0;this.tick=-1;this.following=false}
 view(cam:FreeCameraState,rig:Rig,tick:number,on=true,calm=false):FreeCameraState{
  const steps=this.tick<0?0:Math.max(0,tick-this.tick);this.tick=tick;
  if(cam.mode==="manual"){
   // A drag starts from the picture on the screen, and from then on the camera is the player's.
   if(this.following&&!cam.focus&&Math.abs(cam.yaw-driving.yaw)<.5&&Math.abs(cam.zoom-driving.zoom)<4){
    const {yaw,pitch,zoom,pan}=this.add(cam);
    Object.assign(cam,{yaw,pitch:Math.min(limits.maxPitch,pitch),zoom:Math.min(limits.maxZoom,zoom),pan});
   }
   this.rest();return cam;
  }
  const road=on&&!cam.wide&&cam.zoom===driving.zoom&&cam.yaw===driving.yaw&&cam.pitch===driving.pitch&&!cam.pan.some(Boolean);
  this.following=road;
  // With reduced motion the view keeps one height and turns a third as far, slowly.
  const most=calm?.2:.66,pace=calm?1.4:3.2,fast=calm?.16:.7;
  let lean=road?clamp(6*rig.bend,most):0;const rise=!road?0:calm?1:Math.min(1,Math.abs(rig.v)/5);
  // Give way before a wall or a bank, rather than at it.
  for(let k=0;lean&&k<4&&!this.open(cam,rig,lean,rise,1.6);k++)lean=k===3?0:lean*.6;
  if(calm&&!steps)this.rise=rise;
  // A critically damped spring, one step a tick. After a long gap it has simply arrived.
  if(steps>600){this.lean=lean;this.rise=rise;this.turning=this.lifting=0}
  else for(let i=0;i<steps;i++){
   this.turning=clamp(this.turning+(pace*pace*(lean-this.lean)-2*pace*this.turning)/60,fast);this.lean+=this.turning/60;
   this.lifting+=(pace*pace*(rise-this.rise)-2*pace*this.lifting)/60;this.rise+=this.lifting/60;
  }
  if(!road&&Math.abs(this.lean)+Math.abs(this.rise)<.0004){this.lean=this.rise=this.turning=this.lifting=0;return cam}
  // Whatever the spring says, never look at the truck through something solid.
  if(road&&Math.abs(this.lean)>.01&&!this.open(cam,rig,this.lean,this.rise,.3)&&this.open(cam,rig,0,this.rise,.3)){
   let lo=0,hi=this.lean;
   for(let i=0;i<8;i++){const mid=(lo+hi)/2;if(this.open(cam,rig,mid,this.rise,.3))lo=mid;else hi=mid}
   this.lean=lo;this.turning=0;
  }
  return this.add(cam);
 }
}
const ease=(v:number,a:number,b:number)=>{const k=Math.max(0,Math.min(1,(v-a)/(b-a)));return k*k*(3-2*k)};
/** In Station 9's bays the eye stays under the lintel and between the piers. It comes down over the last 10 m, where it used to drop at once. The eye is in scene axes. */
export function bays(x:number,n:number,eye:{x:number;y:number;z:number}){
 if(n<=26||n>=64)return;
 const near=ease(x,52,60)*(1-ease(x,86,94)),k=near*ease(n,26,36);
 if(n>36&&near===1)eye.z=Math.max(eye.z,-63.35);
 eye.y+=(Math.min(eye.y,3.65)-eye.y)*k;eye.x+=(x-eye.x)*ease(n,35,45)*.93*near;
}
type Box={kind:string;id:string;x:readonly [number,number]|number[];y:readonly [number,number]|number[];z:readonly [number,number]|number[];rotDeg?:number};
/** Sight from the truck's roof to the eye, past every solid box and over the ground. Boxes are in millimetres. */
export function sightline(boxes:readonly unknown[],ground:(x:number,n:number)=>number):Clear{
 return (rig,eye,room)=>{
  const a=[rig.x,rig.n,rig.z+2.7],d=[eye[0]-a[0],eye[1]-a[1],eye[2]-a[2]];
  if(eye[2]<ground(eye[0],eye[1])+1+room*.5)return false;
  for(const t of [.35,.6,.8])if(a[2]+d[2]*t<ground(a[0]+d[0]*t,a[1]+d[1]*t)+.3)return false;
  const reach=20+room;
  for(const o of boxes as Box[]){
   if(o.kind!=="box")continue;
   const cx=(o.x[0]+o.x[1])/2000,cy=(o.y[0]+o.y[1])/2000,w=(o.x[1]-o.x[0])/2000,h=(o.y[1]-o.y[0])/2000,far=o.rotDeg?w+h:0;
   if(Math.abs(cx-a[0])>reach+(far||w)||Math.abs(cy-a[1])>reach+(far||h))continue;
   // The shore rails and the outer fence stop a truck at any height, but they are drawn knee high.
   if(/^Chester|fence$|^north$/.test(o.id))continue;
   let ax=a[0]-cx,ay=a[1]-cy,dx=d[0],dy=d[1];
   if(o.rotDeg){const r=-o.rotDeg*Math.PI/180,c=Math.cos(r),s=Math.sin(r);[ax,ay,dx,dy]=[ax*c-ay*s,ax*s+ay*c,dx*c-dy*s,dx*s+dy*c]}
   let lo=0,hi=1;
   for(const [p,q,l,r] of [[ax,dx,-w-room,w+room],[ay,dy,-h-room,h+room],[a[2],d[2],o.z[0]/1000-room,o.z[1]/1000+room]]){
    if(Math.abs(q)<1e-9){if(p<l||p>r){lo=2;break}continue}
    const u=(l-p)/q,v=(r-p)/q;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
   }
   // A wall the truck itself is against does not count. Only one that comes between.
   if(lo<hi&&hi>.12)return false;
  }
  return true;
 };
}
