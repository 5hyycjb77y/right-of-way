// Living Yard D10: declared, synthetic game geometry only.
import type { ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import type { PathObstacle } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call, Match } from "../../spine/contract";
import { boxPart, localScene, snapshot, type XYZ } from "./parts";
import { boxSight, obstacle, readBox, type LiveBox } from "./solids";
import { ToyRig, type ToyJoint } from "./rig";
import type { ToyVerdict } from "./movers";

const TURN_REF = "bim-lint/src/moves.ts:425";
const LEAF = "d10-bridge-leaf";
const bridgeScene=(model:ModelState)=>localScene(model,[-16500,4390,-1000],[5000,15610,21000],[LEAF]);
const STEP = 6; // 15 accepted slots; wall-clock depends on bank load.
export const bridgeParts = (hingeX = -16000, y = 10000, levelId = "works-yard") => [
  boxPart(LEAF, [hingeX + 10000, y, -150], [20000, 11200, 300], 0, levelId),
];
function leaf(model: ModelState): LiveBox {
  const b = readBox(model, LEAF);
  if (b.yaw !== 0 || b.centre[2] + b.size[2]/2 !== 0) throw Error("Bridge frame or lowered grade unavailable");
  return b;
}
function pose(b: LiveBox, angle: number): LiveBox {
  const half = b.size[0]/2, halfH=b.size[2]/2;
  const [x,y,z] = b.centre, pivotX=x-half, pivotZ=z+halfH;
  // Avoid trig padding at the two exact cardinal poses.
  if (angle === 90) return { ...b, centre:[pivotX+halfH,y,pivotZ+half], size:[b.size[2],b.size[1],b.size[0]] };
  const r=angle*Math.PI/180;
  return {...b,centre:[pivotX+half*Math.cos(r)+halfH*Math.sin(r),y,pivotZ+half*Math.sin(r)-halfH*Math.cos(r)],tilt:angle};
}
export const bridgeCrossing = (model:ModelState, vehicleWidthMm:number) => {
  const b = leaf(model);
  const sideMarginMm=(b.size[1]-vehicleWidthMm)/2;
  return {fit: Number.isFinite(vehicleWidthMm) && vehicleWidthMm > 0 && sideMarginMm > 0, sideMarginMm, basis:"game-rule" as const};
};
const mech = (value:number,target:number):ToyJoint => ({elementId:LEAF,kind:"toy-turn",value,target});
const isGood = (x:number) => Number.isFinite(x) && x>=0 && x<=90;
const record = (m: Match, call: Call) => [{tick:m.tick,call}];
function blockedText(v:ToyVerdict) {
  if(v.kind==="turn" && "answer" in v && v.state==="blocked")
    return "Bridge held by "+(v.answer.contacts[0]?.obstacleId??"named contact unavailable");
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
      onModelChange:(m)=>{
        if(!this.last){
          const old=m.mech.get(LEAF);
          if(old && isGood(old.value) && isGood(old.target)) {this.value=old.value;this.target=old.target;}
        }
        try {this.last=leaf(m.model);} catch {} // retain last known fault-zone frame for hold
        bridgeScene(m.model);
        this.publish(m);
      },
      step:(m,ctx)=>{
        try {
          const b=leaf(m.model);
          const next=this.value+Math.sign(this.target-this.value)*Math.min(STEP,Math.abs(this.target-this.value));
          const scene=bridgeScene(m.model);
          const v=ctx.check(scene,{kind:"turn",partId:LEAF,localAxis:[0,-1,0],
            localPivotMm:[-b.size[0]/2,0,b.size[2]/2],fromDeg:this.value,
            // Before lifting off the stops, prove the entire rising sweep against current crews.
            // A raised vehicle belly can clear a tiny first step but not the departure.
            toDeg:this.value===0 && this.target===90 ? 90 : next},[]);
          return this.resolve(m,next,v);
        } catch (error) {
          this.call={basis:"game-rule",text:"Bridge held: missing model evidence",detail:String(error)};
          return record(m,this.call);
        }
      },
      obstaclesFor:(m)=>this.obstacles(m),
      sight:(m,a,b)=>{try{return boxSight([pose(leaf(m.model),this.value)],a,b);}catch{return {transmittance:0};}},
      hud:()=>this.call?[this.call]:[],
    });
  }
  request(m:Match,raised:boolean) {
    // Refuse request outside the scheduled model-deck envelope.
    this.last=leaf(m.model);
    this.target=raised?90:0;
    this.publish(m);
  }
  private publish(m:Match) {m.mech.set(LEAF,mech(this.value,this.target) as unknown as Parameters<Match["mech"]["set"]>[1]);}
  angle() {return this.value;}
  crossingOpen(m:Match) {
    leaf(m.model);
    return {open:this.value===0 && this.target===0,basis:"game-rule" as const};
  }
  private resolve(m:Match,next:number,v:ToyVerdict) {
    const real=v.kind==="turn" && "answer" in v;
    if(real && v.state==="clear"){
      this.value=next;this.publish(m);
      this.call={basis:"certified",text:"Bridge follows proved step",ref:TURN_REF,detail:v.answer};
    } else this.call={basis:real?"certified":"game-rule",text:blockedText(v),...(real?{ref:TURN_REF}:{}),detail:v};
    return record(m,this.call);
  }
  obstacles(m:Match):PathObstacle[]{
    let b; try{b=leaf(m.model);}catch{b=this.last;if(!b)throw Error("Missing bridge frame; no obstacle inventory");}
    if(this.value===0 && this.target===0) {
      try{leaf(m.model);return [];}catch{}
    }
    const [x,y,z]=b.centre,[w,d]=b.size;
    const gate:PathObstacle={id:LEAF+":channel-game-boundary",kind:"box",x:[x-w/2-300,x+w/2],y:[y-d/2,y+d/2],z:[z,z+w],grade:"outer"};
    if(this.value===90) return [obstacle(pose(b,90)),{...gate,x:[x-w/2+b.size[2]/2+1,x+w/2]}];
    return [gate];
  }
}
export const seedBridge=(model:ModelState,hingeX=-16000,y=10000,levelId="works-yard")=>snapshot(model,bridgeParts(hingeX,y,levelId));
