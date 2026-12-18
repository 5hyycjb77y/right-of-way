import type {BimElement, Command, ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {interestSchema, partitionOf, type Interest} from "../../../moves-answer/packages/bim-kernel/src/partition";
import {cameraPathSchema} from "../../../moves-answer/packages/bim-kernel/src/camera-path";
import originalDesign from "./works-map.v2.json";
import design from "./works-map.v3.json";
import compactDesign from "./works-map.compact.json";
import {shiftM} from "./layout";
import {readRailDatum} from "./mech/toys/rail";
import {crossingParts} from "./mech/toys/crossing";
import {batchParts} from "./mech/toys/batch";
import {beltParts,beltMovingIds} from "./mech/toys/belt";
import {buildStepFreeAccess as compactAccess} from "./access.compact";
import {apply, mm, part, plan, rect, slab, start, tin, yard, zone, type Rect} from "./author";
import {ruleCommands} from "./rules";
import {buildStepFreeAccess} from "./access";
import {spatialOcclusionOf} from "../../../moves-answer/packages/bim-kernel/src/index";
export {obstaclesFromModel} from "./drive";

/** AS6 sight reads the same native scene as the corner probes. */
export function transmittance(model:ModelState,a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}){
  return spatialOcclusionOf(model).rayTransmittance(a.x,a.y,a.z,b.x,b.y,b.z);
}

export type WorksOptions = {modelId?:string; /** Reproduce the BIG-W control without W2 additions. */ originalYard?:boolean; /** Reproduce the compact W2 rule control. */ compactYard?:boolean};
const dock="zone-crossdock8", channel="zone-channel", forge="zone-forge", batch="zone-batch",
  dig="zone-dig", crane="zone-crane-yard", rail="zone-rail-spur";
const bed="works-channel-bed", gallery="works-gallery", mezz="works-shed-mezz";
const box=(r:number[]):Rect=>[r[0],r[1],r[2],r[3]];
const point3=([x,y,z]:number[])=>({x:mm(x),y:mm(y),z:mm(z)});
const nameOf=(id:string)=>id.replaceAll("-"," ");
const levelNames:Record<string,string>={[yard]:"Works Yard",[bed]:"Channel Bed",[gallery]:"Forge Gallery",[mezz]:"Shed Mezzanine"};

export function laneStrip(a:number[],b:number[],width:number):Rect {
  const r=width/2;
  if (a[0]===b[0] && a[1]!==b[1]) return [a[0]-r,Math.min(a[1],b[1]),a[0]+r,Math.max(a[1],b[1])];
  if (a[1]===b[1] && a[0]!==b[0]) return [Math.min(a[0],b[0]),a[1]-r,Math.max(a[0],b[0]),a[1]+r];
  throw new RangeError("This map needs nonzero orthogonal lane legs");
}

// Split a concrete rectangle at the terrain boundary, without leaving a second
// ground plane through the soft ground or either of the two crowned links.
function subtract([a,b,c,d]:Rect,[e,f,g,h]:Rect):Rect[] {
  const l=Math.max(a,e), r=Math.min(c,g), s=Math.max(b,f), n=Math.min(d,h);
  if(l>=r || s>=n)return [[a,b,c,d]];
  return ([[a,b,l,d],[r,b,c,d],[l,b,r,s],[l,n,r,d]] as Rect[]).filter(([x,y,u,v])=>u>x&&v>y);
}

/** New standalone, deterministic model. No existing match or engine source is edited. */
export function buildWorks(opts:WorksOptions={}) {
  if(opts.originalYard && opts.compactYard)throw new Error("Choose one historical yard");
  const expanded=!opts.originalYard&&!opts.compactYard;
  const map=structuredClone(opts.originalYard?originalDesign:opts.compactYard?compactDesign:design);
  const delta=(district:string):[number,number]=>expanded?shiftM(district):[0,0];
  const moveRect=([x,y,u,v]:Rect,district:string):Rect=>{
    const [a,b]=delta(district);
    return [x+a,y+b,u+a,v+b];
  };
  let model=start(opts.modelId??"right-of-way-works");
  const assignments=new Map<string,string>();
  // The standard architecture writer defaults to Z1. Assign actual district
  // partitions once at initialisation, before any indexes are handed to a host.
  function add(cmd:Command,district?:string) {
    const before=model.elements;
    model=apply(model,cmd);
    if(district) for(const el of Object.values(model.elements)) {
      if(before[el.id] || el.kind==="part_type")continue;
      assignments.set(el.id,district);
    }
  }
  for(const [id,z] of [[yard,0],[bed,-3],[gallery,1.22],[mezz,3.2]] as const)
    add({type:"create_level",levelId:id,name:levelNames[id],elevationMm:mm(z)});
  const holes:Rect[]=[box(map.soilM),...map.northTerrain.map(t=>box([t.x[0],t.profile[0][0],t.x[1],t.profile.at(-1)![0]]))];
  // Five millimetres of running clearance around the lowered D10 platform.
  // The upper exit meets the loft across the same 5 mm horizontal joint.
  if(!opts.originalYard)holes.push(moveRect([-144.755,76.495,-143.245,79.005],crane));
  function pave(id:string,district:string,r:Rect) {
    const pieces=holes.reduce((rs,h)=>rs.flatMap(p=>subtract(p,h)),[r]);
    pieces.forEach((p,i)=>add(slab(id+"-"+i,p),district));
  }
  for(const d of map.districts) {
    if(d.zoneId===dock&&!expanded)continue;
    const {x,y}=d.boundsM, r:Rect=[x[0],y[0],x[1],y[1]];
    add(zone(d.zoneId,d.name,rect(...r),"works_district"),d.zoneId);
    if(d.zoneId!==channel&&d.zoneId!==dock)pave("apron-"+d.zoneId,d.zoneId,r);
  }
  if("westAnnexM" in map){
    pave("west-annex",crane,box(map.westAnnexM));
    add(zone("west-annex","West bypass apron",rect(...box(map.westAnnexM)),"works_transit"),crane);
  }else{
    // One grade at z=0. Tile the spaces between district and laydown slabs.
    // Subtract their complete rectangles first, including the empty dock,
    // so there is no duplicate pavement under the channel, soil or lift.
    const gaps:Rect[]=map.districts.map(d=>[d.boundsM.x[0],d.boundsM.y[0],d.boundsM.x[1],d.boundsM.y[1]]);
    for(const pad of map.laydowns){
      const r=box(pad.rectM);
      gaps.push(r);
      add(zone(pad.id,pad.name,rect(...r),"works_laydown"),pad.id);
      add(slab("pad-"+pad.id,r),pad.id);
      for(const item of pad.cover){
        const [x,y,z]=item.centerM,[a,b,h]=item.sizeM;
        add(part(item.id,mm(x),mm(y),mm(z-h/2),mm(a),mm(b),mm(h)),pad.id);
      }
    }
    const extent:Rect=[map.boundsM.x[0],map.boundsM.y[0],map.boundsM.x[1],map.boundsM.y[1]];
    const ground=gaps.reduce((rs,g)=>rs.flatMap(p=>subtract(p,g)),[extent]);
    ground.forEach((r,i)=>add(slab("transit-slab-"+i,r),"works-transit"));
  }
  if(opts.originalYard){
    add(slab("west-bank",[-34,-110,-16,110]),channel);
    add(slab("east-bank",[4,-110,14,110]),channel);
  }else{
    // A 300 mm thick rising leaf projects up to 2.25 mm beyond its toe.
    // Cut only the abutments. The fixed causeway and banks remain continuous.
    for(const [suffix,a,b,bearing] of [["south",-110,4,false],["seat",4,16,true],["north",16,110,false]] as const){
      add(slab("west-bank-"+suffix,[-34,a,bearing?-16.005:-16,b]),channel);
      add(slab("east-bank-"+suffix,[bearing?4.012:4,a,14,b]),channel);
    }
  }
  add(slab("fixed-causeway",[-16,-75,4,-61],yard,600),channel);
  add(slab("bed-invert",[-16,-110,4,110],bed,300),channel);
  add(slab("pulpit-floor",moveRect([75,28,91,37],forge),gallery),forge);
  add(slab("shed-loft",moveRect([-155,opts.originalYard?79:79.005,-133,90],crane),mezz),crane);
  const [x0,y0,x1,y1]=map.soilM;
  add(tin("WorksDig",x0,x1,[[y0,0],[y1,0]]),dig);
  add(zone("soft-soil","Located services · soft ground",rect(x0,y0,x1,y1),"works_dig"),dig);
  for(const t of map.northTerrain)add(tin(t.name,t.x[0],t.x[1],t.profile),t.name==="WorksEast"?forge:crane);
  for(const [id,pad] of Object.entries(map.flatPadsM))
    add(zone("pad-"+id,"Flat pad · "+nameOf(id),rect(...box(pad)),"works_combat"),id);

  // Route strips are non-physical survey records. A route over the channel
  // supplies no deck. The host has to enable it from the bridge's actual pose.
  for(const lane of map.lanes) for(let i=1;i<lane.polylineM.length;i++) {
    const strip=laneStrip(lane.polylineM[i-1],lane.polylineM[i],lane.widthM);
    add(zone(lane.id+"-"+i,nameOf(lane.id)+" · "+i,rect(...strip),"works_lane"),expanded?lane.id:undefined);
  }
  for(const [key,s] of [["bridge",map.slots.bridge],["rail",map.slots.rail]] as const)
    add(zone("slot-"+key,nameOf(key)+" reserve",rect(...box(s.rectM)),"works_reserve"),key==="bridge"?channel:rail);

  function steel(d:string,id:string,x:number,y:number,z:number,w:number,depth:number,h:number) {
    const [dx,dy]=delta(d);
    add(part(id,mm(x+dx),mm(y+dy),mm(z),mm(w),mm(depth),mm(h)),d);
  }
  // Flush survey datums in the abutment and siding. No mobile body is baked in.
  steel(channel,"bridge-hinge",-16.125,10,opts.originalYard?-0.35:-0.7,0.25,12,0.3);
  for(const x of [-16.3,4.3]) {
    for(const [a,b] of [[-110,-75],[-61,4],[16,110]]) {
      for(const z of [0.31,0.88])steel(channel,"parapet-"+x+"-"+a+"-"+z,x,(a+b)/2,z,0.16,b-a,0.18);
      for(let y=a+0.15;y<b;y+=3)steel(channel,"post-"+x+"-"+a+"-"+y,x,y,0,0.17,0.17,1.06);
    }
  }
  const track=map.slots.rail;
  const extension=expanded?track.trackM[1][0]-track.trackM[0][0]-104:0;
  for(const side of [-1,1])steel(rail,"siding-rail-"+side,-96+extension/2,-88+side*track.gaugeM/2,expanded?-0.145:-0.14,104+extension,0.085,0.14);
  for(const x of [-149,-43])steel(rail,"buffer-"+x,x+(x===-43?extension:0),-88,0,0.6,3,1.1);
  if(expanded){
    // Flush receiver inset in the Forge approach, 5 mm below the yard surface.
    add(part("d14-forge-receiver",214000,-18200,-105,2600,2600,100),forge);
    for(const c of crossingParts(readRailDatum(design),yard))
      if(c.type==="place_part"&&c.partId.startsWith("d13-post-"))add(c,rail);
    for(const c of [...batchParts(yard),...beltParts(yard)])
      if(c.type==="place_part"&&!beltMovingIds.some(id=>id===c.partId))add(c,batch);
  }
  // Low overheads sit on secondary spurs, outside the full-height through routes.
  for(const [d,id,x,y,h] of [[rail,"rail-gantry",-125,-54,3.2],[batch,"hopper",83,-50,3.6]] as const){
    for(const s of [-1,1])steel(d,id+"-post-"+s,x,y+s*4,0,0.42,0.42,h);
    steel(d,id+"-beam",x,y,h,1.4,8.5,0.55);
  }
  function shell(d:string,id:string,bounds:Rect,height:number,gap=0) {
    const [a,b,c,dn]=moveRect(bounds,d),mid=(a+c)/2;
    const paths=[[a,b,a,dn],[a,dn,c,dn],[c,dn,c,b],[c,b,gap?mid+gap/2:a,b]];
    if(gap)paths.push([mid-gap/2,b,a,b]);
    const walls=paths.map(([x,y,u,v],i)=>({wallId:id+"-"+i,start:plan([x,y]),end:plan([u,v]),
      thicknessMm:200,heightMm:mm(height),wallType:nameOf(id)}));
    add({type:"add_architecture",levelId:yard,walls,rooms:[],openings:[],casework:[]} as Command,d);
  }
  shell(crane,"erection-shed",[-155,74,-133,91],8,6);
  shell(crane,"precast-stack",[-151,29,-138,36],3.2);
  shell(rail,"freight-office",[-106,-58,-92,-47],4.2,2);
  shell(rail,"freight-stack",[-150,-106,-125,-99],5);
  shell(channel,"pump-house",[6,73,12,90],4,2);
  shell(forge,"control-pulpit",[75,28,91,37],5.4,2);
  shell(forge,"furnace-bank",[34,26,43,36],8);
  for(const x of [19,34,92])shell(batch,"aggregate-bin-"+x,[x,-49,x+10,-37],4.2,8);
  shell(dig,"site-cabin",[18,94,32,105],3.2,2);
  const access=opts.originalYard?undefined:opts.compactYard?compactAccess():buildStepFreeAccess();
  if(access){
    for(const {command,district} of access.commands)add(command,district);
    // The civil surface carries the sloped floor. Physical edge walls keep
    // yard traffic outside it while leaving the full clear width for chairs.
    const ramp=access.report.ramp;
    const from=ramp.startYmm,to=ramp.endYmm-120;
    for(const side of [-1,1])add(part("forge-ramp-edge-"+side,
      ramp.centerlineXmm+side*(ramp.clearWidthMm/2+50),(from+to)/2,0,100,to-from,2320),forge);
  }
  // The independent baseline model keeps the R14 equipment as native parts.
  for(const c of ruleCommands()){
    if(c.type!=="place_part")throw new Error("R14 fixture expected a placed part");
    if(opts.originalYard&&c.partId.startsWith("r14-trench-rail-"))continue;
    // The AS6 carrier runs along the X axis. Its overhead datum must sit
    // above the trolley instead of cutting across the pickup path.
    if(!opts.originalYard&&c.partId==="r14-ladle-run"){
      steel(forge,c.partId,54,5,11,36,1.8,0.3);
      continue;
    }
    const {x,y}=c.position;
    if(x<14000)throw new Error("Unassigned rule fixture");
    const district=y>=40000?dig:y<-30000?batch:forge;
    const [dx,dy]=delta(district);
    add(expanded?{...c,position:{...c.position,x:x+mm(dx),y:y+mm(dy)}}:c,district);
  }
  // Fixture bodies are mounted above the drive clearances. Wiring is an explicit
  // gameplay binding, independent of the generic steel/fitting geometry.
  const lights:Record<string,string[]>={};
  for(const source of map.lightSources.hardWired){
    if(source.zoneId===dock)continue;
    const ids=lights[source.id]=[] as string[];
    for(let i=0;i<source.fixtures;i++){
      const id=source.id+"-"+(i+1);
      const [x,y,z]=source.zoneId===forge?[25+i%6*12,-20+Math.floor(i/6)*16,13]:
        source.zoneId===batch?[20+i%4*27,-99+Math.floor(i/4)*64,10]:
        source.zoneId===crane?[-151+i%3*8,71+Math.floor(i/3)*13,9]:
        [i%2?-18:6,i<2?2:18,9];
      steel(source.zoneId,id,x,y,z,0.8,0.4,0.16);
      ids.push(id);
    }
  }
  for(const source of map.lightSources.selfPowered)if(source.zoneId!==dock){
    const [x,y]=source.posM;
    add(part(source.id,mm(x),mm(y),0,600,600,6000),source.zoneId);
    lights[source.id]=[source.id];
  }

  const {fixed,dronePath}=map.observerCameras;
  const drone=cameraPathSchema.parse({...dronePath,name:"The Works · circuit",
    keyframes:dronePath.keyframes.map(({timeSec,eyeM,targetM,fovDeg,label})=>({
      timeSec,eyeMm:point3(eyeM),targetMm:point3(targetM),fovDeg,label
    }))});
  const views=[
    ...fixed.map(c=>({id:c.id,name:nameOf(c.kind),eye:point3(c.posM),target:point3(c.lookAtM),fovDeg:c.fovDeg})),
    ...drone.keyframes.map((k,i)=>({id:drone.id+"-"+i,name:"Drone "+k.timeSec+"s · "+k.label,eye:k.eyeMm,target:k.targetMm,fovDeg:k.fovDeg}))
  ];
  for(const {id,name,eye,target,fovDeg} of views)add({type:"create_3d_view",viewId:id,name,
    camera:{eye,target,up:{x:0,y:0,z:1},fovDeg,orthoHeightMm:60000},projection:"perspective",
    cropBox:{center:{x:0,y:0,z:14500},halfSize:{x:mm(map.boundsM.x[1]),y:mm(map.boundsM.y[1]),z:17500},rotationDeg:0},cropView:false});

  const elements:Record<string,BimElement>={};
  for(const el of Object.values(model.elements)){
    const district=assignments.get(el.id);
    if(!district){elements[el.id]=el;continue;}
    const levelId=el.kind==="slab"?el.placement?.levelId:el.kind==="part"?el.levelId:yard;
    const level=levelNames[levelId??yard]??levelNames[yard];
    elements[el.id]={...el,partition:{level,zone:district,discipline:el.partition?.discipline??"architecture"}} as BimElement;
  }
  model={...model,elements};
  const unique=new Map<string,Interest["areas"][number]>();
  for(const el of Object.values(elements)){
    const {level,zone}=partitionOf(el);
    if(level!=="*")unique.set(level+"|"+zone,{level,zone});
  }
  const interest=interestSchema.parse({areas:[...unique.values()]});
  return {model,map,slots:map.slots,interest,lights,drone,...(access?{access:access.report}:{})};
}

export function availableLanes(map:Pick<typeof originalDesign,"lanes"|"slots">,bridgeDown:boolean) {
  return map.lanes.filter(l=>bridgeDown||!map.slots.bridge.downOnly.includes(l.id));
}

/** Views are global. The continuous flat floor and ring subscriptions stay
 * available while the host streams its choice of districts and laydowns. */
export function interestFor(world:Pick<ReturnType<typeof buildWorks>,"interest">,active:readonly string[]):Interest {
  const requested=new Set(active);
  for(const id of requested)if(!world.interest.areas.some(a=>a.zone===id))throw new Error("No built Works district "+id);
  return interestSchema.parse({areas:world.interest.areas.filter(a=>
    a.zone==="documents"||requested.has(a.zone??"")||
    a.zone==="works-transit"||a.zone?.startsWith("lane-")||
    (a.zone===forge&&a.level===levelNames[yard]&&requested.has(dig)&&!world.interest.areas.some(v=>v.zone==="works-transit")))});
}

export function poweredFixtures(world:ReturnType<typeof buildWorks>,openCircuits:ReadonlySet<string>,offTowers:ReadonlySet<string>){
  const {lights,map:{lightSources:s}}=world;
  return [
    ...s.hardWired.filter(l=>!openCircuits.has(l.circuit)).flatMap(l=>lights[l.id]??[]),
    ...s.selfPowered.filter(l=>!offTowers.has(l.id)).flatMap(l=>lights[l.id]??[])
  ];
}
