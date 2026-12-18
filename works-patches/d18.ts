// Synthetic Right of Way transfer; W2B/R2 dimensions pending R15. No field use.
import type {Command,ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {withModelPacks} from "../../../moves-answer/packages/bim-kernel/src/packs";
import type {MoveLink} from "../../../moves-answer/packages/bim-lint/src/moves";
import type {Match,Call,LogEntry} from "../works/spine/contract";
import type {Match as HostMatch,CrewState,Input} from "../spine/contract";
import {Button} from "../spine/contract";
import {MACHINE_SPECS,resolveParts,toVehicle,type MachinePart,type MachineSpec} from "../works/machines/r2-spec";
import {boxPart,localScene,moved,snapshot,withMachines,type XYZ} from "../works/mech/toys/parts";
import {boxSight,readBox,obstacle,type LiveBox} from "../works/mech/toys/solids";
import {ToyRig,staticProof,type ToyContext} from "../works/mech/toys/rig";
import {dispatchToyMove,type ToyVerdict,type ToyStraightMove} from "../works/mech/toys/movers";
import {crewBoxes} from "../works/mech/bodies";
import type {RailCrossing} from "../works/mech/toys/crossing";
import {asWorksMatch} from "./yard-delivery";

export const D18_ID="d18-transfer";
export const SIZE_BASIS="Sourced RS46 chassis/spreader and flatbed envelope; game-rule container, mount and dunnage";
export const D18_DIMENSIONS=Object.freeze({
  reach:{lengthMm:8360,widthMm:4200,wheelbaseMm:6200,stowedHeightMm:4700,spreader20FtMm:6100,spreader40FtMm:12200,
    source:"Hyster RS46 Series ReachStacker Product Technical Guide; accessed 2026-12-18"},
  flatbed:{lengthMm:8540,widthMm:2400,heightMm:2475,wheelbaseMm:4990,
    source:"Hyster flatbed technical data summarized in MUSE-PARTS-A-C-D.md; accessed 2026-12-18"},
  blueFlag:{basis:"sourced",rules:["CROR Rule 26 / TSBC blue signal advisory","49 CFR 218.23"]},
});
const LEVEL="works-yard", REAR=4500, LIFT=2000, DOCK=12000, CAR="d13-flatcar-1", PROXY="d18-current-proof";
export const CARGO="d18-container", MAST="d18-mast", HEAD="d18-spreader", DUNNAGE="d18-dunnage";
const names=(p:string)=>"d18-"+p;
type Stage="parked"|"lift"|"retreat"|"dock"|"set-down"|"delivered";
type TransferPath={scene:ModelState;move:ToyStraightMove};
type PreparedTransfer={model:ModelState;frame:ReturnType<typeof transferBoxes>;local:ModelState;domain:readonly [XYZ,XYZ];
  paths:Map<Stage,TransferPath>;releaseBoxes:LiveBox[];builtRelease:ModelState;crossingBoxes:LiveBox[];
  parkedCrossingScene?:ModelState;deliveredCrossingScene?:ModelState};
export type TransferEvent={type:"rail.transfer.begin"|"rail.transfer.held"|"rail.transfer.delivered"|"rail.depart.held";ordinal:number;tick:number;basis:"certified"|"game-rule";phase:Stage;witnesses:readonly string[];receipt?:unknown};
export type TransferPort={nextOrdinal(m:Match):number;emit(m:Match,e:TransferEvent):void;links(m:Match):readonly MoveLink[]};
const asXYZ=(x:number,y:number,z:number):XYZ=>[x,y,z];
const xyz=(b:LiveBox,dx=0,dy=0,dz=0):LiveBox=>({...b,centre:asXYZ(b.centre[0]+dx,b.centre[1]+dy,b.centre[2]+dz)});
const live=(id:string,centre:XYZ,size:XYZ):LiveBox=>({id,centre,size,yaw:0,tilt:0});
const world=(m:ModelState,boxes:LiveBox[])=>snapshot(m,boxes.map(b=>boxPart(b.id,b.centre,b.size,b.yaw,LEVEL)));
const layerBox=(id:string,r:{x:readonly[number,number];y:readonly[number,number];z:readonly[number,number]},x:number,y:number,rot:boolean)=>{
  const [a,b,c]=[r.x,r.y,r.z].map(t=>(t[0]+t[1])/2),[lx,ly,lz]=[r.x,r.y,r.z].map(t=>t[1]-t[0]);
  return live(id,rot?asXYZ(x+b!,y-a!,c!):asXYZ(x+a!,y+b!,c!),rot?asXYZ(ly!,lx!,lz!):asXYZ(lx!,ly!,lz!));
};
const reachBase=MACHINE_SPECS.reach!;
const reachPart=(p:MachinePart):MachinePart=>{
  const b=p.bounds;
  if(p.id==="undercarriage"||p.id==="counterweight"||p.id==="chassis")return {...p,bounds:{...b,y:[-2100,2100]}};
  if(p.id==="offset cab")return {...p,bounds:{...b,z:[1500,3720]}};
  return p;
};
const reachAttachment=(p:MachinePart):MachinePart=>{
  if(p.id==="mast")return {...p,bounds:{...p.bounds,z:[1500,4700]}};
  if(p.id==="spreader")return {...p,bounds:{...p.bounds,y:[-3050,3050]}};
  return p;
};
const reachSpec:MachineSpec={...reachBase,wheelbase:6200,track:3703,parts:reachBase.parts.map(reachPart),
  attachments:reachBase.attachments.map(slot=>slot.id==="mast"?{...slot,choices:slot.choices.map(choice=>({...choice,add:choice.add?.map(reachAttachment)}))}:slot)};
const flatbedBase=MACHINE_SPECS.flatbed!;
const flatbedPart=(p:MachinePart):MachinePart=>{
  const b=p.bounds;
  if(p.id==="undercarriage")return {...p,bounds:{...b,x:[-1800,6740],y:[-1200,1200]}};
  if(p.id==="flat deck"||p.id==="bulkhead")return {...p,bounds:{...b,y:[-1200,1200]}};
  if(p.id==="cab")return {...p,bounds:{...b,y:[-1095,1095],z:[400,2475]}};
  return p;
};
const flatbedSpec:MachineSpec={...flatbedBase,wheelbase:4990,track:2400,parts:flatbedBase.parts.map(flatbedPart)};
const reachLayers=toVehicle(reachSpec,{mast:"lowered"}).layers;
const truckParts=resolveParts(flatbedSpec).filter(p=>p.id!=="loaded crate" && p.swept);
export function transferBoxes(model:ModelState){
  const car=readBox(model,CAR), x=car.centre[0], y=car.centre[1]+1050;
  const chassisY=y+7400, truckY=y+REAR, truckX=x-900+DOCK;
  const reach=reachLayers.filter(l=>l.id!=="mast"&&l.id!=="spreader")
    .map(l=>layerBox(names("rig-"+l.id),l,x,chassisY,true));
  const mastSrc=reachLayers.find(l=>l.id==="mast")!;
  const mast=layerBox(MAST,mastSrc,x,chassisY-6500+(mastSrc.x[0]+mastSrc.x[1])/2,true);
  const headSrc=reachLayers.find(l=>l.id==="spreader")!;
  const head=layerBox(HEAD,headSrc,x,y+(headSrc.x[0]+headSrc.x[1])/2,true);
  const payload=live(CARGO,asXYZ(x,y,2610),asXYZ(3000,1200,2800));
  const truck=truckParts.map(p=>layerBox(names("truck-"+p.id.replace(/[^a-zA-Z0-9]+/g,"-")),p.bounds,truckX,truckY,false));
  truck.push(live(DUNNAGE,asXYZ(x+DOCK,truckY,1160),asXYZ(3200,1800,80)));
  return {reach,raised:[mast,head,payload],truck};
}
export function railTransferCommands(m:ModelState):Command[]{
  const b=transferBoxes(m);
  return [...b.reach,...b.raised,...b.truck].map(x=>boxPart(x.id,x.centre,x.size,0,LEVEL));
}
export function seedRailTransfer(m:ModelState){return snapshot(m,railTransferCommands(m));}
/** Call after seedWorksToys so the authored D13 flatcar exists. */
export function seedRail(m:ModelState){return seedRailTransfer(m);}

// Replace only exact live bodies by their committed native pose, never discard the car/arms.
function posedCrossing(scene:ModelState,boxes:LiveBox[]){
  let result=scene;
  for(const b of boxes){
    if(!result.elements[b.id])continue; // fixed post excluded by proven workspace disjointness only
    result=moved(result,b.id,b.centre,b.yaw);
    const p=result.elements[b.id];
    const t=p?.kind==="part"?result.elements[p.typeId]:undefined;
    if(t?.kind!=="part_type"||t.definition.geometry[0]?.kind!=="box")throw Error("Unexpected crossing shape "+b.id);
    const g=t.definition.geometry[0];
    if(b.size.some((n,i)=>n!==g.size[i]))result={...result,elements:{...result.elements,[t.id]:{...t,definition:{...t.definition,geometry:[{...g,size:[...b.size] as [number,number,number]}]}}}};
  }
  return result;
}
function compound(scene:ModelState, ids:Set<string>, box:LiveBox[]){
  if(scene.elements[PROXY]||scene.elements[PROXY+"-type"]||scene.connections.some(c=>ids.has(c.a.elementId)||ids.has(c.b.elementId))) throw Error("Transfer proof identity/connection");
  const anchor=box[0]!.centre;
  const s=world(scene,[live(PROXY,anchor,[1,1,1])]), t=s.elements[PROXY+"-type"];
  if(t?.kind!=="part_type")throw Error("Missing proof proxy");
  const elements={...s.elements,[t.id]:{...t,definition:{...t.definition,geometry:box.map(b=>({kind:"box" as const,
    center:b.centre.map((n,i)=>n-anchor[i]!) as [number,number,number],size:[...b.size] as [number,number,number]}))}}};
  for(const id of ids)delete elements[id]; // identical boxes now owned by the compound, not deleted from evidence
  return {...s,elements};
}
export class RailTransfer {
  readonly rig:ToyRig;
  private stage:Stage="parked";
  private y=0;private z=0;private x=0;
  private bound?:Match;private basis?:ModelState;
  private call?:Call;private receipt:unknown;private lastHold="";
  private frame?:ReturnType<typeof transferBoxes>;private checks=0;
  private prepared?:PreparedTransfer;
  private local?:ModelState;
  private domain?:readonly [XYZ,XYZ];
  private paths=new Map<Stage,TransferPath>();
  private accepted:ToyVerdict[]=[];
  private releasedScene?:ModelState;
  private builtRelease?:ModelState;
  private releaseBoxes?:LiveBox[];
  private readonly rebased=new WeakMap<ModelState,ModelState|null>();
  private readonly crossingScenes=new WeakMap<ModelState,ModelState>();
  constructor(readonly crossing:RailCrossing,readonly port:TransferPort){
    this.rig=new ToyRig({id:crossing.rig.id,ready:m=>this.active()||crossing.rig.driver.ready(m),
      onModelChange:m=>{if(this.bound&&this.bound!==m)throw Error("D18 foreign match");this.bound=m;
        if(this.stage==="parked"){
          try{
            if(this.prepared?.model!==m.model)this.prepared=this.prepareAt(m);
            this.frame=this.prepared.frame;this.call=undefined;
          }catch(error){this.prepared=undefined;this.frame=undefined;this.call={basis:"game-rule",text:"Transfer unavailable",detail:String(error)};}
        }
        this.inRailScene(m,()=>crossing.rig.driver.onModelChange?.(m));},
      step:(m,ctx)=>this.active()?this.step(m,ctx):this.inRailScene(m,()=>crossing.rig.driver.step(m,ctx)),
      obstaclesFor:(m,c)=>[...this.inRailScene(m,()=>crossing.rig.driver.obstaclesFor(m,c)),...(this.frame?this.own().map(obstacle):[])],
      sight:(m,a,b)=>this.active()&&this.basis!==m.model?{transmittance:0}:
        this.frame?boxSight(this.own(),a,b).transmittance===0?boxSight(this.own(),a,b):this.inRailScene(m,()=>crossing.rig.driver.sight(m,a,b)):this.inRailScene(m,()=>crossing.rig.driver.sight(m,a,b)),
      hud:(m,c)=>[...(crossing.rig.driver.hud?.(m,c)??[]),...(this.call?[this.call]:[])]});
    // Unlike W2B's generic path we only materialise crews whose yaw-OBB outer
    // box can meet the fixed whole-event workspace. Uncertain boxes stay in.
    const stock=this.rig.advance.bind(this.rig);
    this.rig.advance=(m)=>this.active()?this.step(m,{check:(scene,move,links=[])=>{
      if(move.kind!=="straight")throw Error("D18 expected one straight move");
      const nearby=m.crews.filter(c=>!this.disjoint(c));
      if(!nearby.length&&!links.length)return staticProof(scene,move);
      const v=withModelPacks(scene.modelId,()=>dispatchToyMove(withMachines(scene,nearby),move,links));
      if(v.kind==="straight"&&v.state==="blocked"&&"answer" in v&&v.answer.contacts.some(k=>
        k.enterMm===v.answer.firstContactMm&&nearby.some(c=>c.obstacleGrade==="outer"&&k.obstacleId.startsWith("held/"+c.id+"/"))))
        return {...v,state:"not-proven"};
      return v;
    }}):this.inRailScene(m,()=>{
      const fullModel=m.model,prepared=this.prepared;
      const scene=prepared?.model===fullModel?prepared.parkedCrossingScene:
        prepared?.builtRelease===fullModel?prepared.deliveredCrossingScene:this.crossingScenes.get(fullModel);
      // Keep the original stock path when the source model changed or the
      // link inventory isn't attested. A prepared scene is only installed for
      // the native-only case; its exact/outer obstacles inside the complete
      // rail and gate envelope stay in the model passed to Moves.
      if(!scene)return stock(m);
      const crews=m.crews.slice(),nearby=crews.filter(c=>!this.disjoint(c,this.crossingDomain()));
      m.model=scene;
      if(nearby.length!==crews.length)m.crews.splice(0,m.crews.length,...nearby);
      try{return stock(m)}finally{
        m.model=fullModel;
        if(nearby.length!==crews.length)m.crews.splice(0,m.crews.length,...crews);
      }
    });
  }
  private inRailScene<T>(m:Match,work:()=>T):T {
    const prior=m.model;
    const released=this.stage==="delivered"?this.releaseFor(prior):undefined;
    if(released)m.model=released;
    try{return work();}finally{m.model=prior;}
  }
  /** Build every exact scene before a player action, or during D17's off-tick candidate validation. */
  private prepareAt(m:Match):PreparedTransfer {
    const frame=transferBoxes(m.model);
    for(const b of [...frame.reach,...frame.raised,...frame.truck]){
      const p=readBox(m.model,b.id);
      if(p.yaw!==0||!p.centre.every((n,i)=>n===b.centre[i])||!p.size.every((n,i)=>n===b.size[i]))throw Error("Edited "+b.id);
    }
    const x=frame.raised[2]!.centre[0],y=frame.raised[2]!.centre[1],crossingBoxes=this.crossing.boxes(m);
    const keep=[...frame.reach,...frame.raised,...frame.truck,...crossingBoxes].map(b=>b.id);
    const domain:readonly [XYZ,XYZ]=[[x-8000,y-4000,-100],[x+22000,y+19000,9000]];
    const [lo,hi]=domain,local=withModelPacks(m.model.modelId,()=>localScene(m.model,lo,hi,keep));
    const paths=new Map<Stage,TransferPath>();
    const transferScene=posedCrossing(local,crossingBoxes);
    for(const plan of [
      {stage:"lift",y:0,z:0,x:0,selected:frame.raised,axis:[0,0,1],travel:LIFT},
      {stage:"retreat",y:0,z:LIFT,x:0,selected:[...frame.reach,...frame.raised],axis:[0,1,0],travel:REAR},
      {stage:"dock",y:REAR,z:LIFT,x:0,selected:frame.truck,axis:[-1,0,0],travel:DOCK},
      {stage:"set-down",y:REAR,z:LIFT,x:DOCK,selected:frame.raised,axis:[0,0,-1],travel:LIFT},
    ] as const){
      const all=[...frame.reach.map(b=>xyz(b,0,plan.y)),...frame.raised.map(b=>xyz(b,0,plan.y,plan.z)),...frame.truck.map(b=>xyz(b,-plan.x))];
      const ids=new Set(plan.selected.map(b=>b.id));let posed=transferScene;
      for(const b of all)posed=moved(posed,b.id,b.centre,0);
      paths.set(plan.stage,{scene:compound(posed,ids,all.filter(b=>ids.has(b.id))),
        move:{kind:"straight",mode:"slide",localAxis:plan.axis,partId:PROXY,fromMm:0,toMm:plan.travel}});
    }
    const releaseBoxes=[...frame.reach.map(b=>xyz(b,0,REAR)),...frame.raised.map(b=>xyz(b,0,REAR)),...frame.truck.map(b=>xyz(b,-DOCK))];
    let builtRelease=m.model;for(const b of releaseBoxes)builtRelease=moved(builtRelease,b.id,b.centre,0);
    const crossingLinks=this.port.links(m),nativeOnly=Array.isArray(crossingLinks)&&crossingLinks.length===0;
    const crossingKeep=crossingBoxes.map(b=>b.id),[crossLo,crossHi]=this.crossingDomain();
    const crossingScene=(model:ModelState)=>withModelPacks(model.modelId,()=>localScene(model,crossLo,crossHi,crossingKeep));
    return {model:m.model,frame,local,domain,paths,releaseBoxes,builtRelease,crossingBoxes,
      ...(nativeOnly?{parkedCrossingScene:crossingScene(m.model),deliveredCrossingScene:crossingScene(builtRelease)}:{})};
  }
  private sameBoxes(a:readonly LiveBox[],b:readonly LiveBox[]){
    return a.length===b.length&&a.every((x,i)=>{const y=b[i];return !!y&&x.id===y.id&&x.yaw===y.yaw&&x.tilt===y.tilt&&
      x.centre.every((n,j)=>n===y.centre[j])&&x.size.every((n,j)=>n===y.size[j]);});
  }
  /** Keep accepted transfer poses on a changed map only after the new terminal scene clears. */
  private releaseFor(model:ModelState):ModelState|undefined {
    if(this.stage!=="delivered"||!this.basis||!this.releaseBoxes)return;
    if(model===this.basis){this.releasedScene=this.builtRelease;return this.builtRelease;}
    if(this.rebased.has(model))return this.rebased.get(model)??undefined;
    try{
      const [lo,hi]=this.domain??(()=>{throw Error("D18 release bounds missing")})();
      const links=this.port.links(this.bound!);
      if(!Array.isArray(links))throw Error("D18 release link inventory missing");
      const keep=[...this.releaseBoxes.map(b=>b.id),...this.crossing.boxes(this.bound!).map(b=>b.id)];
      let posed=withModelPacks(model.modelId,()=>localScene(model,lo,hi,keep));
      for(const target of this.releaseBoxes){
        const old=this.basis.elements[target.id],next=model.elements[target.id];
        if(old?.kind!=="part"||next?.kind!=="part"||old.typeId!==next.typeId||old.levelId!==next.levelId||old.mount||next.mount)
          throw Error("D18 release identity changed: "+target.id);
        const was=readBox(this.basis,target.id),now=readBox(model,target.id);
        if(was.yaw!==now.yaw||was.size.some((n,i)=>n!==now.size[i])||was.centre.some((n,i)=>n!==now.centre[i]))
          throw Error("D18 terminal solid changed: "+target.id);
        posed=moved(posed,target.id,target.centre,target.yaw);
      }
      const ids=new Set(this.releaseBoxes.map(b=>b.id));
      const terminal=compound(posed,ids,this.releaseBoxes);
      const result=withModelPacks(terminal.modelId,()=>dispatchToyMove(terminal,
        {kind:"straight",mode:"slide",partId:PROXY,localAxis:[1,0,0],fromMm:0,toMm:0},links));
      if(result.state!=="clear")throw Error("D18 released terminal solids no longer clear: "+result.state);
      // Build from the full rebased map. The transfer-only projection above
      // is too narrow to serve as D13's native rail and arm proof scene.
      const railKeep=[...this.releaseBoxes.map(b=>b.id),...this.crossing.boxes(this.bound!).map(b=>b.id)];
      const [railLo,railHi]=this.crossingDomain();
      let railScene=withModelPacks(model.modelId,()=>localScene(model,railLo,railHi,railKeep));
      for(const target of this.releaseBoxes)railScene=moved(railScene,target.id,target.centre,target.yaw);
      this.crossingScenes.set(posed,railScene);
      this.rebased.set(model,posed);
      this.releasedScene=posed;
      this.call=undefined;
      return posed;
    }catch(error){
      this.rebased.set(model,null);
      this.releasedScene=undefined;
      this.call={basis:"game-rule",text:"D18 release held · changed terminal scene",detail:String(error)};
      return;
    }
  }
  private disjoint(c:Match["crews"][number],domain:readonly [XYZ,XYZ]|undefined=this.domain){
    if(!domain)return false;
    const [lo,hi]=domain;
    try{
      const boxes=crewBoxes(c);
      return boxes.length>0&&boxes.every(b=>{
        if(b.kind!=="box"||![...b.x,...b.y,...b.z,b.rotDeg??0].every(Number.isFinite))return false;
        const x=(b.x[1]+b.x[0])/2,y=(b.y[1]+b.y[0])/2,u=(b.x[1]-b.x[0])/2,v=(b.y[1]-b.y[0])/2;
        const a=(b.rotDeg??0)*Math.PI/180,s=Math.abs(Math.sin(a)),k=Math.abs(Math.cos(a));
        // 1 mm rounds outward only for this irrelevant-body exclusion; it never changes the native checker tolerance.
        const hx=k*u+s*v+1,hy=k*v+s*u+1;
        return x+hx<lo[0]||x-hx>hi[0]||y+hy<lo[1]||y-hy>hi[1]||b.z[1]+1<lo[2]||b.z[0]-1>hi[2];
      });
    }catch{return false;}
  }
  /** Full D13 rail stroke plus both gate sweeps, padded outward before crew culling. */
  private crossingDomain():readonly [XYZ,XYZ]{
    const r=this.crossing.datum,arm=(r.laneWidth+2000)/2,pad=1000;
    return [[Math.min(r.startX,r.crossingX-arm)-pad,r.y-8000,r.z-pad],
      [Math.max(r.endX,r.crossingX+arm)+pad,r.y+8000,r.z+25000]];
  }
  state(){return {stage:this.stage,reachRetreatMm:this.y,liftMm:this.z,truckDockMm:this.x,checks:this.checks,receipt:this.receipt};}
  boxes():readonly LiveBox[]{return this.frame?this.own():[];}
  private active(){return this.stage!=="parked"&&this.stage!=="delivered";}
  requestTrain(m:Match,s:"shuttle"|"through"){
    // Wrapper step also prevents an already queued or bypassed request from physically advancing.
    if(this.active()){this.event(m,"rail.depart.held","game-rule",[]);return {accepted:false,reason:"transfer-owns-rail"};}
    if(this.stage==="delivered"&&!this.releaseFor(m.model)){
      this.event(m,"rail.depart.held","game-rule",[],{reason:"transfer-scene-unresolved",source:D18_DIMENSIONS.blueFlag});
      return {accepted:false,reason:"transfer-scene-unresolved"};
    }
    return this.inRailScene(m,()=>{
      if(this.releasedScene)this.crossing.rig.driver.onModelChange?.(m);
      return this.crossing.request(m,s);
    });
  }
  private event(m:Match,type:TransferEvent["type"],basis:"certified"|"game-rule",witnesses:readonly string[],receipt?:unknown){
    this.port.emit(m,{type,ordinal:this.port.nextOrdinal(m),tick:m.tick,basis,phase:this.stage,witnesses,receipt});
  }
  start(m:Match){
    const ready=this.prepared;
    if(m!==this.bound||this.stage!=="parked"||this.crossing.state().phase!=="idle"||this.crossing.state().offsetMm!==0||!ready||ready.model!==m.model)return false;
    try {
      if(!this.sameBoxes(this.crossing.boxes(m),ready.crossingBoxes))throw Error("D13 terminal pose changed");
      this.frame=ready.frame;this.local=ready.local;this.domain=ready.domain;this.paths=new Map(ready.paths);
      this.releaseBoxes=[...ready.releaseBoxes];this.builtRelease=ready.builtRelease;this.accepted=[];this.checks=0;
      this.basis=m.model;this.stage="lift";this.event(m,"rail.transfer.begin","game-rule",[]);
      return true;
    }catch(error){this.call={basis:"game-rule",text:"Transfer unavailable",detail:String(error)};return false;}
  }
  private own(){
    const f=this.frame!;
    const transferred=this.stage==="delivered";
    return [...f.reach.map(b=>xyz(b,0,this.y)),...f.raised.map(b=>xyz(b,0,this.y,this.z)),...f.truck.map(b=>xyz(b,-this.x))]
       .filter(b=>!transferred||b.id!==CARGO)
       .concat(transferred?[xyz(f.raised.find(b=>b.id===CARGO)!,0,this.y,this.z)]:[]);
  }
  private hold(m:Match,why:string, verdict?:ToyVerdict):readonly LogEntry[]{
    const ids=verdict?.state==="blocked"&&verdict.kind==="straight"&&"answer" in verdict?verdict.answer.contacts.map(c=>c.obstacleId):[];
    const basis=ids.length?"certified":"game-rule";
    this.call={basis,text:"Rail transfer held: "+why+(ids.length?" · "+ids.join(", "):""),detail:verdict??why,
      ...(ids.length?{ref:"bim-lint/src/moves.ts:291"}:{})};
    const key=JSON.stringify([this.stage,why,ids]);
    if(key===this.lastHold)return []; this.lastHold=key;this.event(m,"rail.transfer.held",basis,ids,verdict);
    return [{tick:m.tick,call:this.call}];
  }
  private step(m:Match,ctx:ToyContext):readonly LogEntry[]{
    if(m.model!==this.basis||!this.local||this.crossing.state().offsetMm!==0)return this.hold(m,"model or rail pose changed");
    const links=this.port.links(m);
    if(!Array.isArray(links))return this.hold(m,"missing link inventory");
    try {
      const stage=this.stage, path=this.paths.get(stage);
      if(!path)return this.hold(m,"missing commissioned path");
      const checked=ctx.check(path.scene,path.move,links);
      this.checks++;if(checked.state!=="clear")return this.hold(m,checked.state,checked);
      this.accepted.push(checked);
      const anchor=stage==="dock"?DUNNAGE:stage==="retreat"?names("rig-body"):HEAD;
      const value=stage==="set-down"?0:path.move.toMm;
      m.mech.set(anchor,{elementId:anchor,kind:"toy-slide",value,target:value} as unknown as Parameters<Match["mech"]["set"]>[1]);
      if(stage==="lift"){this.z=LIFT;this.stage="retreat";}
      else if(stage==="retreat"){this.y=REAR;this.stage="dock";}
      else if(stage==="dock"){this.x=DOCK;this.stage="set-down";}
      else {
        this.z=0;this.stage="delivered";
        // Commit only the evaluated game pose, never a fallible prefix. Rail consumes current locations afterward.
        this.releasedScene=this.builtRelease;
        // Keep the author snapshot stable, so seven unrelated rigs aren't rebuilt inside this tick.
        // The compound slot supplies the committed evaluated pose to D13 and the game obstacles.
        this.receipt={cargoId:CARGO,from:CAR,to:DUNNAGE,proofs:[...this.accepted]};
        this.event(m,"rail.transfer.delivered","certified",[],this.receipt);
      }
      this.call=undefined;this.lastHold="";return [];
    }catch(error){return this.hold(m,String(error));}
  }
}

export type TransferHostPort={links?:(m:HostMatch)=>readonly MoveLink[]};
type TransferPortOption=TransferHostPort|((m:HostMatch)=>readonly MoveLink[]);
const nextMatchOrdinal=(m:HostMatch)=>{
  const value=m.state.eventOrdinal,modeValue=m.modeState.ordinal;
  const current=Number.isSafeInteger(value)&&value>=0?value:Number.isSafeInteger(modeValue)?modeValue:0;
  return current+1;
};
function emitMatchEvent(m:HostMatch,event:TransferEvent){
  const blueFlag=event.type==="rail.depart.held"?D18_DIMENSIONS.blueFlag:undefined;
  const labels:Record<TransferEvent["type"],string>={
    "rail.transfer.begin":"transfer begin","rail.transfer.held":"transfer held",
    "rail.transfer.delivered":"transfer delivered","rail.depart.held":"train departure held",
  };
  const sources=blueFlag?{basis:"sourced",rules:blueFlag.rules}:undefined;
  const tag=blueFlag?" · sourced blue-flag lockout":"";
  m.log.push({tick:event.tick,call:{basis:event.basis==="certified"?"certified":"game-rule",
    text:"D18 "+labels[event.type]+tag,detail:{...event,sizeBasis:SIZE_BASIS,...(sources?{sources}:{})}}});
  if(m.log.at(-1)?.ordinal!==event.ordinal)throw Error("D18 event diverged from the ordered match log");
}

/** The v4 adapter owns the actual ordered log; train and transfer share the crossing slot. */
export function createTransfer(m:HostMatch,crossing:RailCrossing,port?:TransferPortOption){
  const works=asWorksMatch(m),links=typeof port==="function"?port:port?.links??(()=>[] as readonly MoveLink[]);
  const transfer=new RailTransfer(crossing,{
    nextOrdinal:()=>nextMatchOrdinal(m),
    emit:(match,event)=>{if(match!==works)throw Error("D18 foreign event source");emitMatchEvent(m,event);},
    links:match=>{if(match!==works)throw Error("D18 foreign link inventory");return links(m);},
  });
  return {
    rig:transfer.rig,
    state:()=>transfer.state(),
    boxes:()=>transfer.boxes(),
    action(c:CrewState,input:Input){
      if(!(input.buttons&Button.Use)||input.action?.elementId!==D18_ID)return;
      const accepted=transfer.start(works);
      if(accepted)m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:"D18 transfer requested",
        detail:{sizeBasis:SIZE_BASIS,blueFlag:D18_DIMENSIONS.blueFlag}}});
      else m.log.push({tick:m.tick,crew:c.id,call:{basis:"game-rule",text:"D18 transfer held · rail or model unavailable",
        detail:{sizeBasis:SIZE_BASIS,stage:transfer.state().stage}}});
    },
    requestTrain(service:"shuttle"|"through"="shuttle"){
      return transfer.requestTrain(works,service);
    },
  };
}
