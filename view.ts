import * as T from "three";
import {setup,retire,foamWall,effect} from "./render/index";
import type {QualityPreset} from "./render/quality";
import {mountYard,worksMixer} from "./render/yard-rig";
import {registerSharedMaterials} from "./render/provenance";
import {buildModelScene,setTowerPower,syncBayLeafProjection,type ModelScene} from "./render/model-scene";
import {mapMetersToScene,setMapCameraFocus,type MapPointMeters} from "./render/game-camera";
import {shedDoorLeaves,shedParkedAngles} from "./world-shed";
import {duration as serviceTicks} from "./prix/pit";
import {MACHINE_SPECS} from "./machines/spec";
import {PADS,PICKUP} from "./game";
import {DIG_SITE} from "./dig/site";
import {doorViews,portals} from "./mech/safety";
import {effectiveFov} from "./access/settings";
import type {Match} from "./spine/contract";
import {readBox} from "./mech/toys/solids";
import {createWorksView,WORKS_LOBBY_CAMERA} from "./works-view";
import {CHAIR_VISUAL} from "./chair";
import {dressCourse} from "./prix/track";
import {raceFeedback} from "./render/race-feedback";
import {crossdockToyboxView} from "./toybox/crossdock-visual";
import {fleet,cab,bed} from "./spine/boarding";
import {getCrewKit,getCrewViewCtor,crewSpec} from "./crew";
import type {CrewKit} from "./avatar/runtime";
import type {CrewView} from "./crew-view";
const machineForCrew=(c:Match["crews"][number])=>MACHINE_SPECS[c.def.type];
const team=[0xff802f,0x1ee5d1],V=(x:number,y:number,z:number)=>new T.Vector3(x/1000,z/1000,-y/1000);
function paint(w:number,h:number,fn:(g:CanvasRenderingContext2D)=>void){
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;fn(canvas.getContext("2d")!);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
function asphalt(){
 const t=paint(1024,1024,g=>{
  g.fillStyle="#3c4048";g.fillRect(0,0,1024,1024);
  let v=1999;const rand=()=>((v=Math.imul(v,16807)>>>0)/4294967296);
  for(let i=0;i<105000;i++){g.fillStyle=rand()<.55?"#17191f44":"#b7b4a826";g.fillRect(rand()*1024,rand()*1024,1+rand()*3,1+rand()*3)}
  for(let i=0;i<16;i++){g.strokeStyle="#191a1d33";g.lineWidth=1.5;g.beginPath();g.moveTo(0,rand()*1024);for(let k=0;k<11;k++)g.lineTo(100*k,450+rand()*130);g.stroke()}
 });t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(14,12);return t;
}
export function createView(canvas:HTMLCanvasElement,tier:QualityPreset|"auto",m:Match){
 const worksMap=m.state.options?.map==="works";
 const crewKit=getCrewKit(),CrewViewCtor=getCrewViewCtor();
 let crewView:CrewView|undefined=crewKit&&CrewViewCtor?new CrewViewCtor(crewKit):undefined;
 const renderer=new T.WebGLRenderer({canvas,antialias:tier==="standard",powerPreference:"high-performance",logarithmicDepthBuffer:worksMap});
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.shadowMap.type=T.PCFShadowMap;
 const scene=new T.Scene(),ownedObjects=new Set<T.Object3D>();
 const own=<O extends T.Object3D>(o:O):O=>{scene.add(o);ownedObjects.add(o);return o;};
 const retireOwned=(...objects:T.Object3D[])=>{retire(scene,...objects);for(const o of objects)ownedObjects.delete(o);};
 const puddles=new T.Group();puddles.name="wet-puddle-decals";
 if(!worksMap)for(const [i,[x,y,w,h,turn]] of [[-22000,-15000,3.4,1.5,-.16],[14500,-19000,2.7,1.2,.24],[-7000,21500,2.9,1.25,-.3],[29500,6000,2.4,1.1,.35]].entries()){
  const water=new T.Mesh(new T.CircleGeometry(1,28),new T.MeshStandardMaterial({color:0x567d88,metalness:.24,roughness:.14,transparent:true,opacity:.56,depthWrite:false}));
  water.rotation.x=-Math.PI/2;water.rotation.z=turn;water.scale.set(w/2,h/2,1);water.position.set(x/1000,.014,-y/1000);
  water.userData.planarReflection=true;water.userData.planarReflectionId="yard-puddle-"+i;
  water.userData.planarReflectionNormal={x:0,y:1,z:0};water.userData.planarReflectionOpacity=.24;water.userData.planarReflectionRoughness=.16;
  effect(water,"yard-dressing");puddles.add(water);
 }
 if(!worksMap)own(puddles);
 const gfx=setup(renderer,scene,m.model,worksMap?[]:undefined,tier,worksMap?"works":"crossdock");
 const cam=[0,1].map(()=>new T.PerspectiveCamera(64,1,.08,worksMap?1700:320));
 const worksView=worksMap?createWorksView(worksMixer):undefined;
 if(worksView)own(worksView.group);
 const steel=new T.MeshStandardMaterial({color:0x34495a,metalness:.54,roughness:.48});
 const gold=new T.MeshStandardMaterial({color:0xe5a02a,roughness:.62});
 function box(parent:T.Object3D,w:number,h:number,d:number,at:T.Vector3,mat:T.Material,id=""){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),mat);o.position.copy(at);o.castShadow=o.receiveShadow=true;
  if(id)o.userData.elementId=id;else effect(o,"machine-detail");parent.add(o);return o;
 }
function chairPiece(parent:T.Object3D,geometry:T.BufferGeometry,material:T.Material,name:string){
 const o=new T.Mesh(geometry,material);o.name=name;o.castShadow=o.receiveShadow=true;effect(o,"crew-avatar");parent.add(o);return o;
}
function wheelchair(color:number){
 const g=new T.Group();g.name="crew-wheelchair";
 const width=(CHAIR_VISUAL.footprintYBoundsMm[1]-CHAIR_VISUAL.footprintYBoundsMm[0])/1000;
 const minX=CHAIR_VISUAL.footprintXBoundsMm[0]/1000,maxX=CHAIR_VISUAL.footprintXBoundsMm[1]/1000;
 const frame=new T.MeshStandardMaterial({color:0x536674,metalness:.66,roughness:.36});
 const rubber=new T.MeshStandardMaterial({color:0x1c2428,roughness:.86});
 const seat=new T.MeshStandardMaterial({color:0x273640,roughness:.8});
 const vest=new T.MeshStandardMaterial({color,roughness:.78});
 const reflective=new T.MeshStandardMaterial({color:0xffedc1,roughness:.56});
 const driveRadius=CHAIR_VISUAL.driveWheelDiameterMm/2000,driveZ=CHAIR_VISUAL.driveWheelCentersYmm[1]/1000;
 const seatTop=CHAIR_VISUAL.seatHeightMm/1000;
 const casterRadius=CHAIR_VISUAL.casterDiameterMm/2000;
 for(const side of [-1,1]){
  const lateral=CHAIR_VISUAL.driveWheelCentersYmm[side<0?0:1]/1000;
  const wheel=chairPiece(g,new T.CylinderGeometry(driveRadius,driveRadius,.08,32),rubber,"chair-drive-wheel");wheel.rotation.x=Math.PI/2;wheel.position.set(0,driveRadius, lateral);
  const rim=chairPiece(g,new T.TorusGeometry(driveRadius*.72,.024,8,32),frame,"chair-drive-rim");rim.position.set(0,driveRadius,side*(driveZ+.045));
  const casterPoint=CHAIR_VISUAL.casterCentersMm[side<0?0:1]!;
  const casterX=casterPoint[0]/1000,casterZ=-casterPoint[1]/1000;
  const fork=chairPiece(g,new T.BoxGeometry(.08,.28,.065),frame,"chair-caster-fork");fork.position.set(casterX,.19,casterZ);
  const caster=chairPiece(g,new T.CylinderGeometry(casterRadius,casterRadius,.052,20),rubber,"chair-caster");caster.rotation.x=Math.PI/2;caster.position.set(casterX,.075,casterZ);
  const support=chairPiece(g,new T.BoxGeometry(.065,.62,.065),frame,"chair-back-support");support.position.set(minX*.52,.69,side*(width*.36));support.rotation.z=-.12;
  const arm=chairPiece(g,new T.BoxGeometry(.46,.065,.08),frame,"chair-arm");arm.position.set(-.04,.93,side*width*.38);
  const hand=chairPiece(g,new T.SphereGeometry(.082,12,10),new T.MeshStandardMaterial({color:0xd6c49c,roughness:.76}),"chair-rider-hand");hand.position.set(-.08,.69,side*width*.49);
 }
 const base=chairPiece(g,new T.BoxGeometry(.48,.09,width*.78),frame,"chair-frame");base.position.set(-.03,seatTop-.17,0);
 const cushion=chairPiece(g,new T.BoxGeometry(.52,.14,width*.82),seat,"chair-seat");cushion.position.set(-.08,seatTop-.07,0);
 const back=chairPiece(g,new T.BoxGeometry(.105,.58,width*.82),seat,"chair-backrest");back.position.set(minX*.47,seatTop+.29,0);back.rotation.z=-.11;
 const footplateX=(CHAIR_VISUAL.footplateXBoundsMm[0]+CHAIR_VISUAL.footplateXBoundsMm[1])/2000;
 const footplateLength=(CHAIR_VISUAL.footplateXBoundsMm[1]-CHAIR_VISUAL.footplateXBoundsMm[0])/1000;
 const footplateWidth=2*CHAIR_VISUAL.footplateHalfWidthMm/1000;
 const footplate=chairPiece(g,new T.BoxGeometry(footplateLength,.055,footplateWidth),frame,"chair-footplate");footplate.position.set(footplateX,.13,0);
 const tread=chairPiece(g,new T.BoxGeometry(footplateLength*.84,.035,footplateWidth*.84),rubber,"chair-footrest-pad");tread.position.set(footplateX,.16,0);
 const torso=chairPiece(g,new T.BoxGeometry(.35,.44,.43),vest,"chair-rider-torso");torso.position.set(-.13,seatTop+.36,0);torso.rotation.z=-.14;
 const stripe=chairPiece(g,new T.BoxGeometry(.37,.055,.445),reflective,"chair-rider-reflective-band");stripe.position.set(-.128,seatTop+.38,0);stripe.rotation.z=-.14;
 const head=chairPiece(g,new T.SphereGeometry(.16,18,14),reflective,"chair-rider-head");head.position.set(-.11,seatTop+.69,0);
 const hardhat=chairPiece(g,new T.SphereGeometry(.18,18,8,0,Math.PI*2,0,Math.PI/2),new T.MeshStandardMaterial({color:0xffc653,roughness:.42}),"chair-rider-hardhat");hardhat.position.set(-.11,seatTop+.80,0);
 g.userData.footprintMm={x:CHAIR_VISUAL.footprintXBoundsMm,y:CHAIR_VISUAL.footprintYBoundsMm};
 return g;
}
 const flat=(color:number)=>new T.MeshBasicMaterial({color});
 const white=flat(0xffedba),lime=flat(0xbfff63);
 let ring:T.Mesh|undefined;
 if(!worksMap){
 const groundShape=new T.Shape();
 groundShape.moveTo(-72,-57);groundShape.lineTo(76,-57);groundShape.lineTo(76,57);groundShape.lineTo(-72,57);groundShape.closePath();
 const pad=DIG_SITE.pad,x0=(pad.x-pad.halfX)/1000,x1=(pad.x+pad.halfX)/1000,y0=(pad.y-pad.halfY)/1000,y1=(pad.y+pad.halfY)/1000;
 const cut=new T.Path();cut.moveTo(x0,y0);cut.lineTo(x0,y1);cut.lineTo(x1,y1);cut.lineTo(x1,y0);cut.closePath();groundShape.holes.push(cut);
 const ground=new T.Mesh(new T.ShapeGeometry(groundShape),new T.MeshStandardMaterial({map:asphalt(),roughness:.83}));
 ground.rotation.x=-Math.PI/2;ground.position.y=-.014;ground.receiveShadow=true;effect(ground,"yard-dressing");own(ground);
 function marking(x:number,y:number,w:number,d:number,t:T.Texture){
  const o=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:t,transparent:true,opacity:.88,depthWrite:false}));
  o.rotation.x=-Math.PI/2;o.position.copy(V(x,y,5));effect(o,"yard-dressing");own(o);return o;
 }
 PADS.forEach((p,i)=>marking(p.x,p.y,8,8,paint(512,512,g=>{
  g.strokeStyle=g.fillStyle=i?"#23dbc8":"#ff8032";g.lineWidth=14;g.strokeRect(8,8,496,496);
  g.font="900 82px Helvetica";g.textAlign="center";g.fillText(i?"TEAL":"AMBER",256,246);g.font="bold 42px Helvetica";g.fillText("DELIVER",256,310);
  for(let x=15;x<480;x+=32){g.fillRect(x,28,19,50);g.fillRect(x,434,19,50)}
 })));
 ring=marking(0,-4000,8.4,8.4,paint(512,512,g=>{g.strokeStyle="#ffe77e";g.lineWidth=14;g.setLineDash([44,21]);g.beginPath();g.arc(256,256,247,0,Math.PI*2);g.stroke()}));
 const stripes=paint(1024,256,g=>{g.fillStyle="#fbd46a";for(let i=0;i<1024;i+=128)g.fillRect(i,84,76,80)});
 for(const y of [-11900,-18200,-24400])marking(0,y,68,.48,stripes);
 for(const p of portals){
  const sign=paint(512,100,g=>{g.fillStyle="#18222c";g.fillRect(0,0,512,100);g.fillStyle="#ffc459";g.font="900 70px Helvetica";g.textAlign="center";g.fillText(p.id.includes("-w-")?"WEST   01":"EAST   02",256,75)});
  const panel=new T.Mesh(new T.PlaneGeometry(4.6,.9),new T.MeshBasicMaterial({map:sign}));panel.position.copy(V(p.x,p.y,4900));if(p.y>0)panel.rotation.y=Math.PI;effect(panel,"yard-dressing");own(panel);
  const band=paint(512,96,g=>{g.fillStyle="#203443";g.fillRect(0,0,512,96);g.fillStyle="#ffba66";g.font="bold 61px Helvetica";g.fillText("BAY  "+(p.y<0?"S":"N"),32,68);for(let i=0;i<5;i++)g.fillRect(325+i*35,12,20,72)});
  for(const side of [-1,1]){
   const plate=new T.Mesh(new T.PlaneGeometry(6.8,1.25),new T.MeshBasicMaterial({map:band}));
   plate.position.copy(V(p.x+side*4085,p.y<0?-2100:4200,3300));plate.rotation.y=side*Math.PI/2;effect(plate,"yard-dressing");own(plate);
  }
 }
 // Visual cues for the dock and gallery level transitions.
 const steps=paint(256,256,g=>{g.fillStyle="#27333d";g.fillRect(0,0,256,256);g.fillStyle="#ffcd69";for(let r=12;r<240;r+=29)g.fillRect(r,8,12,240)});
 for(const side of [-1,1]){
  marking(side*10300,4400,2.2,1.8,steps);
  marking(side*8100,4400,1.6,1.6,steps).position.y=1.214;
  marking(side*4200,7100,.99,1.34,steps).position.y=1.214;
  marking(side*3250,6300,1,1.25,steps).position.y=5.214;
 }
 for(const x of [-8000,8000]){
  const board=paint(768,90,g=>{g.fillStyle="#16202a";g.fillRect(0,0,768,90);g.fillStyle="#ffd171";g.font="900 63px Helvetica";g.textAlign="center";g.fillText("↓   3.60 m   ↓",384,68);for(let i=0;i<6;i++){g.fillRect(7+i*29,9,12,72);g.fillRect(599+i*29,9,12,72)}});
  for(const side of [-1,1]){
   const plate=new T.Mesh(new T.PlaneGeometry(7.46,.53),new T.MeshBasicMaterial({map:board}));
   plate.position.copy(V(x+side*604,-18000,3900));plate.rotation.y=side*Math.PI/2;effect(plate,"yard-dressing");own(plate);
  }
 }
 }
 const prix=m.state.prix?dressCourse(m.state.prix):null;
 const feedback=prix&&canvas.id==="scene"?raceFeedback(canvas):undefined;
 if(prix)own(prix.group);
 const rolling=m.state.rolling;
 if(rolling)own(rolling.group);
 const crossdockToys=m.state.crossdockToybox?crossdockToyboxView(m):null;
 if(crossdockToys)own(crossdockToys.group);
 const labels=new Map<string,T.Sprite>(),actors=new Map<string,T.Group>(),doors=new Map<string,T.Mesh>(),foam=new Map<string,T.Group>();
 function flag(txt:string,i:number){
  const t=paint(384,68,g=>{g.fillStyle="#07121ddb";g.fillRect(0,0,384,68);g.fillStyle=i?"#40f6db":"#ffad63";g.fillRect(0,0,12,68);g.font="bold 37px Helvetica";g.textAlign="center";g.fillText(txt,192,49)});
  const o=new T.Sprite(new T.SpriteMaterial({map:t,depthWrite:false}));o.scale.set(3,.53,1);own(o);return o;
 }
 const contact=paint(256,128,g=>{
  g.filter="blur(11px)";g.fillStyle="#060812ce";g.fillRect(30,24,196,80);
 });
 function buildActor(c:Match["crews"][number],park=false){
  const spec=MACHINE_SPECS[c.def.type];
  const entry=park?undefined:m.state.prix?.runners.find((r:any)=>r.c===c);
  const g=c.def.type==="chair"&&!crewView?wheelchair(team[c.team]):new T.Group();
  if(spec||c.def.type==="mixer")mountYard(g,c,team[c.team],entry?.parts);
  if(spec){
   const ranges=spec.parts.filter(part=>part.swept).map(part=>part.bounds);
   const rear=Math.min(...ranges.map(l=>l.x[0])),nose=Math.max(...ranges.map(l=>l.x[1])),width=Math.max(...ranges.map(l=>l.y[1]-l.y[0]));
   const shadow=new T.Mesh(new T.PlaneGeometry((nose-rear)*.00138,width*.00186),new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));effect(shadow,"machine-detail");
   shadow.rotation.x=-Math.PI/2;shadow.position.set((rear+nose)/2000,.025,0);g.add(shadow);
  }
  else if(c.def.type!=="mixer"&&c.def.type!=="chair"&&!crewView) {
   const vest=new T.MeshStandardMaterial({color:team[c.team]});
   box(g,.42,.68,.44,new T.Vector3(0,1.11,0),vest);box(g,.45,.08,.46,new T.Vector3(0,1.18,0),white);
   for(const z of [-.13,.13])box(g,.2,.8,.18,new T.Vector3(0,.4,z),steel);
   const hat=new T.Mesh(new T.SphereGeometry(.215,12,10),white);hat.position.y=1.63;effect(hat,"crew-avatar");g.add(hat);
  }
  g.traverse(o=>{if(o instanceof T.Mesh){if(!o.userData.gfxEffect)effect(o,o.userData.partId?"machine-rig":"machine-detail");registerSharedMaterials(...(Array.isArray(o.material)?o.material:[o.material]));}});
  own(g);g.userData.rig=c.def.type;g.userData.serviceId=entry?.job?.end??entry?.receipt;
  gfx.markSceneDirty();
  if(park)return g;
  actors.set(c.id,g);if(!labels.has(c.id))labels.set(c.id,flag(c.id.toUpperCase(),c.team));
  if(crewView&&c.def.type!=="mixer")crewView.attach(g,c,crewSpec(c),machineForCrew(c));
  return g;
 }
 for(const c of m.crews)buildActor(c);
 const standby=new Map<string,T.Group>(),poolLabels=new Map<string,T.Sprite>();
 function marker(id:string,text:string,p:{x:number;y:number;z:number},height:number){
  if(!poolLabels.has(id))poolLabels.set(id,flag(text,1));
  const s=poolLabels.get(id)!;s.visible=true;s.position.set(p.x/1000,(p.z+height)/1000,-p.y/1000);
 }
 function pool(m:Match){
  const f=fleet(m);if(!f)return;
  for(const g of standby.values())g.visible=false;
  for(const s of poolLabels.values())s.visible=false;
  for(const rig of f.parked){
   if(!standby.has(rig.id))standby.set(rig.id,buildActor(rig,true));
   const g=standby.get(rig.id)!;g.visible=true;
   g.position.set(rig.pose.x/1000,rig.pose.z/1000,-rig.pose.y/1000);g.rotation.y=rig.pose.h*Math.PI/180;
   marker(rig.id,"FREE CAB",cab(rig),2150);
   if(rig.def.type==="flatbed")marker(rig.id+"/bed","RIDE",bed(rig,0),1500);
  }
  f.stations.forEach((p,i)=>marker("k"+i,"H / X / O",p,3050));
  f.cargo.forEach((item,i)=>{if(!item.owner)marker("i"+i,item.name,item.pose,950)});
 }
 let renderedModel=m.model,modelScene:ModelScene=buildModelScene(renderedModel);own(modelScene.group);
 const modelByName=new Map<string,T.Object3D>();
 function indexModelScene(){
  modelByName.clear();
  modelScene.group.traverse(o=>{if(o.name)modelByName.set(o.name,o)});
 }
 indexModelScene();
 function buildShedLeafGroup(model:Match["model"]){
  const group=new T.Group();group.name="annex-folded-door-leaves";
  for(const [id,q] of Object.entries(shedParkedAngles))if(model.elements[id]?.kind==="opening"){
   for(const leaf of shedDoorLeaves(model,id,q)){
    const panel=box(group,leaf.lengthMm/1000, (leaf.z[1]-leaf.z[0])/1000,leaf.thicknessMm/1000,
      V(leaf.centre.x,leaf.centre.y,(leaf.z[0]+leaf.z[1])/2),gold,leaf.doorId);
    panel.rotation.y=leaf.angleDeg*Math.PI/180;
   }
  }
  return group;
 }
 let shedLeafGroup=worksMap?undefined:buildShedLeafGroup(renderedModel);
 if(shedLeafGroup)own(shedLeafGroup);
 // Repose the original model meshes. The deck and gate are never duplicated
 // into the referee, and the painted edges follow the same accepted joints.
 const liftLinks:{bar:T.Mesh;side:number;stage:number;sign:number}[]=[];
 const liftPins:{pin:T.Mesh;side:number;stage:number}[]=[];
 function bindEquipment(){
  liftLinks.length=liftPins.length=0;
  const pieces=new Map<string,{mesh:T.Object3D;centre:T.Vector3;half:number}>();
  for(const id of ["d10-bridge-leaf","d10-scissor-platform","d10-scissor-gate-mezz","d10-scissor-gate-yard"]){
   if(!renderedModel.elements[id])continue;
   const mesh=modelScene.group.getObjectByName("model:"+id);
   if(!mesh)throw Error("Missing equipment mesh "+id);
   const b=readBox(renderedModel,id),[w,d,h]=b.size.map(x=>x/1000);
   pieces.set(id,{mesh,centre:V(...b.centre),half:w/2});
   if(id==="d10-scissor-platform"){
    // Three pairs of fixed-length links. Only the deck and the two gates
    // have model contacts. The cosmetic linkage follows the accepted lift.
    for(const side of [-1,1])for(let stage=0;stage<3;stage++){
     for(const sign of [-1,1]){
      const bar=box(mesh,2.23,.114,.072,new T.Vector3(),sign===1?gold:steel);
      liftLinks.push({bar,side,stage,sign});
     }
     const pin=new T.Mesh(new T.CylinderGeometry(.088,.088,.206,16),gold);
     pin.rotation.x=Math.PI/2;effect(pin,"machine-detail");mesh.add(pin);
     liftPins.push({pin,side,stage});
    }
   }
   if(id==="d10-bridge-leaf"){
    for(let i=-1;i<=1;i++)box(mesh,w-.08,.032,.12,new T.Vector3(0,-h/2,i*1.95),steel,id);
    for(let x=-w/2+.45;x<w/2;x+=1.4)box(mesh,.12,.038,d-.02,new T.Vector3(x,-h/2-.018,0),gold,id);
   }
   if(id.includes("gate"))continue;
   for(const sign of [-1,1]){
    box(mesh,w,.014,.085,new T.Vector3(0,h/2+.008,sign*(d/2-.11)),gold,id);
    for(let x=-w/2+.2;x<w/2;x+=.53)box(mesh,.28,.016,.085,new T.Vector3(x,h/2+.01,sign*(d/2-.11)),steel,id);
   }
  }
  return pieces;
 }
 let equipment=bindEquipment();
 function applyEquipmentPose(m:Match){
  for(const [id,{mesh,centre,half}] of equipment){
   const pose=m.mech.get(id);if(!pose)continue;
   mesh.position.copy(centre);
   if(id==="d10-bridge-leaf"){
    const a=pose.value*Math.PI/180;
    mesh.rotation.z=a;mesh.position.x+=half*(Math.cos(a)-1);mesh.position.y+=half*Math.sin(a);
   }else if(id.includes("gate"))mesh.visible=!pose.value;
   else{
    const height=pose.value/1000;
    mesh.position.y+=height;
    const rise=Math.max(0,height-.2)/3;
    for(const {bar,sign,side,stage} of liftLinks){
     bar.visible=rise>.01;
     bar.rotation.z=sign*Math.asin(rise/2.23);
     bar.position.set(0,-.1-(stage+.5)*rise,side*(.48+sign*.04));
    }
    for(const {pin,side,stage} of liftPins){
     pin.visible=rise>.01;
     pin.position.set(0,-.1-(stage+.5)*rise,side*.48);
    }
   }
  }
 }
 function syncModelScene(model:Match["model"]){
  if(model===renderedModel)return;
  const next=buildModelScene(model),nextLeaves=worksMap?undefined:buildShedLeafGroup(model);
  own(next.group);if(nextLeaves)own(nextLeaves);retireOwned(modelScene.group,...(shedLeafGroup?[shedLeafGroup]:[]));
  renderedModel=model;modelScene=next;shedLeafGroup=nextLeaves;indexModelScene();equipment=bindEquipment();gfx.markSceneDirty();
 }
 function syncWorksActors(m:Match,_time:number){
  if(!worksMap)return;
  const actors=m.state.worksYard?.actors??{};
  worksView?.syncActors(actors,cameraOptions.reduceMotion?0:m.tick/60);
  for(const [key,actor] of Object.entries(actors) as [string,any][]){
   if(key==="works-mixer")continue;
   const id=typeof actor.id==="string"?actor.id:key;
   if(m.state.prix&&id==="d10-bridge-leaf")continue;
   const mesh=modelByName.get("model:"+id);
   if(!mesh)continue;
   mesh.position.set(actor.x/1000,actor.z/1000,-actor.y/1000);
   mesh.rotation.set(0,actor.h*Math.PI/180,Number.isFinite(actor.tiltDeg)?actor.tiltDeg*Math.PI/180:0,"YXZ");
  }
 }
 const beacon=new T.Mesh(new T.OctahedronGeometry(.96),flat(0xffdf43));effect(beacon,"beacon");own(beacon);
 const beamMaterial=new T.MeshBasicMaterial({color:new T.Color().setRGB(4,3.2,.35),transparent:true,opacity:.48,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
 const beam=new T.Mesh(new T.CylinderGeometry(.14,.72,8.5,20,1,true),beamMaterial);effect(beam,"laser");own(beam);
 const foamTex=paint(64,64,g=>{g.fillStyle="#fff6da";g.fillRect(0,0,64,64)});
 const markers=new Map<string,T.Mesh>(),rays=new Map<string,T.Group>();
 const focused=new Map<number,{eye:T.Vector3;target:T.Vector3}>();
 let cameraOptions={fov:0,reduceMotion:false,yaw:0,pitch:0};
 const crewById=new Map<string,Match["crews"][number]>();
 const foamCrews=new Set<string>();
 const renderCameras:T.PerspectiveCamera[]=[];
 const _tmpLook=new T.Vector3();
 let lastAvatarFrameAt=0;
 function draw(m:Match,ids:string[],blackout:boolean,showroom=false){
  gfx.beginFrame();
  try{
  syncModelScene(m.model);
  crewById.clear();
  for(let idx=0;idx<m.crews.length;idx++)crewById.set(m.crews[idx]!.id,m.crews[idx]!);
  if(prix){
   const race=m.state.prix,watch=m.crews.findIndex(c=>c.id===ids[0]);prix.update(watch);
   const b=m.mech.get("d10-bridge-leaf"),s=race.signals[0];
   const angle=!race.shut(0)?0:Math.max(0,Math.min(1,(race.tick-s.due)/88,(s.until-race.tick)/88))*82;
   if(b)b.value=angle;
   else m.mech.set("d10-bridge-leaf",{elementId:"d10-bridge-leaf",kind:"toy-turn",value:angle,target:angle});
  }
  applyEquipmentPose(m);
  crossdockToys?.update();
  if(!worksMap){
   setTowerPower(modelScene,"wl-w",!m.state.towerOff?.["wl-w"]);
   setTowerPower(modelScene,"wl-e",!m.state.towerOff?.["wl-e"]);
  }
  const frameAt=performance.now(),frameDelta=lastAvatarFrameAt?Math.min(.05,Math.max(0,(frameAt-lastAvatarFrameAt)/1000)):0;
  lastAvatarFrameAt=frameAt;
  const avatarDelta=cameraOptions.reduceMotion?0:frameDelta,time=cameraOptions.reduceMotion?0:frameAt/1000;
  const worksShowroomSway=cameraOptions.reduceMotion?0:Math.sin(time*.055)*6;
  const crossdockShowroomSway=cameraOptions.reduceMotion?0:Math.sin(time*.18)*.8;
  syncWorksActors(m,time);pool(m);
  gfx.setAtmosphere(blackout?{lightingPreset:"night_blackout",exposureOffset:.65}:worksMap?{localTimeHours:15.7,exposureOffset:.04}:{localTimeHours:19.35,exposureOffset:-.16});
  gfx.frame(frameAt,ids.length,false);
  foamCrews.clear();
  if(m.state.foam)for(const f of m.state.foam)foamCrews.add(f.crew);
  const focusCrew=crewById.get(ids[0])!;
  for(let idx=0;idx<m.crews.length;idx++){
   const c=m.crews[idx]!;
   let g=actors.get(c.id)!;
   const running=m.state.prix?.runners[idx];
   if(g.userData.rig!==c.def.type||g.userData.serviceId!==(running?.job?.end??running?.receipt)){crewView?.detach(c.id);g.removeFromParent();ownedObjects.delete(g);retireOwned(g);g=buildActor(c)}
   if(showroom&&worksMap&&c.id===ids[0]){g.position.set(191,0,150);g.rotation.y=0;}
   else{g.position.set(c.pose.x/1000,c.pose.z/1000,-c.pose.y/1000);g.rotation.y=c.pose.h*Math.PI/180;}
   const label=labels.get(c.id)!;label.position.set(c.pose.x/1000,(c.pose.z+Math.max(c.mast, c.def.cab)+1150)/1000,-c.pose.y/1000);
   label.visible=!ids.includes(c.id)&&!showroom;
   if(prix){
    g.visible=ids.includes(c.id)||(!running.finish&&((m.tick<110&&focused.size>0)||Math.hypot(focusCrew.pose.x-c.pose.x,focusCrew.pose.y-c.pose.y)>17500));
    label.visible=label.visible&&g.visible;
   }
   if(g.userData.yard&&g.visible){
    const job=running?.job,u=job?Math.min(1,Math.max(0,1-(job.end-m.tick)/serviceTicks)):0;
    let near=showroom;
    if(!near)for(const id of ids){const p=crewById.get(id)?.pose;if(p&&Math.hypot(p.x-c.pose.x,p.y-c.pose.y)<33500){near=true;break}}
    g.userData.yard(c,m.tick,near?0:1,running?.parts,job?.to,u*u*(3-2*u),foamCrews.has(c.id));
   }
  }
  const liveDoors=worksMap?[]:doorViews(m);
  for(const d of liveDoors){
   let o=doors.get(d.id);
   if(!o){o=box(scene,d.w/1000,d.height/1000,d.d/1000,new T.Vector3(),steel,d.id);ownedObjects.add(o);doors.set(d.id,o);
    for(const y of [-1.25,.72])box(o,d.w/1000,.09,.065,new T.Vector3(0,y,0),gold,d.id)}
   o.position.set(d.x/1000,d.z/1000,-d.y/1000);o.rotation.y=d.h*Math.PI/180;
  }
  if(!worksMap)syncBayLeafProjection(modelScene,new Set(liveDoors.map((d:{id:string})=>d.id)),doors);
  for(const f of m.state.foam)if(!foam.has(f.id)){
   const color=team[crewById.get(f.crew)!.team],o=foamWall(m.model,f.id,foamTex,color,true);
   o.traverse(child=>{if(child instanceof T.Mesh&&child.material instanceof T.MeshStandardMaterial){child.material.emissive.setHex(color);child.material.emissiveIntensity=0;}});
   own(o);foam.set(f.id,o);gfx.markSceneDirty();
  }
  for(const [id,o] of foam){o.traverse(child=>{if(child instanceof T.Mesh&&child.material instanceof T.MeshStandardMaterial)child.material.emissiveIntensity=blackout?0:1.15;});if(!m.model.elements[id]){retireOwned(o);foam.delete(id)}}
  for(const r of m.state.shots){
   const key=r.crew+"-"+r.tick;if(rays.has(key))continue;
   const from=V(r.from.x,r.from.y,r.from.z),to=V(r.to.x,r.to.y,r.to.z);
   const line=new T.Line(new T.BufferGeometry().setFromPoints([from,to]),new T.LineBasicMaterial({color:team[r.team]}));
   const ray=new T.Group();ray.add(line);
   const direction=to.clone().sub(from),length=direction.length();
   if(length>.001){
    const coreMaterial=new T.MeshBasicMaterial({color:new T.Color(team[r.team]).multiplyScalar(8),transparent:true,
     opacity:.84,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
    const core=new T.Mesh(new T.CylinderGeometry(.03,.03,length,8,1),coreMaterial);
    core.position.copy(from).add(to).multiplyScalar(.5);
    core.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize());
    effect(core,"laser");ray.add(core);
   }
   own(ray);rays.set(key,ray);
  }
  for(const [id,l] of rays)if(!m.state.shots.some((s:any)=>s.crew+"-"+s.tick===id)){retireOwned(l);rays.delete(id)}
  for(const p of m.state.pings)if(!markers.has(p.markupId)){
   const marker=new T.Mesh(new T.ConeGeometry(.42,1,4),flat(team[p.team]));effect(marker,"ping");marker.position.set(p.x/1000,(p.z+2500)/1000,-p.y/1000);marker.rotation.z=Math.PI;own(marker);markers.set(p.markupId,marker)
  }
  for(const [id,o] of markers)if(!m.state.pings.some((p:any)=>p.markupId===id)){retireOwned(o);markers.delete(id)}
  const b=m.state.beacon;
  beacon.visible=m.modeState.mode==="capture-the-beacon";
  if(ring){ring.visible=beacon.visible&&!b.carrier;ring.position.set(b.x/1000,.01,-b.y/1000)}
  beacon.position.set(b.x/1000,((b.carrier?4650:1600)+210*Math.sin(time*3))/1000,-b.y/1000);beacon.rotation.y=time*2;
  beam.position.set(b.x/1000,3.5,-b.y/1000);beam.visible=ring?.visible??(beacon.visible&&!b.carrier);
  const w=canvas.clientWidth/ids.length,h=canvas.clientHeight;
  renderCameras.length=0;
  for(let i=0;i<ids.length;i++){
   const id=ids[i]!;
   const c=crewById.get(id)!,p=c.pose,k=cam[i],a=p.h*Math.PI/180,C=Math.cos(a),S=Math.sin(a);
   k.aspect=w/h;k.fov=effectiveFov(ids.length===2,cameraOptions.fov);
   const manual=focused.get(i);
   const runner=feedback&&m.state.prix?.runners.find((r:any)=>r.c===c);
   const feel=runner&&!manual&&!showroom&&ids.length===1?feedback!.draw(m.state.prix,runner,cameraOptions.reduceMotion):undefined;
   if(feedback&&!feel)feedback.clear();
   if(manual){k.position.copy(manual.eye);k.lookAt(manual.target)}
   else if(showroom&&worksMap){
    const eye:MapPointMeters=[WORKS_LOBBY_CAMERA.eye[0]+worksShowroomSway,WORKS_LOBBY_CAMERA.eye[1],WORKS_LOBBY_CAMERA.eye[2]];
    const target:MapPointMeters=WORKS_LOBBY_CAMERA.target;
    k.position.copy(mapMetersToScene(eye));k.lookAt(mapMetersToScene(target));k.fov=WORKS_LOBBY_CAMERA.fov+cameraOptions.fov;
   }
   else if(showroom){k.position.set(-33.5+crossdockShowroomSway,7.4,16.7);k.lookAt(-27.2,1.4,4.2);k.fov=64+cameraOptions.fov}
   else{
    const foot=c.def.type==="walker"||c.def.type==="chair",d=foot?3700:prix?15500+950*(feel?.pull??0):10900;
    k.fov+=4*(feel?.pull??0);
    k.position.set((p.x-C*d)/1000,(p.z+(foot?3200:prix?9200:7200))/1000,-(p.y-S*d)/1000);
    _tmpLook.set((p.x+C*(foot?2600:6100))/1000,(p.z+(foot?1150:1000))/1000,-(p.y+S*(foot?2600:6100))/1000);
    k.lookAt(_tmpLook);
    if(feel?.kick){k.translateY(.18*feel.kick);k.rotateZ(.009*feel.kick)}
    if(i===0){if(cameraOptions.yaw)k.rotateY(cameraOptions.yaw);if(cameraOptions.pitch)k.rotateX(cameraOptions.pitch)}
   }
   k.updateProjectionMatrix();
   renderCameras.push(k);
  }
  crewView?.update(m.crews,avatarDelta,renderCameras);
  for(let i=0;i<renderCameras.length;i++){
   const k=renderCameras[i]!;
   if(prix&&ids.length>1){
    const own=crewById.get(ids[i])!;
    for(const r of m.state.prix.runners){
     const c=r.c,group=actors.get(c.id)!;
     group.visible=c===own||(!r.finish&&Math.hypot(own.pose.x-c.pose.x,own.pose.y-c.pose.y)>17500);
     labels.get(c.id)!.visible=group.visible&&c!==own;
    }
   }
   if(rolling){
    const focus=m.crews.findIndex(c=>c.id===ids[i]);
    rolling.pane(focus);
    for(let j=0;j<m.crews.length;j++){
     const c=m.crews[j]!,group=actors.get(c.id)!;
     group.visible=rolling.visible(j);
     labels.get(c.id)!.visible=group.visible&&j!==focus;
    }
   }
   gfx.draw(k,i,w,h);
  }
  }finally{gfx.endFrame();}
 }
 function focus(eye?:MapPointMeters,target?:MapPointMeters,index=0) {
  if(eye===undefined&&target===undefined){focused.clear();return;}
  if(eye===undefined||target===undefined)throw Error("Focus needs both an eye and a target in map metres");
  const camera=cam[index];if(!camera)throw Error("Unknown camera "+index);
  setMapCameraFocus(camera,eye,target);
  focused.set(index,{eye:new T.Vector3(eye[0],eye[2],-eye[1]),target:new T.Vector3(target[0],target[2],-target[1])});
 }
 function attachCrewKit(kit:CrewKit){
  const Ctor=getCrewViewCtor();
  if(crewView||!Ctor)return;
  crewView=new Ctor(kit);
  for(const c of m.crews){
   const g=actors.get(c.id);
   if(!g||c.def.type==="mixer")continue;
   if(c.def.type==="walker"||c.def.type==="chair"){
    g.removeFromParent();ownedObjects.delete(g);retireOwned(g);
    buildActor(c);
   }else{
    crewView.attach(g,c,crewSpec(c),machineForCrew(c));
   }
  }
  gfx.markSceneDirty();
 }
 async function warmGrid(){
  await gfx.ready;
  await gfx.warm(cam,1,foamTex);
 }
 // Project the existing nameplate through the active single-player camera.
 function crewAnchor(seat:number){
  const crew=m.crews[seat],camera=renderCameras[0];
  if(!camera||!crew||!actors.get(crew.id)?.visible)return;
  const p=labels.get(crew.id)!.position.clone().project(camera);
  if(p.z< -1||p.z>1)return;
  return {x:(1+p.x)/2,y:(1-p.y)/2};
 }
  return {crewAnchor,warmGrid,draw,focus,attachCrewKit,mount:own,modelGroup:(model=renderedModel)=>{syncModelScene(model);return modelScene.group},setAccessCamera(options:typeof cameraOptions){cameraOptions=options;if(options.reduceMotion)focused.clear()},dispose(){feedback?.dispose();crewView?.dispose();worksView?.dispose();retireOwned(...ownedObjects);gfx.dispose();renderer.dispose()},stats(){const {post,shadow,reflections}=gfx.stats(m.model);return {post,shadow,reflections,draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,skinnedCrews:crewView?.size??0,
   duplicateLeaves:[...modelScene.bayLeafMeshes].filter(([id,leaves])=>doors.get(id)?.visible&&leaves.some(l=>l.visible)).length,
   projectedLeaves:[...doors.values()].filter(o=>o.visible).length,
   instancedModelParts:modelScene.instancedParts,individualModelParts:modelScene.individualParts,worksDistricts:worksView?.districtCount??0,worksRoads:worksView?.roadCount??0,logarithmicDepth:worksMap}}};
}
