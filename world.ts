import {SERVER_FEATURES,CLIENT_FEATURES} from "../../moves-answer/packages/bim-sync/src/protocol-version";
import { DEFAULT_SETTINGS, executeCommand, spatialOcclusionOf, withUpgradePolicy, type Command, type ModelState, type Revision } from "../../moves-answer/packages/bim-kernel/src/index";
import {rayIntersectsAabb} from "../../moves-answer/packages/bim-kernel/src/spatial-occlusion";
import {checkSweptPath,type PathObstacle} from "../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { bayCommands,BAY_TRIM_HALF_MM } from "./mech/safety";

export const YARD = { w: 76000, h: 64000 };
import {chainMoveScene} from "../../moves-answer/packages/bim-lint/src/moves";
import {partDefinition,siteOf} from "../../moves-answer/packages/bim-kernel/src/index";
import {CIVIL_PACK} from "../../moves-answer/packages/bim-pack-civil/src/pack";
import {PackSet,bindModelPacks} from "../../moves-answer/packages/bim-kernel/src/packs";
import {lowBridgeCommands,obstacleFromBody} from "./mech/bridge";
import {dressYard} from "./world-dress";
import {MACHINE_SPECS,toVehicle} from "./machines/spec";
import {buildShed,SHED,shedExit,shedObstacles,shedSight,type ShedPlacement} from "./world-shed";
import {chairObstacles} from "./avatar/wheelchair";
export const SHED_ANNEX_PLACEMENT:ShedPlacement={origin:{x:50000,y:0},rotationDeg:270};
export const SHED_TRANSFER_START={x:32000,y:0}; // Teal loading apron.
// Computed inside buildWorldCore() to avoid circular-import TDZ/undefined with mech/safety.ts under ESM code splitting.
export const BLOCKS:{id:string;x:readonly [number,number];y:readonly [number,number];kind:"stack"}[]=[
 {id:"stack-sw",x:[-26200,-14000],y:[-28400,-26000],kind:"stack"},
 {id:"stack-se",x:[14000,26200],y:[-28400,-26000],kind:"stack"},
 {id:"stack-nw",x:[-27240,-24800],y:[7800,20000],kind:"stack"},
 {id:"stack-ne",x:[24800,27240],y:[7800,20000],kind:"stack"}
];
const civil=PackSet.create([CIVIL_PACK]);
const railSightCache=new WeakMap<ModelState,readonly PathObstacle[]>();
function part(id:string,x:number,y:number,z:number,w:number,d:number,h:number):Command {
 return {type:"place_part",partId:id,typeId:id+"-type",levelId:"yard",position:{x,y},mark:id,
  partType:partDefinition("CROSSDOCK", {typeName:id,category:"generic",typeParams:[],typeValues:{},instanceParams:[],connectors:[],
   geometry:[{kind:"box",center:[0,0,z+h/2],size:[w,d,h]}],symbol:[{kind:"rect",center:[0,0],size:[w,d]}],tagFields:["mark"],source:{kind:"builtin",libraryVersion:"crossdock-8"}})};
}
function apply(m:ModelState,c:Command):ModelState {
 const r=withUpgradePolicy((feature)=>feature==="documents:sheet_markups" || (SERVER_FEATURES.includes(feature)&&CLIENT_FEATURES.includes(feature)),()=>executeCommand(m,c));
 if(!r.ok) throw new Error(`${c.type}: ${r.error.code} ${r.error.message}`);
 return r.model;
}
function wall(id:string,x1:number,y1:number,x2:number,y2:number,t:number,h:number,label=id) {
 return {wallId:id,start:{x:x1,y:y1},end:{x:x2,y:y2},thicknessMm:t,heightMm:h,wallType:label};
}
export function buildWorldCore():ModelState {
 const portalJambHalfMm=BAY_TRIM_HALF_MM+30;
 const m0:ModelState={modelId:"crossdock-8",revision:0 as Revision,elements:{},connections:[],settings:DEFAULT_SETTINGS};
 const walls:any[]=[];
 // Yard enclosure. Centre lines meet at corners to close sight slits.
 walls.push(wall("fence-s",-38000,-32000,38000,-32000,180,3000));
 walls.push(wall("fence-n",-38000,32000,38000,32000,180,3000));
 walls.push(wall("fence-w",-38000,-32000,-38000,32000,180,3000));
 // A permanent 7 m transfer gate lines up with the annex bay-1 door at y=0.
 walls.push(wall("fence-e-south",38000,-32000,38000,-3500,180,3000));
 walls.push(wall("fence-e-north",38000,3500,38000,32000,180,3000));
 // Four true shell stacks and the active Boxed In northwest bay.
 const shell=(id:string,x0:number,y0:number,x1:number,y1:number,z:number)=> {
 walls.push(wall(id+"-s",x0,y0,x1,y0,200,z,id+" south"),wall(id+"-n",x0,y1,x1,y1,200,z,id+" north"),
 wall(id+"-w",x0,y0,x0,y1,200,z,id+" west"),wall(id+"-e",x1,y0,x1,y1,200,z,id+" east"));
 };
 for(const b of BLOCKS)shell(b.id,b.x[0],b.y[0],b.x[1],b.y[1],7800);
 shell("foundation",-9000,2000,9000,14000,1200);
 for(const x of [-16000,16000]){
   for(const side of [-1,1]){
     const xx=x+4000*side;
     walls.push(wall("tunnel-"+x+"-"+side,xx,-6000,xx,8000,160,4500));
     for(const y of [-6000,8000])walls.push(wall("jamb-"+x+"-"+side+"-"+y,x+side*portalJambHalfMm,y,xx,y,120,4500));
   }
 }
 // Real split-wall doors on the dock. A wardrobe of clear gaps avoids solid hosted doors.

 const officeWalls=[
 wall("office-s",-6000,3000,6000,3000,200,3200,"office opaque south"),
 wall("office-n",-3600,8000,3600,8000,200,3200),
 wall("office-nw",-6000,8000,-4800,8000,200,3200),
 wall("office-ne",4800,8000,6000,8000,200,3200),
 wall("switch-nw",-5000,13000,-600,13000,160,3200),
 wall("switch-ne",600,13000,5000,13000,160,3200),
 wall("partition",0,5500,0,8000,100,3200,"Office divider"),
 wall("office-w",-6000,3000,-6000,8000,200,3200,"office opaque west"),
 wall("office-e",6000,3000,6000,8000,200,3200,"office opaque east")
 ];
 for(const x of [-5000,5000])for(const y of [8000,11100])officeWalls.push(wall("switch-"+x+"-"+y,x,y,x,y+1900,160,3200));
 for(const x of [-9000,9000])for(const [a,b] of [[2000,3500],[5300,14000]] as const)officeWalls.push(wall("rail-"+x+"-"+a,x,a,x,b,100,1100));
 for(const [a,b] of [[-9000,-7500],[-3230,3230],[7500,9000]] as const)officeWalls.push(wall("rail-s-"+a,a,2000,b,2000,100,1100));
 for(const [a,b] of [[-9000,-1000],[1000,9000]] as const)officeWalls.push(wall("rail-n-"+a,a,14000,b,14000,100,1100));
 const openings:any[]=[{openingId:"third-pane",wallId:"partition",kind:"window",offsetMm:1200,widthMm:1145,heightMm:1800,mark:"W"}];
 for(const id of ["office-w","office-e"])for(let i=0;i<3;i++)openings.push({openingId:id+"-pane-"+i,wallId:id,kind:"window",offsetMm:1300+i*1200,widthMm:1145,heightMm:1800,mark:"W"});
 for(let i=0;i<9;i++) openings.push({openingId:`office-s-window-${i+1}`,wallId:"office-s",kind:"window",offsetMm:1200+i*1200,widthMm:1145,heightMm:1800,mark:"W"});
 const levels=[{type:"create_level",levelId:"yard",name:"Yard",elevationMm:0} as Command,
 {type:"create_level",levelId:"dock",name:"Dock",elevationMm:1200} as Command,
 {type:"create_level",levelId:"mezzanine",name:"Mezzanine",elevationMm:5200} as Command];
 bindModelPacks(m0.modelId,civil);
 let model=m0; for(const c of levels) model=apply(model,c);
 model=apply(model,{type:"add_architecture",levelId:"yard",walls,rooms:[],openings:[],casework:[]} as Command);
 model=apply(model,{type:"add_architecture",levelId:"dock",walls:officeWalls,rooms:[],openings,casework:[]} as Command);
 const slab=(id:string,levelId:string,x:number,a:number,b:number)=>apply(model,{type:"create_element",kind:"slab",elementId:id,levelId,placement:{kind:"area",outline:[{x:-x,y:a},{x,y:a},{x,y:b},{x:-x,y:b}]},size:{thicknessMm:150}} as Command);
 model=slab("dock-deck","dock",9000,2000,14000);
 model=slab("gallery","mezzanine",4000,3000,7000);
 model=apply(model,{type:"add_architecture",levelId:"mezzanine",walls:[wall("gallery-s",-4000,3000,4000,3000,160,3200),wall("gallery-w",-4000,3000,-4000,7000,160,3200),wall("gallery-e",4000,3000,4000,7000,160,3200)],openings:Array.from({length:6},(_,i)=>({openingId:"gallery-window-"+i,wallId:"gallery-s",kind:"window",offsetMm:1000+i*1200,widthMm:1145,heightMm:1800,mark:"G"})),rooms:[],casework:[]} as Command);
 for(const c of [...bayCommands(),...lowBridgeCommands("yard",{x:0,y:-18000})])model=apply(model,c);
 // Guardrail geometry is authored as independent posts and rails. The two
 // 1.3 m clear pedestrian openings are kept free of both members and posts.
 // The lower rail crosses the machine chassis band, while its 1.1 m upper rail
 // remains visible without blocking sight at standing eye height.
 const railY=20000, railStart=-38000, railEnd=38000;
 const gaps:[number,number][]=[[-14650,-13350],[13350,14650]];
 for(let x=railStart;x<=railEnd;x+=2000) {
   if(gaps.some(([a,b])=>x>=a&&x<=b))continue;
   model=apply(model,part(`north-rail-post-${x}`,x,railY,50,120,120,1100));
 }
 for(const [a,b] of gaps)for(const x of [a-60,b+60])
  model=apply(model,part(`north-rail-post-${x}`,x,railY,50,120,120,1100));
 const spans:[number,number][]=[]; let cursor=railStart;
 for(const [a,b] of gaps){spans.push([cursor,a]);cursor=b;} spans.push([cursor,railEnd]);
 for(const [i,[a,b]] of spans.entries()) {
   if(b-a<300)continue;
   model=apply(model,part(`north-rail-lower-${i}`,(a+b)/2,railY,50,b-a,80,400));
   model=apply(model,part(`north-rail-upper-${i}`,(a+b)/2,railY,550,b-a,80,80));
 }
 for(const x of [-16000,16000])for(const y of [-6000,8000])for(const side of [-1,1])model=apply(model,part("trim-"+x+"-"+y+"-"+side,x+side*(portalJambHalfMm-30),y,0,62,120,4500));
 for(const x of [-8000,8000])for(const y of [-21800,-14200])model=apply(model,part("rack-post-"+x+"-"+y,x,y,0,400,400,4200));
 for(const x of [-7000,7000])model=apply(model,part(x<0?"wl-w":"wl-e",x,-9000,0,380,380,4200));
 const landXml='<LandXML version="1.2"><Units><Metric linearUnit="meter"/></Units><Surfaces><Surface name="Apron"><Definition surfType="TIN"><Pnts><P id="1">20 -38 0</P><P id="2">20 38 0</P><P id="3">32 38 -0.3</P><P id="4">32 -38 -0.3</P></Pnts><Faces><F>1 2 3</F><F>1 3 4</F></Faces></Definition></Surface></Surfaces></LandXML>';
 model=apply(model,{type:"civil.import_landxml_surfaces",landXml,levelId:"yard",roles:{Apron:"proposed"}} as unknown as Command);
 // RF3 stores paint on the yard datum; the game never receives physical paving.
 const decals=siteOf(dressYard(model)).visualContext?.decals??[];
 return apply(model,{type:"set_site_visual_context",decals} as Command);
}
export function certifyShedAnnexRoutes(shed:ModelState,yard:ModelState) {
 const yardOnly={...yard,elements:Object.fromEntries(Object.entries(yard.elements).filter(([id])=>!id.startsWith("shed-")))};
 const externalObstacles=obstaclesFromModel(yardOnly);
 return Object.values(MACHINE_SPECS).map(spec=>{
  const result=shedExit(shed,toVehicle(spec),undefined,{externalObstacles});
  return {rig:spec.type,state:result.state,basis:result.basis,ref:result.ref,reason:result.reason,
   obstacle:result.firstContact?.obstacle};
 });
}
export function certifyShedTransferRoutes(shed:ModelState,yard:ModelState) {
 const spawn=shed.elements[SHED.spawnId];
 if(spawn?.kind!=="room"||spawn.outline.length!==4) return Object.values(MACHINE_SPECS).map(spec=>({
  rig:spec.type,state:"not-proven" as const,basis:"game-rule" as const,reason:"Missing annex spawn marker"}));
 const spawnPoint=spawn.outline.reduce((p,q)=>({x:p.x+q.x/4,y:p.y+q.y/4}),{x:0,y:0});
 const start={...SHED_TRANSFER_START,headingDeg:Math.atan2(spawnPoint.y-SHED_TRANSFER_START.y,spawnPoint.x-SHED_TRANSFER_START.x)*180/Math.PI};
 const length=Math.hypot(spawnPoint.x-start.x,spawnPoint.y-start.y);
 const yardOnly={...yard,elements:Object.fromEntries(Object.entries(yard.elements).filter(([id])=>!id.startsWith("shed-")))};
 const candidate={...yardOnly,elements:{...yardOnly.elements,...shed.elements}};
 const obstacles=obstaclesFromModel(candidate);
 return Object.values(MACHINE_SPECS).map(spec=>{
  const result=checkSweptPath({vehicle:toVehicle(spec),start,segments:[{kind:"straight",length}],obstacles});
  return {rig:spec.type,state:result.state,basis:result.state==="not-proven"?"game-rule" as const:"certified" as const,
   firstContact:result.firstContact?.obstacle,
   minimumClearanceMm:result.clearance.length?Math.min(...result.clearance.map(q=>q.lower)):undefined};
 });
}
export function buildWorld():ModelState {
 const yard=buildWorldCore(),shed=buildShed(SHED_ANNEX_PLACEMENT);
 const routeChecks=certifyShedAnnexRoutes(shed,yard);
 const routeClear=routeChecks.every(r=>r.state==="clear"&&r.basis==="certified");
 if(!routeClear)return yard;
 for(const id of Object.keys(shed.elements))if(yard.elements[id])throw new Error(`Shed annex ID collides with yard: ${id}`);
 const transferChecks=certifyShedTransferRoutes(shed,yard);
 if(!transferChecks.every(r=>r.state==="clear"&&r.basis==="certified"))return yard;
 return {...yard,elements:{...yard.elements,...shed.elements}};
}
export function foamCommand(id:string,a:{x:number;y:number},b:{x:number;y:number}):Command {
 return {type:"add_architecture",levelId:"yard",walls:[{wallId:id,start:a,end:b,thicknessMm:120,heightMm:1800,wallType:"game-rule foam wall"}],rooms:[],openings:[],casework:[]} as Command;
}
export function obstaclesFromModel(model:ModelState):PathObstacle[] {
 const obstacles:PathObstacle[]=[];
 const entries=Object.entries(model.elements),hasShed=entries.some(([id])=>id.startsWith("shed-"));
 const yard={...model,elements:Object.fromEntries(entries.filter(([id])=>!id.startsWith("shed-")))};
 const shed=hasShed?{...model,elements:Object.fromEntries(entries.filter(([id])=>id.startsWith("shed-")))}:undefined;
 // Preserve authored solid walls, including the jamb IDs used by the fitted
 // bay rigs. Only hosts with actual openings need the split-wall reader.
 const hosts=new Set<string>();
 for(const e of Object.values(yard.elements))if(e.kind==="opening")hosts.add(e.hostId);
 for(const [id,body] of chainMoveScene(yard,{partId:""},[],[]).obstacleBodies){
   const el=yard.elements[id];
   if(el?.kind!=="part"&&(el?.kind!=="wall"||hosts.has(id)))continue;
   if(id.startsWith("bay-") || id.startsWith("row-low-bridge-") || id==="d10-bridge-leaf" || id.startsWith("d10-scissor-"))continue;
   obstacles.push(...obstacleFromBody(id,body));
 }
 const architecture={...yard,elements:Object.fromEntries(Object.entries(yard.elements).filter(([,e])=>
   e.kind==="level"||(e.kind==="wall"&&hosts.has(e.id))||e.kind==="opening"))};
 for(const level of Object.values(architecture.elements))if(level.kind==="level")
   obstacles.push(...chairObstacles(architecture,{levelId:level.id}));
 if(shed)obstacles.push(...shedObstacles(shed));
 return obstacles;
}
export function transmittance(model:ModelState,a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}):number {
 const architecture=model.elements["shed-front"]?.kind==="wall"?shedSight(model,a,b):
  spatialOcclusionOf(model).rayTransmittance(a.x,a.y,a.z,b.x,b.y,b.z);
 if(!architecture)return 0;
 let rails=railSightCache.get(model);
 if(!rails){
  // IFC assigns fresh element IDs but retains each part's authored mark.
  // Select by that mark and intersect only the solids in this model, including
  // for round-trip diagnostics. Never borrow the native rail geometry.
  const railIds=new Set(Object.entries(model.elements).filter(([,e])=>e.kind==="part"&&e.mark?.startsWith("north-rail-")).map(([id])=>id));
  rails=obstaclesFromModel(model).filter(o=>railIds.has(o.id.replace(/#\d+$/,"")));
  railSightCache.set(model,rails);
 }
 const dx=b.x-a.x,dy=b.y-a.y,rad=Math.PI/180;
 for(const o of rails){
  if(o.kind!=="box")continue;
  const h=-(o.rotDeg??0)*rad,C=Math.cos(h),S=Math.sin(h),cx=(o.x[0]+o.x[1])/2,cy=(o.y[0]+o.y[1])/2;
  const x=a.x-cx,y=a.y-cy;
  if(rayIntersectsAabb(o.x[0],o.x[1],o.y[0],o.y[1],o.z[0],o.z[1],
    cx+C*x-S*y,cy+S*x+C*y,a.z,C*dx-S*dy,S*dx+C*dy,b.z-a.z))return 0;
 }
 return architecture;
}
