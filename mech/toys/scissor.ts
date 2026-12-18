// Allocated platform ride is a game rule, not moving-support certification.
import type { ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import type { Call, Match } from "../../spine/contract";
import { boxPart, localMoveScene, snapshot, type XYZ } from "./parts";
import { boxSight, obstacle, readBox, type LiveBox } from "./solids";
import { ToyRig, type ToyJoint } from "./rig";

const PLATFORM="d10-scissor-platform", LOWER="d10-scissor-gate-yard", UPPER="d10-scissor-gate-mezz";
const REF="bim-lint/src/moves.ts:291";
const TOP=5200, STEP=200;
export const SCISSOR_SITE = { x: 14400, y: 15200 } as const;
export type Stop="yard"|"mezz";
export const scissorParts=(x: number=SCISSOR_SITE.x,y: number=SCISSOR_SITE.y)=>[
  boxPart(PLATFORM,[x,y,-100],[2500,1500,200]),
  boxPart(LOWER,[x+1375,y,600],[150,1500,1200]),
  boxPart(UPPER,[x-1375,y,TOP+600],[150,1500,1200]),
];
function height(s:Stop){return s==="yard"?0:TOP;}
function set(m:Match,id:string,kind:ToyJoint["kind"],value:number,target=value){
  m.mech.set(id,{elementId:id,kind,value,target} as unknown as Parameters<Match["mech"]["set"]>[1]);
}
const positioned=(b:LiveBox,z:number):LiveBox=>({...b,centre:[b.centre[0],b.centre[1],b.centre[2]+z]});
export function scissorFit(model:ModelState,widthMm:number,lengthMm:number){
  const b=readBox(model,PLATFORM),marginsMm=[(b.size[0]-lengthMm)/2,(b.size[1]-widthMm)/2] as const;
  return {fit:[widthMm,lengthMm].every(n=>Number.isFinite(n)&&n>0)&&marginsMm.every(n=>n>0),marginsMm,basis:"game-rule" as const};
}
export class ScissorLift {
  readonly rig:ToyRig;
  private z=0;
  private target=0;
  private call?:Call;
  private problem?:string;
  constructor(){
    this.rig=new ToyRig({id:"d10-scissor",ready:()=>this.z!==this.target,
      onModelChange:m=>{this.sync(m);this.publish(m);},
      step:(m,ctx)=>{
        this.sync(m);
        const gates=this.gateState(m);
        if(gates.yard||gates.mezz)return this.hold(m,"Lift waits: close both gates");
        try{
          const b=this.read(m.model),next=this.z+Math.sign(this.target-this.z)*Math.min(STEP,Math.abs(this.target-this.z));
          const pad=300,halfX=1450,halfY=b.p.size[1]/2;
          const local=localMoveScene(m.model,
            [b.p.centre[0]-halfX-pad,b.p.centre[1]-halfY-pad,-300],
            [b.p.centre[0]+halfX+pad,b.p.centre[1]+halfY+pad,TOP+300],
            [PLATFORM,LOWER,UPPER]);
          const v=ctx.check(local,{kind:"straight",mode:"slide",partId:PLATFORM,localAxis:[0,0,1],fromMm:this.z,toMm:next},[]);
          if(v.kind==="straight"&&"answer" in v){
            if(v.state==="clear"){this.z=next;this.publish(m);}
            const hit=v.answer.contacts[0]?.obstacleId;
            this.call={basis:"certified",text:v.state==="clear"?"Lift accepted a checked step":hit?"Lift held by "+hit:"Lift held: movement not proven",ref:REF,detail:v.answer};
            return [{tick:m.tick,call:this.call}];
          }
          return this.hold(m,"Lift held: checker unavailable");
        }catch{return this.hold(m,"Lift held: platform or gates missing");}
      },
      sight:(m,a,b)=>{this.sync(m);try{return boxSight(this.posed(m),a,b);}catch{return {transmittance:0};}},
      obstaclesFor:(m)=>{this.sync(m);return this.posed(m).map(obstacle);},
      hud:()=>this.call?[this.call]:[],
    });
  }
  private sync(m:Match){
    const p=m.mech.get(PLATFORM),yard=m.mech.get(LOWER),mezz=m.mech.get(UPPER);
    if(!p&&!yard&&!mezz){this.z=0;this.target=0;this.problem=undefined;return;}
    if(!p||!yard||!mezz||![p.value,p.target].every(n=>Number.isFinite(n)&&n>=0&&n<=TOP)||
      ![yard.value,mezz.value].every(n=>n===0||n===1)||
      (yard.value===1&&(p.value!==0||p.target!==0))||(mezz.value===1&&(p.value!==TOP||p.target!==TOP))) {
      this.problem="Inconsistent restored platform state";return;
    }
    this.problem=undefined;this.z=p.value;this.target=p.target;
  }
  private gateState(m:Match){return {yard:m.mech.get(LOWER)?.value===1,mezz:m.mech.get(UPPER)?.value===1};}
  private read(m:ModelState){
    if(this.problem)throw Error(this.problem);
    const p=readBox(m,PLATFORM),yard=readBox(m,LOWER),mezz=readBox(m,UPPER);
    if(p.yaw!==0||p.centre[2]+p.size[2]/2!==0||yard.centre[2]-yard.size[2]/2!==0||mezz.centre[2]-mezz.size[2]/2!==TOP)
      throw Error("Unsupported landing frame");
    return {p,yard,mezz};
  }
  private posed(m:Match){
    const b=this.read(m.model),gates=this.gateState(m);
    const platform=positioned(b.p,this.z);
    // The gate parts remain authored in the model. Their open state is a game-rule retract pose.
    // Only closed gates enter the accepted collision and sight inventory.
    return [platform,...(gates.yard?[]:[b.yard]),...(gates.mezz?[]:[b.mezz])];
  }
  private hold(m:Match,text:string){this.call={basis:"game-rule",text};return [{tick:m.tick,call:this.call}];}
  private publish(m:Match){
    const gates=this.gateState(m);
    set(m,PLATFORM,"toy-slide",this.z,this.target);
    set(m,LOWER,"toy-slide",Number(gates.yard));
    set(m,UPPER,"toy-slide",Number(gates.mezz));
  }
  gate(m:Match,stop:Stop,open:boolean):boolean{
    this.sync(m);this.read(m.model);
    if(open&&(this.z!==height(stop)||this.z!==this.target)){this.hold(m,"Gate waits for a level, stopped platform");return false;}
    set(m,stop==="yard"?LOWER:UPPER,"toy-slide",Number(open));return true;
  }
  request(m:Match,stop:Stop):boolean{
    this.sync(m);this.read(m.model);
    const gates=this.gateState(m);
    if(gates.yard||gates.mezz){this.hold(m,"Lift waits: close both gates");return false;}
    this.target=height(stop);this.publish(m);return true;
  }
  heightMm(){return this.z;}
  /** UI attachment pose only. Does not move a crew or remove it from collision checks. */
  riderPose(m:Match,localX:number,localY:number,widthMm:number,lengthMm:number){
    this.sync(m);const b=this.read(m.model).p,f=scissorFit(m.model,widthMm,lengthMm);
    if(!f.fit||!Number.isFinite(localX)||!Number.isFinite(localY)||Math.abs(localX)>f.marginsMm[0]||Math.abs(localY)>f.marginsMm[1])return null;
    return {position:[b.centre[0]+localX,b.centre[1]+localY,this.z] as XYZ,basis:"game-rule" as const};
  }
}
export const seedScissor=(model:ModelState,x: number=SCISSOR_SITE.x,y: number=SCISSOR_SITE.y)=>snapshot(model,scissorParts(x,y));
