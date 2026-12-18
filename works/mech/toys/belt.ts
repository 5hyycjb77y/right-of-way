// D14 synthetic exact box game envelopes; no gravity, roller or structural proof.
import type { Command, ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import { checkSweptPath, type VehiclePath } from "../../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Match, LogEntry, Call } from "../../spine/contract";
import { ToyRig, type ToyJoint } from "./rig";
import { boxPart, moved, type XYZ } from "./parts";
import { boxSight, readBox, obstacle, type LiveBox } from "./solids";
import type { ToyVerdict } from "./movers";
import { BATCH, publishBatchEvent, type EventPort } from "./batch";
import { shiftMm } from "../../layout";

const [BX,BY]=shiftMm("zone-batch");
const xy=(x:number,y:number):[number,number]=>[x+BX,y+BY];

export const BELT = {
  pivot:[...xy(64000,-52000),4500] as XYZ, sleeve:"d14-belt-sleeve", slide:"d14-belt-telescope",
  maxExtensionMm:4000, bayAngleDeg:180,
};
export const beltParts = (level="yard"):Command[]=>[
  boxPart("d14-belt-pedestal",[...xy(64000,-52000),2050],[1350,1350,4100],0,level),
  boxPart(BELT.sleeve,[...xy(68000,-52000),4500],[8000,1300,150],0,level),
  boxPart(BELT.slide,[...xy(68000,-52000),4500],[6000,1100,100],0,level),
];
export const beltMovingIds = [BELT.sleeve,BELT.slide] as const;
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
function frame(m:ModelState) {
  const a=readBox(m,BELT.sleeve), b=readBox(m,BELT.slide);
  if(a.yaw!==0||b.yaw!==0||!same(a.centre,b.centre)||!same(a.centre,[BELT.pivot[0]+4000,BELT.pivot[1],BELT.pivot[2]])||
    !same(a.size,[8000,1300,150])||!same(b.size,[6000,1100,100])) throw Error("Belt frame or nesting unavailable");
  return [a,b] as const;
}
function without(m:ModelState,id:string):ModelState {
  if(m.connections.some(c=>c.a.elementId===id||c.b.elementId===id)) throw Error("Belt member has authored connections");
  const els={...m.elements};
  delete els[id];
  return {...m,elements:els};
}
export class BatchBelt {
  readonly rig:ToyRig;
  private angle=0; private extension=0;
  private goalAngle=0; private goalExtension=0;
  private call?:Call;
  private last?:ToyVerdict;
  constructor(private readonly events:EventPort) {
    this.rig=new ToyRig({id:"d14-batch-belt",
      ready:()=>this.angle!==this.goalAngle||this.extension!==this.goalExtension,
      onModelChange:m=>this.sync(m),
      step:(m,ctx)=>{
        try {
          frame(m.model);
          // Retract → yaw → extend. Only the currently frozen accepted endpoint is exposed.
          if (this.angle!==this.goalAngle&&this.extension===0) {
            const next=this.angle+Math.sign(this.goalAngle-this.angle)*Math.min(10,Math.abs(this.goalAngle-this.angle));
            // In retracted pose the slide is entirely contained by the sleeve's solid game envelope.
            // Removing that child from this *proof* view cannot narrow the union of moving solids.
            const v=ctx.check(without(m.model,BELT.slide),{kind:"turn",partId:BELT.sleeve,localAxis:[0,0,1],
              localPivotMm:[-4000,0,0],fromDeg:this.angle,toDeg:next});
            return this.accept(m,v,()=>{this.angle=next;});
          }
          const target=this.angle===this.goalAngle?this.goalExtension:0;
          const next=this.extension+Math.sign(target-this.extension)*Math.min(500,Math.abs(target-this.extension));
          // The telescoping sleeve and slide are declared intentional nested guides.
          // No obstacle other than that paired guide is excluded from the stroke.
          const base=this.boxesAt(m.model,this.angle,0)[1];
          const scene=moved(without(m.model,BELT.sleeve),BELT.slide,base.centre,base.yaw);
          const v=ctx.check(scene,{kind:"straight",mode:"slide",partId:BELT.slide,localAxis:[1,0,0],
            fromMm:this.extension,toMm:next});
          return this.accept(m,v,()=>{this.extension=next;});
        } catch(err) {return this.refuse(m,"belt-model-unresolved",undefined,String(err));}
      },
      obstaclesFor:m=>this.obstacles(m.model),
      sight:(m,a,b)=>{try{return boxSight(this.boxes(m.model),a,b);}catch{return {transmittance:0};}},
      hud:()=>this.call?[this.call]:[],
    });
  }
  get angleDeg(){return this.angle;}
  get extensionMm(){return this.extension;}
  get verdict(){return this.last;}
  request(m:Match,mode:"yard"|"lane"|"feed") {
    frame(m.model);
    if (mode==="feed") {
      const h=readBox(m.model,BATCH.hopper);
      const dx=h.centre[0]-BELT.pivot[0],dy=h.centre[1]-BELT.pivot[1],extension=Math.hypot(dx,dy)-7000;
      const azimuth=((Math.atan2(dy,dx)*180/Math.PI)+360)%360;
      const drop=BELT.pivot[2]-50-(h.centre[2]+h.size[2]/2);
      if(h.yaw!==0||extension<0||extension>BELT.maxExtensionMm||drop<0||drop>200)
        throw Error("Unsupported discharge alignment");
      this.goalAngle=azimuth;
      this.goalExtension=extension;
    } else {
      this.goalAngle=mode==="lane"?BELT.bayAngleDeg:0;
      this.goalExtension=mode==="lane"?BELT.maxExtensionMm:0;
    }
    this.sync(m);
  }
  private sync(m:Match){
    const a:ToyJoint={elementId:BELT.sleeve,kind:"toy-turn",value:this.angle,target:this.goalAngle};
    const b:ToyJoint={elementId:BELT.slide,kind:"toy-slide",value:this.extension,target:this.goalExtension};
    for(const j of [a,b])m.mech.set(j.elementId,j as Parameters<Match["mech"]["set"]>[1]);
  }
  private accept(m:Match,v:ToyVerdict,apply:()=>void):LogEntry[]{
    this.last=v;
    if(v.state!=="clear"){
      let witness:string|undefined;
      if(v.state==="blocked"&&v.kind==="turn"&&v.answer.firstContactDeg){
        const at=v.answer.firstContactDeg;
        witness=v.answer.contacts.find(x=>x.loDeg<=at.hiDeg&&x.hiDeg>=at.loDeg)?.obstacleId;
      }
      if(v.state==="blocked"&&v.kind==="straight")
        witness=v.answer.contacts.find(x=>x.enterMm===v.answer.firstContactMm)?.obstacleId;
      return this.refuse(m,v.state,witness,v);
    }
    apply();
    this.sync(m);
    this.call=undefined;
    return [{tick:m.tick,mech:{elementId:v.kind==="turn"?BELT.sleeve:BELT.slide,value:v.kind==="turn"?this.angle:this.extension}}];
  }
  private refuse(m:Match,reason:string,witness?:string,verdict?:unknown):LogEntry[]{
    publishBatchEvent(this.events,m,()=>({kind:"belt.refused",reason,witness,verdict}));
    this.call={basis:witness&&reason==="blocked"?"certified":"game-rule",
      text:witness ? `Belt held by ${witness}` : `Belt held: ${reason}`,
      ref:witness?"bim-lint/src/moves.ts":undefined,detail:verdict};
    // Refusal stops until a new explicit request, not 20 repeated events per second.
    this.goalAngle=this.angle; this.goalExtension=this.extension;
    this.sync(m);
    return [{tick:m.tick,call:this.call}];
  }
  private boxesAt(m:ModelState,yaw:number,extension:number):[LiveBox,LiveBox] {
    const [a,b]=frame(m);
    const co=yaw===0?1:yaw===180?-1:Math.cos(yaw*Math.PI/180);
    const si=yaw===0||yaw===180?0:Math.sin(yaw*Math.PI/180);
    const p=(body:LiveBox,walk:number):LiveBox=>({...body,yaw,centre:[
      BELT.pivot[0]+co*(4000+walk),BELT.pivot[1]+si*(4000+walk),body.centre[2]]});
    return [p(a,0),p(b,extension)];
  }
  boxes(model:ModelState){return this.boxesAt(model,this.angle,this.extension);}
  obstacles(model:ModelState) {
    try{return this.boxes(model).map(obstacle);}
    catch {return [{id:"d14-belt-unresolved",kind:"box" as const,x:[BX+51000,BX+77000] as const,
      y:[BY-65000,BY-39000] as const,z:[0,6000] as const,grade:"outer" as const}];}
  }
  /** Named course probe; the host's normal path adds all other model and crew obstacles. */
  laneClearance(m:ModelState,path:Omit<VehiclePath,"obstacles">){
    return checkSweptPath({...path,obstacles:this.obstacles(m)});
  }
  dischargeReady(model:ModelState) {
    const h=readBox(model,BATCH.hopper), tip=this.beaconEndpoint(model);
    return { basis:"game-rule" as const,
      aligned:Math.hypot(tip[0]-h.centre[0],tip[1]-h.centre[1])<=20 &&
        tip[2]-h.centre[2]-h.size[2]/2>=100 && tip[2]-h.centre[2]-h.size[2]/2<=300,
      tip, hopperTopMm:h.centre[2]+h.size[2]/2 };
  }
  /** Position for host-owned Beacon progress. No attachment, momentum or authority inheritance. */
  beaconPoint(model:ModelState,distanceMm:number):XYZ{
    const b=this.boxes(model)[1],a=this.angle*Math.PI/180;
    const length=Math.max(8000,7000+this.extension);
    if(!Number.isFinite(distanceMm)||distanceMm<0||distanceMm>length)throw Error("Beacon outside accepted belt envelope");
    const z=this.boxes(model)[0];
    const top=distanceMm<=8000 ? z.centre[2]+z.size[2]/2 : b.centre[2]+b.size[2]/2;
    return [BELT.pivot[0]+Math.cos(a)*distanceMm,BELT.pivot[1]+Math.sin(a)*distanceMm,top];
  }
  /** Beacon placement on the exact accepted belt endpoint. Ownership remains with host. */
  beaconEndpoint(model:ModelState): XYZ {
    const b=this.boxes(model)[1],r=b.yaw*Math.PI/180;
    return [b.centre[0]+Math.cos(r)*b.size[0]/2,b.centre[1]+Math.sin(r)*b.size[0]/2,b.centre[2]+b.size[2]/2];
  }
}
