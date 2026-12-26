// How a person gets going, stops, runs and jumps. One call is a sixtieth of a second, distances in metres.
// The jump is Mutiny's own walker (bim-kernel walk/body.ts and bim-viewer-3d game-walk.ts, pull request 2730):
// the same push, the same gravity, the same early press, the same steering in the air, the same knees.
export const mutiny={jump:3.6,gravity:9.81,early:.12,steer:5,drift:.4,knees:.8,hardest:6,settle:18};
/** This world is 1.3 km across, so people here run a little. */
export const pace={walk:2.25,run:5.6,stairs:1.32};
/** Nobody jumps down further than they can jump back up, so nobody is ever stuck in a hole. */
export const hop=.6;
const dt=1/60,toward=(rate:number)=>1-Math.exp(-dt*rate);

export class Gait{
 /** Speed over the map, and how much of a run it is, 0 to 1. */
 vx=0;vy=0;running=0;
 /** Height of the boots above what is under them, and how fast that changes. */
 lift=0;rise=0;air=false;
 /** How far the knees are bent by a landing. */
 give=0;private sink=0;
 /** What the body leans into: the push along the way it goes, and across it. */
 push=0;bank=0;
 private soon=0;
 /** Asked for a jump. A press just before landing still counts. */
 ask(){this.soon=mutiny.early}
 get speed(){return Math.hypot(this.vx,this.vy)}
 stop(){this.vx=this.vy=this.running=this.lift=this.rise=this.give=this.sink=this.push=this.bank=this.soon=0;this.air=false}
 /** The way someone wants to go, as a direction no longer than 1. `most` is the fastest this floor allows. */
 steer(wx:number,wy:number,run:boolean,most=Infinity){
  const wants=wx!==0||wy!==0,ox=this.vx,oy=this.vy;
  // Nobody finds or loses pace in the air.
  if(!this.air)this.running+=((wants&&run?1:0)-this.running)*toward(wants&&run?5:9);
  const top=Math.min(most,pace.walk+(pace.run-pace.walk)*this.running),k=toward(this.air?wants?mutiny.steer:mutiny.drift:wants?10:14);
  this.vx+=(wx*top-this.vx)*k;this.vy+=(wy*top-this.vy)*k;
  if(!wants&&!this.air&&this.speed<.06)this.vx=this.vy=0;
  const v=this.speed,ax=(this.vx-ox)/dt,ay=(this.vy-oy)/dt,fx=v>.2?this.vx/v:0,fy=v>.2?this.vy/v:0,s=toward(9);
  this.push+=((this.air?0:ax*fx+ay*fy)-this.push)*s;this.bank+=((this.air?0:ay*fx-ax*fy)-this.bank)*s;
 }
 /** Walked off an edge. */
 fall(){this.air=true;this.rise=0}
 /** Something was in the way. Only the speed that carried them anywhere is left. */
 bump(dx:number,dy:number){
  const x=dx/dt,y=dy/dt;
  if(Math.abs(x)<Math.abs(this.vx))this.vx=x;if(Math.abs(y)<Math.abs(this.vy))this.vy=y;
 }
 /** Up and down. The answer is the speed of a landing, or 0. */
 fly(){
  let hit=0;
  if(this.air){
   this.lift+=(this.rise-mutiny.gravity*dt/2)*dt;this.rise-=mutiny.gravity*dt;
   if(this.lift<=0){hit=-this.rise;this.lift=this.rise=0;this.air=false;this.sink+=mutiny.knees*Math.min(hit,mutiny.hardest)}
  }
  if(this.soon>0&&!this.air){this.soon=0;this.air=true;this.rise=mutiny.jump}
  this.soon=Math.max(0,this.soon-dt);
  // Critically damped, worked out exactly, so the knees come back without a bounce.
  const w=mutiny.settle,e=Math.exp(-w*dt),b=this.sink+w*this.give;
  this.give=(this.give+b*dt)*e;this.sink=(this.sink-w*b*dt)*e;
  if(this.give<1e-5&&Math.abs(this.sink)<1e-4)this.give=this.sink=0;
  return hit;
 }
 /** The ground under them changed height while they were off it. */
 over(from:number,to:number){this.lift=Math.max(0,this.lift+from-to)}
}
