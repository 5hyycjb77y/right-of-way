import type {Yard} from "./game";
export function framing(s:Yard,seat:number,direct:boolean,low:boolean){
 const cut=(seat<0||direct)&&s.tick-s.shot.tick<106;
 const rig=s.machines[Math.max(0,seat)];
 const work=!s.stacks?{x:-9,z:-1}:s.shed?{x:-5,z:3}:{x:13,z:-7};
 const subject=cut?s.shot:direct?work:rig;
 const span=cut?(low?17:26):direct?(low?37:55):low?22:36;
 return {subject,span,cut};
}
