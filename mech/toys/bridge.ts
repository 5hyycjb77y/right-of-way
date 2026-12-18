// Living Yard D10: declared, synthetic game geometry only.
import type { ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call, Match } from "../../spine/contract";
import { boxPart, localMoveScene, snapshot } from "./parts";
import { boxSight, obstacle, readBox, type LiveBox } from "./solids";
import { ToyRig, type ToyJoint } from "./rig";
import type { ToyVerdict } from "./movers";

const TURN_REF = "bim-lint/src/moves.ts:425";
const LEAF = "d10-bridge-leaf";
const STEP = 6; // 15 accepted slots; wall-clock depends on bank load.
export const BRIDGE_SITE = { nearX: -22100, y: 14500 } as const;
export const bridgeParts = (nearX: number = BRIDGE_SITE.nearX, y: number = BRIDGE_SITE.y) => [
  boxPart(LEAF, [nearX + 6000, y, -150], [12000, 6200, 300]),
];
function leaf(model: ModelState): LiveBox {
  const b = readBox(model, LEAF);
  if (b.yaw !== 0 || b.centre[2] + b.size[2]/2 !== 0) throw new Error("Bridge frame or lowered grade unavailable");
  return b;
}
function pose(b: LiveBox, angle: number): LiveBox {
  const half = b.size[0]/2, [x,y,z] = b.centre;
  if (angle === 90) return { ...b, centre:[x-half,y,z+half], size:[b.size[2],b.size[1],b.size[0]] };
  const r = angle*Math.PI/180;
  return { ...b, centre:[x-half+half*Math.cos(r),y,z+half*Math.sin(r)],tilt:angle };
}
export const bridgeCrossing = (model:ModelState, vehicleWidthMm:number) => {
  const b = leaf(model), sideMarginMm = (b.size[1]-vehicleWidthMm)/2;
  return { fit: Number.isFinite(vehicleWidthMm) && vehicleWidthMm > 0 && sideMarginMm > 0, sideMarginMm, basis:"game-rule" as const };
};
const mech = (value:number,target:number):ToyJoint => ({elementId:LEAF,kind:"toy-turn",value,target});
const isGood = (x:number) => Number.isFinite(x) && x>=0 && x<=90;
const record = (m:Match, call:Call) => [{tick:m.tick,call}];
function blockedText(v:ToyVerdict) {
  if (v.kind === "turn" && "answer" in v && v.state === "blocked") return "Bridge held by "+(v.answer.contacts[0]?.obstacleId??"named contact unavailable");
  return "Bridge held: movement not proven";
}

export class LiftBridge {
  readonly rig:ToyRig;
  private value=0;
  private target=0;
  private last?:LiveBox;
  private call?:Call;
  constructor() {
    this.rig = new ToyRig({id:"d10-lift-bridge", ready:()=>this.value!==this.target,
      onModelChange:m=>{ this.sync(m); try { this.last=leaf(m.model); } catch {} this.publish(m); },
      step:(m,ctx)=>{
        this.sync(m);
        try {
          const b=leaf(m.model);
          const next=this.value+Math.sign(this.target-this.value)*Math.min(STEP,Math.abs(this.target-this.value));
          const pivotX=b.centre[0]-b.size[0]/2,pad=300;
          const local=localMoveScene(m.model,
            [pivotX-b.size[2]/2-pad,b.centre[1]-b.size[1]/2-pad,b.centre[2]-b.size[2]/2-pad],
            [pivotX+b.size[0]+b.size[2]/2+pad,b.centre[1]+b.size[1]/2+pad,b.centre[2]+b.size[0]+b.size[2]/2+pad],
            [LEAF]);
          const v=ctx.check(local,{kind:"turn",partId:LEAF,localAxis:[0,-1,0],
            localPivotMm:[-b.size[0]/2,0,0],fromDeg:this.value,
            // Check the entire departure sweep before the first visible lift step.
            toDeg:this.value===0 && this.target===90 ? 90 : next},[]);
          return this.resolve(m,next,v);
        } catch(error) {
          this.call={basis:"game-rule",text:"Bridge held: missing model evidence",detail:String(error)};
          return record(m,this.call);
        }
      },
      obstaclesFor:(m)=>this.obstacles(m),
      sight:(m,a,b)=>{this.sync(m);try{return boxSight([pose(leaf(m.model),this.value)],a,b);}catch{return {transmittance:0};}},
      hud:()=>this.call?[this.call]:[],
    });
  }
  private sync(m:Match) {
    const state=m.mech.get(LEAF);
    if(state && isGood(state.value) && isGood(state.target)){this.value=state.value;this.target=state.target;}
  }
  request(m:Match,raised:boolean) { this.sync(m);this.last=leaf(m.model);this.target=raised?90:0;this.publish(m); }
  private publish(m:Match) { m.mech.set(LEAF,mech(this.value,this.target) as unknown as Parameters<Match["mech"]["set"]>[1]); }
  angle() { return this.value; }
  crossingOpen(m:Match) { this.sync(m);leaf(m.model);return {open:this.value===0 && this.target===0,basis:"game-rule" as const}; }
  private resolve(m:Match,next:number,v:ToyVerdict) {
    const real=v.kind==="turn" && "answer" in v;
    if(real && v.state==="clear"){
      this.value=next;this.publish(m);
      this.call={basis:"certified",text:"Bridge follows proved step",ref:TURN_REF,detail:v.answer};
    } else this.call={basis:real?"certified":"game-rule",text:blockedText(v),...(real?{ref:TURN_REF}:{}),detail:v};
    return record(m,this.call);
  }
  obstacles(m:Match):PathObstacle[]{
    this.sync(m);
    let b;try{b=leaf(m.model);}catch{b=this.last;if(!b)throw Error("Missing bridge frame; no obstacle inventory");}
    if(this.value===0 && this.target===0){try{leaf(m.model);return [];}catch{}}
    const [x,y,z]=b.centre,[w,d]=b.size;
    const gate:PathObstacle={id:LEAF+":channel-game-boundary",kind:"box",x:[x-w/2-300,x+w/2],y:[y-d/2,y+d/2],z:[z,z+w],grade:"outer"};
    if(this.value===90)return [obstacle(pose(b,90)),{...gate,x:[x-w/2+b.size[2]/2+1,x+w/2]}];
    return [gate];
  }
}
export const seedBridge=(model:ModelState,nearX: number = BRIDGE_SITE.nearX,y: number = BRIDGE_SITE.y)=>snapshot(model,bridgeParts(nearX,y));
