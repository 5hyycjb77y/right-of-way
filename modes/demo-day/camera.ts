import type {Yard} from "./game";
export function framing(s:Yard,seat:number,direct:boolean,low:boolean){
 const cut=(seat<0||direct)&&s.tick-s.shot.tick<106;
 const rig=s.machines[Math.max(0,seat)];
 const work=!s.stacks?{x:-9,z:-1}:s.shed?{x:-5,z:3}:{x:13,z:-7};
 const subject=cut?s.shot:direct?work:rig;
 const span=cut?(low?17:26):direct?(low?37:55):low?22:36;
 return {subject,span,cut};
}
import type {Pair} from "./rivals";
export type Lens="race"|"auto"|"amber"|"tide"|"photo"|"reel";
export const shore=(side:number,z:number)=>(side===0?1:-1)*(32+z);
export function shotFor(pair:Pair,lens:Lens,side:number,id:number,phone:boolean){
 const [a,b]=pair,latest=b.shot.tick>a.shot.tick?1:0;
 const focus=lens==="amber"?0:lens==="tide"?1:lens==="auto"?latest:side;
 const q=pair[focus],cue=q.shot;
 const cut=(lens==="auto"||lens==="amber"||lens==="tide")&&q.tick-cue.tick<106;
 if(lens==="photo")return {focus,cut:false,x:3,z:0,span:phone?52:108};
 if(lens==="reel"||cut){
  return {focus,cut:true,x:cue.x,z:shore(focus,cue.z),span:phone?22:39};
 }
 if(lens==="amber"||lens==="tide"){
  const aim=framing(q,-1,true,phone);
  return {focus,cut:false,x:aim.subject.x,z:shore(focus,aim.subject.z),span:phone?42:61};
 }
 const m=q.machines[id];
 const aim=q.stacks&&!q.shed?13:-9;
 const x=lens==="race"&&m?.id>=0?(m.x+aim)*.5:aim;
 return {focus,cut:false,x,z:0,span:phone?59:99};
}
