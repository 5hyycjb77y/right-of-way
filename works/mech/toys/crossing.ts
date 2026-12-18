import { typicalOf, type Command, type ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import type { MoveLink } from "../../../../../moves-answer/packages/bim-lint/src/moves";
import type { Call, LogEntry, Match } from "../../spine/contract";
import { crewBoxes } from "../bodies";
import { boxPart, moved, snapshot } from "./parts";
import { obstacle, boxSight, readBox, type LiveBox } from "./solids";
import { ToyRig, type ToyContext, type ToyJoint } from "./rig";
import type { ToyVerdict } from "./movers";
import { CAR_IDS, consistBoxes, consistParts, consistProposal, railFit, trainIntersectsRoad, type RailDatum } from "./rail";

const ARM_IDS=["d13-arm-north","d13-arm-south"] as const;
const POST_IDS=["d13-post-north","d13-post-south"] as const;
const REF_TURN="bim-lint/src/moves.ts:425", REF_STRAIGHT="bim-lint/src/moves.ts:291";
const ARM_HALF_SECTION=75, ARM_HEIGHT=1600, APPROACH=6000, PIVOT_MARGIN=1000;
const ARM_RATE_MM=300; // game tuning: 300 mm per accepted TOY slot, no debt/catch-up.
export type CrossingEventName="train.depart"|"train.clear"|"crossing.down"|"crossing.up"|"crossing.refused";
export interface CrossingEvent {
  readonly type:CrossingEventName; readonly ordinal:number; readonly tick:number;
  readonly phase:string; readonly basis:"certified"|"game-rule"; readonly witnessIds:readonly string[];
  readonly reason?:string; readonly receipt?:unknown;
}
export interface CrossingHost {
  /** Must use the same allocator as D11 and every match event, not one counter per ToyRig. */
  nextOrdinal(match:Match):number;
  emit(match:Match,event:CrossingEvent):void;
  /** An empty array attests a completely native model. Unknown inventory must be unsatisfied. */
  links(match:Match):readonly MoveLink[];
}
type Phase="idle"|"lower-n"|"lower-s"|"go-east"|"go-west"|"raise-s"|"raise-n";

function armFrame(r:RailDatum,i:number) {
  const sign=i===0?1:-1, l=r.laneWidth+PIVOT_MARGIN*2;
  const x=r.crossingX-sign*l/2,y=r.y+sign*APPROACH,z=r.z+ARM_HEIGHT;
  return {sign,x,y,z,length:l,yaw:i===0?0:180};
}
export function crossingParts(r:RailDatum,levelId="yard"):Command[] {
  return [...consistParts(r,levelId),...ARM_IDS.flatMap((id,i)=>{
    const f=armFrame(r,i);
    return [boxPart(id,[r.crossingX,f.y,f.z],[f.length,ARM_HALF_SECTION*2,ARM_HALF_SECTION*2],f.yaw,levelId),
      // Set the stylised post behind the pivot with a small intentional gap; no hinge solid is claimed.
      boxPart(POST_IDS[i]!,[f.x-f.sign*300,f.y,r.z+850],[300,300,1700],0,levelId)];
  })];
}
export function seedCrossing(model:ModelState,datum:RailDatum,
  levelId=model.elements["works-yard"]?.kind==="level"?"works-yard":"yard"){
  const level=model.elements[levelId];
  if (level?.kind!=="level"||level.elevationMm!==0) throw Error("D13 requires an authored zero-grade yard level");
  return snapshot(model,crossingParts(datum,levelId));
}
// Works' withMachines already resolves the authored zero level.
function armBox(model:ModelState,r:RailDatum,i:number,angle:0|90):LiveBox {
  const id=ARM_IDS[i]!, b=readBox(model,id),f=armFrame(r,i);
  const p=model.elements[id];
  if (p?.kind!=="part" || p.typeId!==id+"-type" || typicalOf(model.elements,p)) throw Error("D13 unsupported arm identity: "+id);
  if (p.position.x!==r.crossingX || p.position.y!==f.y || p.offsetMm!==f.z || b.yaw!==f.yaw || b.centre[0]!==r.crossingX || b.centre[1]!==f.y || b.centre[2]!==f.z ||
      b.size[0]!==f.length || b.size[1]!==150 || b.size[2]!==150)
    throw Error("D13 arm frame changed: "+id);
  return angle===0?b:{...b,centre:[f.x,f.y,f.z+f.length/2],size:[150,150,f.length]};
}
/** Cardinal endpoint interpreted exactly, no pitched-box surrogate. Preserve source element identity. */
function projectArm(scene:ModelState,r:RailDatum,i:number,angle:0|90):ModelState {
  const b=armBox(scene,r,i,angle);
  if(angle===0) return scene;
  const posed=moved(scene,b.id,b.centre,b.yaw);
  const p=posed.elements[b.id];
  const t=p?.kind==="part"?posed.elements[p.typeId]:undefined;
  if(t?.kind!=="part_type") throw Error("D13 arm definition missing");
  const g=t.definition.geometry[0];
  if(g?.kind!=="box") throw Error("D13 arm is not a box");
  return {...posed,elements:{...posed.elements,[t.id]:{...t,definition:{...t.definition,geometry:[{...g,size:[...b.size] as [number,number,number]}]}}}};
}
function contact(v:ToyVerdict) {
  if (v.state==="blocked" && (v.kind==="turn"||v.kind==="straight") && "answer" in v) return v.answer.contacts.map(x=>x.obstacleId);
  return [];
}
function sensor(match:Match,r:RailDatum) {
  const half=r.laneWidth/2, depth=2300;
  return match.crews.flatMap(crew=>crewBoxes(crew).flatMap(b=>{
    if(b.kind!=="box") throw Error("D13 unsupported presence envelope");
    const x=(b.x[0]+b.x[1])/2,y=(b.y[0]+b.y[1])/2,
      dx=(b.x[1]-b.x[0])/2,dy=(b.y[1]-b.y[0])/2,a=(b.rotDeg??0)*Math.PI/180;
    if (![x,y,dx,dy,a,...b.z].every(Number.isFinite) || dx<=0 || dy<=0) throw Error("D13 invalid presence envelope");
    const c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),hx=c*dx+s*dy,hy=s*dx+c*dy;
    return Math.abs(x-r.crossingX)<=half+hx && Math.abs(y-r.y)<=depth+hy &&
      b.z[1]>=r.z && b.z[0]<=r.z+5000 ? [crew.id] : [];
  }));
}
export class RailCrossing {
  readonly rig:ToyRig;
  private phase:Phase="idle";
  private settledEast=false;
  private readonly angles:[0|90,0|90]=[90,90];
  private distance=0;
  private target=0;
  private service:"shuttle"|"through"="shuttle";
  private readonly host:CrossingHost;
  private bound?:Match;
  private call?:Call;
  private lastHold="";
  private lastOrdinal=-1;
  private fit:ReturnType<typeof railFit>;
  private lastBoxes?:LiveBox[];
  private lastModel?:ModelState;
  private readyModel=false;
  constructor(readonly datum:RailDatum,host:CrossingHost) {
    this.host=host;this.fit=railFit(datum);
    if (!this.fit.homeClear || this.fit.maxStrokeMm<=0 || datum.gauge!==1435 || datum.z!==0)
      throw Error("D13 unsupported stock game siding geometry");
    this.rig=new ToyRig({id:"d13-crossing-consist",
      ready:()=>this.phase!=="idle"&&this.readyModel,
      onModelChange:m=>{
        if(this.bound && this.bound!==m) throw Error("A D13 rig belongs to one match");
        this.bound=m;
        if (m.model!==this.lastModel) {
          this.lastModel=m.model;
          try {this.lastBoxes=this.boxes(m);this.readyModel=true;}
          catch {this.readyModel=false;this.call={basis:"game-rule",text:"Rail unavailable: changed or missing commissioned model geometry"};}
        }
        if(this.readyModel)this.publish(m);
      },
      step:(m,ctx)=>this.step(m,ctx), obstaclesFor:m=>this.obstacles(m).filter(o=>!POST_IDS.some(id=>id===o.id&&m.model.elements[id]?.kind==="part")),
      sight:(m,a,b)=>this.readyModel&&m.model===this.lastModel?boxSight(this.boxes(m),a,b):{transmittance:0},
      hud:()=>this.call?[this.call]:[]});
  }
  state(){return {phase:this.phase,settledEast:this.settledEast,offsetMm:this.distance,targetMm:this.target,angles:[...this.angles]};}
  private joint(m:Match,j:ToyJoint){
    m.mech.set(j.elementId,j as unknown as Parameters<Match["mech"]["set"]>[1]);
  }
  private publish(m:Match){
    for(const id of CAR_IDS)this.joint(m,{elementId:id,kind:"toy-slide",value:this.distance,target:this.target});
    for(let i=0;i<2;i++)this.joint(m,{elementId:ARM_IDS[i]!,kind:"toy-turn",value:this.angles[i]!,
      target:this.phase==="lower-n"||this.phase==="lower-s"||this.phase==="go-east"||this.phase==="go-west"?0:90});
  }
  boxes(m:Match):LiveBox[]{
    return [...consistBoxes(m.model,this.datum,this.distance),...ARM_IDS.map((_,i)=>armBox(m.model,this.datum,i,this.angles[i]!)),
      ...POST_IDS.map(id=>readBox(m.model,id))];
  }
  obstacles(m:Match){
    if(!this.readyModel || m.model!==this.lastModel){
      // Last-known obstruction stays occupied, and a separate *outer* uncertainty fences the commissioned spur and crossing.
      // Do not reuse stale geometry as a current exact contact witness.
      const r=this.datum,y=r.y;
      return [...(this.lastBoxes??[]).map(b=>({...obstacle(b),grade:"outer" as const})),
        {id:"d13-crossing-unresolved",kind:"box" as const,x:[r.startX,r.endX] as const,
          y:[y-APPROACH-500,y+APPROACH+500] as const,z:[r.z,r.z+20000] as const,grade:"outer" as const}];
    }
    return (this.lastBoxes??this.boxes(m)).map(obstacle);
  }
  private emit(m:Match,type:CrossingEventName,basis:"certified"|"game-rule",
    witnessIds:readonly string[]=[],reason?:string,receipt?:unknown){
    const ordinal=this.host.nextOrdinal(m);
    if(!Number.isSafeInteger(ordinal)||ordinal<=this.lastOrdinal)throw Error("D13 host event ordinal is missing or non-increasing");
    this.lastOrdinal=ordinal;
    this.host.emit(m,{type,ordinal,tick:m.tick,phase:this.phase,basis,witnessIds:[...new Set(witnessIds)],reason,receipt});
  }
  private held(m:Match,reason:string,v?:ToyVerdict) {
    const ids=v?contact(v):[],basis=ids.length?"certified":"game-rule";
    const sig=JSON.stringify([this.phase,reason,ids]);
    this.call={basis,text:"Crossing held: "+reason+(ids.length?" · "+ids.join(", "):""),
      ...(ids.length?{ref:v?.kind==="turn"?REF_TURN:REF_STRAIGHT}:{}),detail:v??reason};
    if(sig===this.lastHold)return [];
    this.lastHold=sig; this.emit(m,"crossing.refused",basis,ids,reason,v);
    return [{tick:m.tick,call:this.call}];
  }
  request(m:Match,service:"shuttle"|"through"){
    if(this.phase!=="idle"||m!==this.bound||!this.readyModel||this.lastModel!==m.model)return {accepted:false,reason:"Crossing busy or unavailable"} as const;
    if(this.settledEast)return {accepted:false,reason:"Consist at east terminal; return scheduling belongs to host"} as const;
    if(service==="through"&&this.fit.addedEastRunoutMm){
      this.held(m,"east runout short by "+this.fit.addedEastRunoutMm+" mm");
      return {accepted:false,reason:"east-runout",shortMm:this.fit.addedEastRunoutMm} as const;
    }
    this.service=service;this.target=service==="through"?this.fit.throughStrokeMm:this.fit.maxStrokeMm;
    this.phase="lower-n";this.lastHold="";this.publish(m);return {accepted:true} as const;
  }
  private step(m:Match,ctx:ToyContext):readonly LogEntry[]{
    try {
      const p=this.phase,links=this.host.links(m);
      if(!Array.isArray(links)) return this.held(m,"linked scene not attested");
      if (p==="go-east"||p==="go-west") {
        if(this.angles.some(a=>a!==0))return this.held(m,"both arms must be down");
        const wants=this.target,sense=sensor(m,this.datum);
        const next=this.distance+Math.sign(wants-this.distance)*Math.min(ARM_RATE_MM,Math.abs(wants-this.distance));
        let scene=m.model;
        for(let i=0;i<2;i++)scene=projectArm(scene,this.datum,i,this.angles[i]!);
        // Sensor occupancy triggers a full leg look-ahead; never commit a prefix.
        const spec=consistProposal(scene,this.datum,this.distance,sense.length?wants:next);
        const v=ctx.check(spec.scene,spec.move,links);
        if(v.state!=="clear")return this.held(m,v.state==="blocked"?"train path obstructed":"train path not proven",v);
        if(sense.length)return this.held(m,"presence sensor occupied ("+sense.join(", ")+")",v);
        if(this.distance===0&&p==="go-east")this.emit(m,"train.depart","certified",[],"first forward stroke clear",v);
        this.distance=next;this.lastHold="";this.call=undefined;
        if(next===wants){
          if(p==="go-east"&&this.service==="shuttle"){this.target=0;this.phase="go-west";}
          else if(trainIntersectsRoad(m.model,this.datum,next))return this.held(m,"last car has not cleared");
          else {
            this.settledEast=p==="go-east";
            this.emit(m,"train.clear","game-rule",[],"all cars are beyond the crossing",v);
            this.phase="raise-s";
          }
        }
        this.publish(m);
        this.lastBoxes=this.boxes(m);
        return [{tick:m.tick,mech:{elementId:CAR_IDS[0],value:this.distance}}];
      }
      if(p==="idle")return [];
      const raising=p==="raise-s"||p==="raise-n", i=p==="lower-n"||p==="raise-n"?0:1;
      if(raising&&trainIntersectsRoad(m.model,this.datum,this.distance))return this.held(m,"last car has not cleared");
      let scene=projectArm(m.model,this.datum,1-i,this.angles[1-i]!);
      for(const b of consistBoxes(m.model,this.datum,this.distance))scene=moved(scene,b.id,b.centre,b.yaw);
      const to=raising?90:0;
      const v=ctx.check(scene,{kind:"turn",partId:ARM_IDS[i]!,localAxis:[0,-1,0],
        localPivotMm:[-armFrame(this.datum,i).length/2,0,0],fromDeg:this.angles[i]!,toDeg:to},links);
      if(v.state!=="clear")return this.held(m,v.state==="blocked"?"arm path obstructed":"arm path not proven",v);
      this.angles[i]=to;this.lastHold="";this.call=undefined;
      if(p==="lower-s")this.emit(m,"crossing.down","certified",[],"both arms proved and down",v);
      if(p==="raise-n")this.emit(m,"crossing.up","certified",[],"both arms proved and up",v);
      this.phase=p==="lower-n"?"lower-s":p==="lower-s"?"go-east":p==="raise-s"?"raise-n":"idle";
      this.publish(m);this.lastBoxes=this.boxes(m);
      return [{tick:m.tick,mech:{elementId:ARM_IDS[i]!,value:to}}];
    } catch(e) {return this.held(m,"model or host evidence unavailable: "+String(e));}
  }
}
