import {cameraPathSchema,sampleCameraPath,type CameraPath,type Point3MmTuple} from "../../../moves-answer/packages/bim-kernel/src/camera-path";
import type {PathObstacle,VehicleLayer} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

export const reelFps=30;
export const separation=180;
const duration=6,hz=60,rad=Math.PI/180;
export type MarkKind="lead"|"overtake"|"near-miss"|"blocked"|"refusal"|"gate-pass"|"item"|"pit"|"away"|"handback"|"finish"|"photo-finish"|"receipt"|"zone-close"|"foam"|"survey-hold";
export type Basis="certified"|"sampled"|"game-rule"|"not-proven";
export type Source={stream:string;ordinal:number;proofId?:string;witnessId?:string;basis:Basis};
export type Mark={tick:number;seat:number;rival?:number;kind:MarkKind;basis:Basis;source:Source;gapMm?:number;choke?:string;winner?:boolean;deltaTicks?:number};
export type Actor={seat:number;rig:string;at:Point3MmTuple;headingDeg:number;layers:readonly VehicleLayer[];speed:number;active:boolean};
export type Frame={tick:number;actors:readonly Actor[]};
export type Recorded={id:string;mode:string;nativeDigest:string;endTick:number;frames:readonly Frame[];timeline:readonly Mark[];obstacles:readonly PathObstacle[]};
type Side=-1|1;
type Lens={type:string;fov:number;along:number;side:number;height:number;minimumSeconds:number;editorNote?:string};
const lenses:Record<string,Lens>={
 witness:{type:"Witness",fov:45,along:-4400,side:6900,height:5400,minimumSeconds:2.5,editorNote:"Cutaway saved-view treatment is a later edit; this CameraPath is perspective."},
 dispatch:{type:"High Dispatch",fov:49,along:-14000,side:14500,height:17500,minimumSeconds:3},
 pass:{type:"Trackside",fov:44,along:-7600,side:7600,height:6400,minimumSeconds:2},
 hold:{type:"Over the Shoulder",fov:44,along:-7200,side:5400,height:4900,minimumSeconds:2},
 foam:{type:"Low-to-High",fov:47,along:-8000,side:9200,height:4800,minimumSeconds:3,editorNote:"Moving perspective proxy for the proposed low shot and plan drop; no orthographic data emitted."},
 finish:{type:"Flag Wide",fov:46,along:6300,side:10500,height:7900,minimumSeconds:2},
};
const weight:Record<MarkKind,number>={"photo-finish":46,blocked:43,overtake:33,lead:32,"near-miss":28,finish:26,receipt:23,handback:22,away:21,pit:20,item:16,"gate-pass":15,refusal:14,"zone-close":18,foam:22,"survey-hold":20};
const bases:Record<Basis,number>={certified:10,sampled:0,"game-rule":0,"not-proven":-3};
const code:Record<MarkKind,string>={"photo-finish":"finish",finish:"finish",blocked:"witness",overtake:"pass",lead:"pass","near-miss":"pass",receipt:"dispatch",handback:"dispatch",away:"dispatch",pit:"pass",item:"hold","gate-pass":"pass",refusal:"dispatch","zone-close":"dispatch",foam:"foam","survey-hold":"hold"};
const r=(n:number)=>Math.round(n*1000)/1000;
const pt=(x:number,y:number,z:number)=>({x:r(x),y:r(y),z:r(z)});
const between=(n:number,a:number,b:number)=>n>=a&&n<=b;
const mix=(u:number,v:number,f:number)=>u+(v-u)*f;
/** Fixed editorial weights; estimated spacing can never upgrade the event basis. */
export function drama(m:Mark,end:number){
 return weight[m.kind]+bases[m.basis]+(m.winner?15:0)+Math.round(10*m.tick/Math.max(1,end))+
  (m.gapMm===undefined?0:Math.round(8*Math.max(0,1-m.gapMm/4000)));
}
export function caption(m:Mark):string{
 const n=m.seat+1, other=m.rival===undefined?"":` / Crew ${m.rival+1}`;
 const certified=m.basis==="certified"&&m.source.basis==="certified"&&!!m.source.proofId;
 if(m.kind==="blocked")return certified?`Crew ${n} · certified Blocked · proof ${m.source.proofId!.slice(0,12)}`:`Crew ${n} · contact not proven`;
 if(m.kind==="finish"&&m.winner)return `Crew ${n} · wins on the posted result`;
 if(m.kind==="photo-finish"&&m.deltaTicks!==undefined)return `Crew ${n}${other} · photo finish · ${(m.deltaTicks/hz).toFixed(2)} s adjusted`;
 if(m.kind==="gate-pass")return certified?`Crew ${n} · certified gate pass · proof ${m.source.proofId!.slice(0,12)}`:`Crew ${n} · gate pass`;
 const verb:Record<Exclude<MarkKind,"blocked"|"gate-pass">,string>={
  lead:"takes the lead",overtake:"overtakes","near-miss":"close at the choke · sampled",
  refusal:"route held · Not proven",item:"uses an order",pit:"at the pit",away:"bot takes over",
  handback:"returns to the controls",finish:"finished","photo-finish":"photo finish · game rule",
  receipt:"banks a Dispatch receipt","zone-close":"zone closes · game rule",foam:"foam down",
  "survey-hold":"survey hold · game rule",
 };
 return `Crew ${n}${other} · ${verb[m.kind]}`;
}
/** Closed point-in-prism including sampled conservative camera padding. */
export function eyeInObstacle(p:Point3MmTuple,o:PathObstacle,padding=150):boolean{
 if(!between(p.z,o.z[0]-padding,o.z[1]+padding))return false;
 if(o.kind==="post")return Math.hypot(p.x-o.at[0],p.y-o.at[1])<=o.radius+padding;
 const x=(o.x[0]+o.x[1])/2,y=(o.y[0]+o.y[1])/2,t=rad*(o.rotDeg??0),c=Math.cos(t),s=Math.sin(t);
 return Math.abs((p.x-x)*c+(p.y-y)*s)<=(o.x[1]-o.x[0])/2+padding&&
  Math.abs(-(p.x-x)*s+(p.y-y)*c)<=(o.y[1]-o.y[0])/2+padding;
}
export function eyeInActor(p:Point3MmTuple,a:Actor,padding=150):boolean{
 const h=a.headingDeg*rad,c=Math.cos(h),s=Math.sin(h),x=p.x-a.at.x,y=p.y-a.at.y,z=p.z-a.at.z;
 const u=x*c+y*s,v=-x*s+y*c;
 return a.layers.some(l=>between(u,l.x[0]-padding,l.x[1]+padding)&&between(v,l.y[0]-padding,l.y[1]+padding)&&between(z,l.z[0]-padding,l.z[1]+padding));
}
export function sampleActors(tape:Recorded,tick:number):readonly Actor[]{
 const f=tape.frames;
 let l=0,h=f.length-1;
 while(h-l>1){const n=(h+l)>>1;if(f[n]!.tick<=tick)l=n;else h=n}
 const a=f[l]!,b=f[h]!;
 if(tick<=a.tick||b.tick<=a.tick)return a.actors;
 if(tick>=b.tick)return b.actors;
 const u=(tick-a.tick)/(b.tick-a.tick);
 return a.actors.map(p=>{
  const q=b.actors.find(x=>x.seat===p.seat);
  if(!q||q.rig!==p.rig||Math.hypot(q.at.x-p.at.x,q.at.y-p.at.y)>4000)return u<.5?p:(q??p);
  const hd=((q.headingDeg-p.headingDeg+540)%360)-180;
  return {...p,at:pt(mix(p.at.x,q.at.x,u),mix(p.at.y,q.at.y,u),mix(p.at.z,q.at.z,u)),headingDeg:p.headingDeg+hd*u};
 });
}
function offset(a:Actor,along:number,side:number,height:number){
 const h=a.headingDeg*rad,c=Math.cos(h),s=Math.sin(h);
 return pt(a.at.x+c*along-s*side,a.at.y+s*along+c*side,a.at.z+height);
}
function centre(o:PathObstacle){
 return o.kind==="post"?pt(o.at[0],o.at[1],(o.z[0]+o.z[1])/2):
  pt((o.x[0]+o.x[1])/2,(o.y[0]+o.y[1])/2,(o.z[0]+o.z[1])/2);
}
function anchor(a:Actor){return offset(a,1400,0,Math.min(2000,Math.max(900,...a.layers.map(l=>l.z[1]*.7))))}
function makePath(tape:Recorded,m:Mark,start:number,lens:Lens,side:Side,reframe:number){
 const witness=m.kind==="blocked"?tape.obstacles.find(o=>o.id===m.source.witnessId):undefined;
 const keyframes=Array.from({length:25},(_,i)=>{
  const timeSec=i/4,actors=sampleActors(tape,start+timeSec*hz),a=actors.find(x=>x.seat===m.seat);
  if(!a)throw Error("Missing actor in source tape");
  const b=m.rival===undefined?undefined:actors.find(x=>x.seat===m.rival);
  const h=lens.height+reframe*3200+(lens.type==="Low-to-High"?timeSec*1250:0);
  const eyeMm=offset(a,lens.along-reframe*1600,side*(lens.side+reframe*3600),h);
  const targetA=anchor(a),targetB=b&&anchor(b),mid=targetB&&Math.hypot(targetB.x-targetA.x,targetB.y-targetA.y)<35000;
  const targetMm=witness?centre(witness):mid?pt(mix(targetA.x,targetB!.x,.35),mix(targetA.y,targetB!.y,.35),mix(targetA.z,targetB!.z,.35)):targetA;
  return {timeSec,eyeMm,targetMm,fovDeg:lens.fov,easing:"linear" as const};
 });
 return cameraPathSchema.parse({id:`${tape.id}-${m.tick}-${m.seat}-${m.kind}`,name:lens.type,loop:false,fps:reelFps,keyframes});
}
export function auditPath(tape:Recorded,seat:number,start:number,p:CameraPath,side:Side){
 let samples=0,obstacleHits=0,actorHits=0,axisViolations=0;
 for(let i=0;i<=duration*p.fps;i++){
  const sec=i/p.fps,{eyeMm}=sampleCameraPath(p,sec),actors=sampleActors(tape,start+sec*hz);
  samples++;
  if(tape.obstacles.some(o=>eyeInObstacle(eyeMm,o)))obstacleHits++;
  if(actors.some(a=>eyeInActor(eyeMm,a)))actorHits++;
  const a=actors.find(a=>a.seat===seat);
  if(!a){axisViolations++;continue}
  const h=a.headingDeg*rad,lateral=-Math.sin(h)*(eyeMm.x-a.at.x)+Math.cos(h)*(eyeMm.y-a.at.y);
  if(lateral*side<150)axisViolations++;
 }
 return {samples,obstacleHits,actorHits,axisViolations};
}
export function direct(tape:Recorded,preferredSide:Side=1){
 if(tape.endTick<duration*hz||tape.frames.length<2)throw Error("Insufficient source coverage");
 const remaining=tape.timeline.slice();
 const selected:{moment:Mark;start:number;lens:Lens;path:CameraPath;audit:ReturnType<typeof auditPath>;reframe:number}[]=[];
 let refusedCandidates=0;
 const editorialScore=(m:Mark)=>drama(m,tape.endTick)
  -14*selected.filter(s=>s.moment.kind===m.kind).length
  -4*selected.filter(s=>s.lens.type===lenses[code[m.kind]]!.type).length;
 while(remaining.length){
  remaining.sort((a,b)=>editorialScore(b)-editorialScore(a)||a.tick-b.tick||a.seat-b.seat||a.source.ordinal-b.source.ordinal);
  const moment=remaining.shift()!;
  if(selected.some(s=>Math.abs(s.moment.tick-moment.tick)<separation))continue;
  const start=Math.max(0,Math.min(tape.endTick-duration*hz,moment.tick-96));
  const lens=lenses[code[moment.kind]]!;
  for(let reframe=0;reframe<=4;reframe++){
   const p=makePath(tape,moment,start,lens,preferredSide,reframe);
   const audit=auditPath(tape,moment.seat,start,p,preferredSide);
   if(audit.obstacleHits||audit.actorHits||audit.axisViolations)continue;
   selected.push({moment,start,lens,path:p,audit,reframe});break;
  }
  if(!selected.some(s=>s.moment===moment))refusedCandidates++;
  if(selected.length>=5)break;
 }
 selected.sort((a,b)=>a.moment.tick-b.moment.tick);
 return {format:"row/director/1",reelId:tape.id,mode:tape.mode,nativeDigest:tape.nativeDigest,status:selected.length===5?"ready":"insufficient-proven-shots",
  reelSeconds:selected.length*duration,axisSide:preferredSide,refusedCandidates,
  selection:"base drama adjusted by -14 per repeated event kind and -4 per repeated lens; higher first, then tick / seat / ordinal",
  coverage:{basis:"sampled",scope:"30fps rendered eye samples against declared static prisms and posed actor layers; same side of subject travel; not a continuous or line-of-sight proof",obstacles:tape.obstacles.length},
  shots:selected.map((s,i)=>({inSec:i*duration,outSec:(i+1)*duration,sourceStartTick:s.start,sourceEndTick:s.start+duration*hz,
   cueTick:s.moment.tick,kind:s.moment.kind,score:drama(s.moment,tape.endTick),caption:caption(s.moment),evidence:s.moment.source,
   basis:s.moment.basis,seat:s.moment.seat,rival:s.moment.rival,gapMm:s.moment.gapMm,choke:s.moment.choke,deltaTicks:s.moment.deltaTicks,
   lens:s.lens.type,minimumSeconds:s.lens.minimumSeconds,editorNote:s.lens.editorNote,reframe:s.reframe,path:s.path,audit:s.audit})),
 };
}
