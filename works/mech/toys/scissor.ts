// An allocated platform ride is a game rule, not moving-support certification.
import type { ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import type { Call, Match } from "../../spine/contract";
import { boxPart, localScene, snapshot, type XYZ } from "./parts";
import { boxSight, obstacle, readBox, type LiveBox } from "./solids";
import { ToyRig, type ToyJoint } from "./rig";

const PLATFORM="d10-scissor-platform", LOWER="d10-scissor-gate-yard", UPPER="d10-scissor-gate-mezz";
const REF="bim-lint/src/moves.ts:291";
const TOP=3200, STEP=200;
function liftScene(model:ModelState) {
  // Derive the local proof window from the installed platform. The yard can
  // translate a district without changing the lift's 1.5 × 2.5 m workspace.
  let x=-144000,y=77750;
  try { [x,y]=readBox(model,PLATFORM).centre; } catch {}
  return localScene(model,[x-1000,y-1750,-500],[x+1000,y+1750,4000],[PLATFORM,LOWER,UPPER]);
}
export type Stop="yard"|"mezz";
export const scissorParts=(x=-144000,y=77750,levelId="works-yard")=>[
  boxPart(PLATFORM,[x,y,-100],[1500,2500,200],0,levelId),
  // Gates sit beyond the platform ends and retract out of the game collision reader.
  boxPart(LOWER,[x,y-1375,600],[1500,150,1200],0,levelId),
  boxPart(UPPER,[x,y+1375,TOP+600],[1500,150,1200],0,levelId),
];
function height(s:Stop) {return s==="yard"?0:TOP;}
function set(m:Match,id:string,kind:ToyJoint["kind"],value:number,target=value) {
  m.mech.set(id,{elementId:id,kind,value,target} as unknown as Parameters<Match["mech"]["set"]>[1]);
}
const positioned=(b:LiveBox,z:number):LiveBox => ({...b,centre:[b.centre[0],b.centre[1],b.centre[2]+z]});
export function scissorFit(model:ModelState,widthMm:number,lengthMm:number) {
  const b=readBox(model,PLATFORM);
  const marginsMm=[(b.size[0]-widthMm)/2,(b.size[1]-lengthMm)/2] as const;
  return {fit:[widthMm,lengthMm].every(n=>Number.isFinite(n)&&n>0)&&marginsMm.every(n=>n>0),marginsMm,basis:"game-rule" as const};
}
export class ScissorLift {
  readonly rig:ToyRig;
  private z=0;
  private target=0;
  private readonly gates={yard:false,mezz:false};
  private call?:Call;
  private initial=true;
  private problem?:string;
  constructor() {
    this.rig=new ToyRig({id:"d10-scissor",ready:()=>this.z!==this.target,
      onModelChange:m=>{
        liftScene(m.model);
        if(this.initial){
          this.initial=false;
          const p=m.mech.get(PLATFORM),y=m.mech.get(LOWER),u=m.mech.get(UPPER);
          if(p||y||u){
            if(!p||!y||!u||![p.value,p.target].every(n=>Number.isFinite(n)&&n>=0&&n<=TOP)||!["0","1"].includes(String(y.value))||!["0","1"].includes(String(u.value))||
              (y.value===1&&(p.value!==0||p.target!==0))||(u.value===1&&(p.value!==TOP||p.target!==TOP))) {
               this.problem="Inconsistent restored platform state"; return;
            }
            this.z=p.value;this.target=p.target;this.gates.yard=y.value===1;this.gates.mezz=u.value===1;
          }
        }
        this.publish(m);
      },
      step:(m,ctx)=>{
        if(this.gates.yard || this.gates.mezz) return this.hold(m,"Lift waits: close both gates");
        try{
          this.read(m.model);
          const next=this.z+Math.sign(this.target-this.z)*Math.min(STEP,Math.abs(this.target-this.z));
          const scene=liftScene(m.model);
          const v=ctx.check(scene,{kind:"straight",mode:"slide",partId:PLATFORM,localAxis:[0,0,1],fromMm:this.z,toMm:next},[]);
          if(v.kind==="straight" && "answer" in v) {
            if(v.state==="clear"){this.z=next;this.publish(m);}
            const hit=v.answer.contacts[0]?.obstacleId;
            this.call={basis:"certified",text:v.state==="clear"?"Lift accepted a checked step":hit?"Lift held by "+hit:"Lift held: movement not proven",ref:REF,detail:v.answer};
            return [{tick:m.tick,call:this.call}];
          }
          return this.hold(m,"Lift held: checker unavailable");
        }catch{return this.hold(m,"Lift held: platform or gates missing");}
      },
      sight:(m,a,b)=>{try{return boxSight(this.posed(m.model),a,b);}catch{return {transmittance:0};}},
      obstaclesFor:(m)=>this.posed(m.model).map(obstacle),
      hud:()=>this.call?[this.call]:[],
    });
  }
  private read(m:ModelState){
    if(this.problem)throw Error(this.problem);
    const p=readBox(m,PLATFORM), yard=readBox(m,LOWER),mezz=readBox(m,UPPER);
    if(p.yaw!==0||p.centre[2]+p.size[2]/2!==0||yard.centre[2]-yard.size[2]/2!==0||mezz.centre[2]-mezz.size[2]/2!==TOP)
      throw Error("Unsupported landing frame");
    return {p,yard,mezz};
  }
  private posed(m:ModelState){
    const b=this.read(m);
    return [positioned(b.p,this.z),...(this.gates.yard?[]:[b.yard]),...(this.gates.mezz?[]:[b.mezz])];
  }
  private hold(m:Match,text:string){this.call={basis:"game-rule",text};return [{tick:m.tick,call:this.call}];}
  private publish(m:Match){
    set(m,PLATFORM,"toy-slide",this.z,this.target);set(m,LOWER,"toy-slide",Number(this.gates.yard));set(m,UPPER,"toy-slide",Number(this.gates.mezz));
  }
  gate(m:Match,stop:Stop,open:boolean):boolean{
    this.read(m.model);
    if(open && (this.z!==height(stop)||this.z!==this.target)){this.hold(m,"Gate waits for a level, stopped platform");return false;}
    this.gates[stop]=open;this.publish(m);return true;
  }
  request(m:Match,stop:Stop):boolean{
    this.read(m.model);
    if(this.gates.yard||this.gates.mezz){this.hold(m,"Lift waits: close both gates");return false;}
    this.target=height(stop);this.publish(m);return true;
  }
  heightMm(){return this.z;}
  /** UI attachment pose only. Does not move a crew or remove it from collision checks. */
  riderPose(m:Match,localX:number,localY:number,widthMm:number,lengthMm:number) {
    const b=this.read(m.model).p, f=scissorFit(m.model,widthMm,lengthMm);
    if(!f.fit||!Number.isFinite(localX)||!Number.isFinite(localY)||Math.abs(localX)>f.marginsMm[0]||Math.abs(localY)>f.marginsMm[1])return null;
    return {position:[b.centre[0]+localX,b.centre[1]+localY,this.z] as XYZ,basis:"game-rule" as const};
  }
}
export const seedScissor=(model:ModelState,x=-144000,y=77750,levelId="works-yard")=>snapshot(model,scissorParts(x,y,levelId));
