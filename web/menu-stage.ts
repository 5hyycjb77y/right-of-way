import * as T from "three";
import {decode} from "../machines/yard/decode";
import {actions,pose,type Kind} from "../machines/yard/motion";
import {MACHINE_SPECS,type ResponseType} from "../machines/spec";
import {toMesh} from "../machines/mesh";
import CHAIR_SPEC from "../avatar/wheelchair.json";
import {isWebBuild,fetchAssetBytes} from "./assets";
import {garageShow} from "./garage-show";

export type StageHandle={
 setMachine:(kind:string)=>void;
 setReducedMotion:(reduced:boolean)=>void;
 setOffsetY:(ndcOffsetY:number)=>void;
 dispose:()=>void;
};

const YARD_KINDS=new Set<string>(["flatbed","tender","broom","reach","telehandler","mixer"]);
const RESPONSE_KINDS=new Set<string>(["ambulance","pumper","hazmat"]);

function buildYardLod1Group(kind:Kind,bytes:Uint8Array):{group:T.Group;ready:Promise<void>;dispose:()=>void}{
 const {nodes,png}=decode(bytes);
 const image=new Image(),map=new T.Texture(image);
 map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const url=URL.createObjectURL(new Blob([png.slice().buffer],{type:"image/png"}));
 image.src=url;
 const ready=image.decode().then(()=>{map.needsUpdate=true}).finally(()=>URL.revokeObjectURL(url));
 const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.42,metalness:.16});
 const group=new T.Group();group.name="stage-"+kind;
 const geos:T.BufferGeometry[]=[];
 const q:Record<string,number>={};
 if(kind==="flatbed"){q.stake=1}
 if(kind==="broom"){q.lift=1}
 if(kind==="mixer"){q.fold=1}
 for(const n of nodes){
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(n.positions,3));
  g.setAttribute("normal",new T.BufferAttribute(n.normals,3));
  g.setAttribute("uv",new T.BufferAttribute(n.uv,2,true));
  g.setAttribute("color",new T.BufferAttribute(n.color,4,true));
  g.setIndex(new T.BufferAttribute(n.indices,1));
  geos.push(g);
  const mesh=new T.Mesh(g,material);
  mesh.name=n.id;mesh.matrixAutoUpdate=false;
  pose(mesh.matrix,n.p,actions(kind,n.id,n.p),q);
  mesh.matrixWorldNeedsUpdate=true;
  group.add(mesh);
 }
 return {
  group,ready,
  dispose(){for(const g of geos)g.dispose();map.dispose();material.dispose();}
 };
}

function buildWalkerPreview():{group:T.Group;ready:Promise<void>;dispose:()=>void}{
 const group=new T.Group();group.name="stage-walker";
 const geos:T.BufferGeometry[]=[],mats:T.Material[]=[];
 const add=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,rx=0,ry=0,rz=0)=>{
  geos.push(g);mats.push(m);
  const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,rz);group.add(mesh);return mesh;
 };
 const slate=new T.MeshStandardMaterial({color:0x2b3c4b,roughness:.68,metalness:.28});
 const boot=new T.MeshStandardMaterial({color:0x1b2228,roughness:.85});
 const vest=new T.MeshStandardMaterial({color:0xff8f38,roughness:.62,metalness:.06});
 const stripe=new T.MeshStandardMaterial({color:0xf9efcc,roughness:.35,emissive:0x584920,emissiveIntensity:.28});
 const helmet=new T.MeshStandardMaterial({color:0xffc652,roughness:.32,metalness:.08});
 const headMat=new T.MeshStandardMaterial({color:0xd8c3a2,roughness:.72});
 const teal=new T.MeshStandardMaterial({color:0x52e6d0,roughness:.35,emissive:0x18524a,emissiveIntensity:.35});
 mats.push(slate,boot,vest,stripe,helmet,headMat,teal);
 // Boots & legs
 for(const s of [-1,1]){
  add(new T.BoxGeometry(.16,.11,.26),boot,0,.055,s*.13);
  add(new T.CylinderGeometry(.075,.068,.72,14),slate,0,.46,s*.13);
 }
 // Hi-vis vest torso & reflective bands
 add(new T.BoxGeometry(.3,.58,.42),vest,0,1.11,0);
 add(new T.BoxGeometry(.315,.065,.435),stripe,0,1.02,0);
 add(new T.BoxGeometry(.315,.065,.435),stripe,0,1.22,0);
 // Arms
 for(const s of [-1,1]){
  add(new T.CylinderGeometry(.058,.052,.52,12),slate,.02,1.09,s*.27,0,0,s*.12);
 }
 // Head & hard hat
 add(new T.SphereGeometry(.13,18,14),headMat,0,1.53,0);
 add(new T.SphereGeometry(.155,20,10,0,Math.PI*2,0,Math.PI*.55),helmet,0,1.56,0);
 add(new T.CylinderGeometry(.17,.17,.02,20),helmet,.03,1.57,0);
 // Handheld survey beacon unit
 add(new T.BoxGeometry(.14,.22,.12),slate,.26,1.15,.16);
 add(new T.CylinderGeometry(.032,.032,.08,12),teal,.33,1.2,.16,0,0,Math.PI/2);
 return {group,ready:Promise.resolve(),dispose(){for(const g of geos)g.dispose();for(const m of new Set(mats))m.dispose()}};
}

function buildChairPreview():{group:T.Group;ready:Promise<void>;dispose:()=>void}{
 const group=new T.Group();group.name="stage-chair";
 const geos:T.BufferGeometry[]=[],mats:T.Material[]=[];
 const ch=CHAIR_SPEC.chair;
 const width=(ch.overallHalfWidth*2)/1000;
 const minX=ch.pushHandleX/1000;
 const frame=new T.MeshStandardMaterial({color:0x60788a,metalness:.66,roughness:.32});
 const rubber=new T.MeshStandardMaterial({color:0x1b2328,roughness:.86});
 const seat=new T.MeshStandardMaterial({color:0x243440,roughness:.76});
 const vest=new T.MeshStandardMaterial({color:0xff8f38,roughness:.64});
 const reflective=new T.MeshStandardMaterial({color:0xffedc1,roughness:.44,emissive:0x4b3f1c,emissiveIntensity:.25});
 const helmet=new T.MeshStandardMaterial({color:0xffc653,roughness:.34});
 const handMat=new T.MeshStandardMaterial({color:0xd8c3a2,roughness:.74});
 mats.push(frame,rubber,seat,vest,reflective,helmet,handMat);
 const put=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,rx=0,ry=0,rz=0)=>{
  geos.push(g);
  const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.rotation.set(rx,ry,rz);group.add(mesh);return mesh;
 };
 const driveR=ch.driveWheelDiameter/2000,driveZ=ch.driveWheelY/1000;
 const seatTop=ch.seatHeight/1000,casterR=ch.casterDiameter/2000;
 for(const side of [-1,1]){
  const lat=side*driveZ;
  put(new T.CylinderGeometry(driveR,driveR,.075,32),rubber,0,driveR,lat,Math.PI/2);
  put(new T.TorusGeometry(driveR*.72,.024,8,32),frame,0,driveR,side*(driveZ+.042));
  const cx=ch.casterX/1000,cz=-side*ch.casterY/1000;
  put(new T.BoxGeometry(.075,.27,.06),frame,cx,.19,cz);
  put(new T.CylinderGeometry(casterR,casterR,.05,20),rubber,cx,.075,cz,Math.PI/2);
  put(new T.BoxGeometry(.06,.6,.06),frame,minX*.52,.69,side*(width*.36),0,0,-.12);
  put(new T.BoxGeometry(.46,.06,.075),frame,-.04,.92,side*width*.38);
  put(new T.SphereGeometry(.075,12,10),handMat,-.08,.69,side*width*.49);
 }
 put(new T.BoxGeometry(.48,.085,width*.78),frame,-.03,seatTop-.17,0);
 put(new T.BoxGeometry(.52,.13,width*.82),seat,-.08,seatTop-.07,0);
 put(new T.BoxGeometry(.1,.58,width*.82),seat,minX*.47,seatTop+.29,0,0,0,-.11);
 const fpX=(ch.footplateX[0]+ch.footplateX[1])/2000;
 const fpL=(ch.footplateX[1]-ch.footplateX[0])/1000;
 const fpW=2*ch.footplateHalfWidth/1000;
 put(new T.BoxGeometry(fpL,.05,fpW),frame,fpX,.13,0);
 put(new T.BoxGeometry(fpL*.84,.032,fpW*.84),rubber,fpX,.16,0);
 put(new T.BoxGeometry(.34,.44,.42),vest,-.13,seatTop+.36,0,0,0,-.14);
 put(new T.BoxGeometry(.36,.055,.44),reflective,-.128,seatTop+.38,0,0,0,-.14);
 put(new T.SphereGeometry(.15,18,14),handMat,-.11,seatTop+.69,0);
 put(new T.SphereGeometry(.175,18,8,0,Math.PI*2,0,Math.PI*.55),helmet,-.11,seatTop+.79,0);
 return {group,ready:Promise.resolve(),dispose(){for(const g of geos)g.dispose();for(const m of new Set(mats))m.dispose()}};
}

async function crewModels(){
 const [{CrewAvatar,loadCrewKit},{DEFAULT_SPEC},{loadAvatarFiles}]=await Promise.all([
  import("../avatar/runtime"),import("../avatar/spec"),import("../web/crew-assets-src")
 ]);
 return {CrewAvatar,DEFAULT_SPEC,kit:await loadCrewKit(await loadAvatarFiles())};
}
let models:ReturnType<typeof crewModels>|undefined;

async function crewPreview(seated:boolean){
 try{
  const {CrewAvatar,DEFAULT_SPEC,kit}=await (models??=crewModels());
  const avatar=new CrewAvatar(kit,{...DEFAULT_SPEC,nameTag:"09",
   ppe:{...DEFAULT_SPEC.ppe,hiVis:"orange",hat:"yellow"},
   mobility:seated?{mode:"manual-wheelchair",frame:"blue"}:{mode:"walking"}});
  avatar.update(.12);
  const group=new T.Group();
  group.add(avatar.root);
  return {group,ready:Promise.resolve(),dispose:()=>avatar.dispose()};
 }catch(error){
  models=undefined;
  console.warn("Crew preview fallback",error);
  return seated?buildChairPreview():buildWalkerPreview();
 }
}

async function loadMachineGroup(kind:string):Promise<{group:T.Group;ready:Promise<void>;dispose:()=>void}>{
 if(kind==="walker"||kind==="chair")return crewPreview(kind==="chair");
 if(RESPONSE_KINDS.has(kind)){
  const [raw,{GLTFLoader}]=await Promise.all([
   isWebBuild()?fetchAssetBytes(`art/${kind}-lod1.glb`):import("../web/response-assets").then(m=>m.loadResponseGlb(kind as ResponseType,1)),
   import("three/examples/jsm/loaders/GLTFLoader.js"),
  ]);
  const gltf=await new GLTFLoader().parseAsync(raw.slice().buffer,"");
  const root=gltf.scene;
  const geos:T.BufferGeometry[]=[],mats:T.Material[]=[];
  root.traverse(o=>{
   if(o instanceof T.Mesh){
    geos.push(o.geometry);
    const ms=Array.isArray(o.material)?o.material:[o.material];
    for(const m of ms){
     mats.push(m);
     if(m instanceof T.MeshStandardMaterial){m.roughness=.38;m.metalness=.12;if(m.map)m.map.anisotropy=4}
    }
   }
  });
  return {group:root,ready:Promise.resolve(),dispose(){for(const g of geos)g.dispose();for(const m of new Set(mats))m.dispose()}};
 }
 if(YARD_KINDS.has(kind)){
  const k=kind as Kind;
  if(isWebBuild()){
   const bytes=await fetchAssetBytes(`yard/${k}-lod1.glb`);
   return buildYardLod1Group(k,bytes);
  }
  const spec=MACHINE_SPECS[k];
  if(spec){
   const mesh=toMesh(spec,{},{paint:0xff8f38,trim:0x58ecd7,crewNumber:1});
   return {group:mesh,ready:Promise.resolve(),dispose(){mesh.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();const ms=Array.isArray(o.material)?o.material:[o.material];for(const m of ms)m.dispose()}})}};
  }
 }
 return buildWalkerPreview();
}

function makePlinthTexture():T.CanvasTexture{
 const c=document.createElement("canvas");c.width=512;c.height=512;
 const g=c.getContext("2d")!;
 const rad=g.createRadialGradient(256,256,14,256,256,252);
 rad.addColorStop(0,"rgba(7,15,24,0.86)");
 rad.addColorStop(.52,"rgba(15,31,45,0.42)");
 rad.addColorStop(.78,"rgba(255,148,72,0.16)");
 rad.addColorStop(.82,"rgba(88,236,215,0.22)");
 rad.addColorStop(.86,"rgba(14,28,40,0.08)");
 rad.addColorStop(1,"rgba(8,16,24,0)");
 g.fillStyle=rad;g.fillRect(0,0,512,512);
 g.strokeStyle="rgba(255,148,72,0.28)";g.lineWidth=2;
 g.beginPath();g.arc(256,256,204,0,Math.PI*2);g.stroke();
 g.strokeStyle="rgba(88,236,215,0.18)";g.lineWidth=1.5;g.setLineDash([12,16]);
 g.beginPath();g.arc(256,256,222,0,Math.PI*2);g.stroke();
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

export function createMenuStage(
 canvas:HTMLCanvasElement,
 onSwipe?:(dir:1|-1)=>void,
):StageHandle{
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"high-performance"});
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.18;
 renderer.outputColorSpace=T.SRGBColorSpace;

 const scene=new T.Scene();
 const camera=new T.PerspectiveCamera(34,1,.1,120);

 // Studio lighting calibrated for crisp silhouette + warm amber key + cool yard rim.
 const hemi=new T.HemisphereLight(0xeef6ff,0x162735,1.25);
 const key=new T.DirectionalLight(0xfff0d4,2.35);key.position.set(7,11,8);
 const rim=new T.DirectionalLight(0x6fdff2,1.65);rim.position.set(-9,6,-7);
 const fill=new T.DirectionalLight(0xffad66,.65);fill.position.set(-4,2,7);
 scene.add(hemi,key,rim,fill);

 const plinthTex=makePlinthTexture();
 const plinthGeo=new T.PlaneGeometry(1,1);
 const plinthMat=new T.MeshBasicMaterial({map:plinthTex,transparent:true,depthWrite:false});
 const plinth=new T.Mesh(plinthGeo,plinthMat);
 plinth.rotation.x=-Math.PI/2;plinth.position.y=.005;
 scene.add(plinth);

 const turntable=new T.Group();
 scene.add(turntable);

 const cache=new Map<string,{group:T.Group;radius:number;centerY:number;dispose:()=>void}>();
 const inflight=new Map<string,Promise<void>>();
 let currentKind="";
 let activeEntry:{group:T.Group;radius:number;centerY:number;dispose:()=>void}|undefined;
 const show=garageShow(canvas);
 let disposed=false;
 let raf=0;
 let yaw=-.62;
 let targetScale=1,curScale=1;
 let offsetY=.14;
 let lastT=performance.now();

 // Pointer orbit & swipe detection.
 let dragId=-1,startX=0,startY=0,lastX=0,startAt=0,dragging=false;
 const onDown=(e:PointerEvent)=>{
  if(e.button!==0&&e.pointerType==="mouse")return;
  dragId=e.pointerId;startX=lastX=e.clientX;startY=e.clientY;startAt=performance.now();dragging=true;
  canvas.setPointerCapture?.(e.pointerId);
 };
 const onMove=(e:PointerEvent)=>{
  if(!dragging||e.pointerId!==dragId)return;
  const dx=e.clientX-lastX;lastX=e.clientX;
  yaw+=dx*.009;
 };
 const onUp=(e:PointerEvent)=>{
  if(!dragging||e.pointerId!==dragId)return;
  dragging=false;dragId=-1;
  const totalX=e.clientX-startX,totalY=e.clientY-startY,dt=performance.now()-startAt;
  // A drag inspects the machine. Only a quick touch flick switches it; the mouse uses the arrows.
  if(e.pointerType!=="mouse"&&Math.abs(totalX)>Math.abs(totalY)*1.25&&dt<360&&Math.abs(totalX)>38){
   onSwipe?.(totalX<0?1:-1);
  }
 };
 canvas.addEventListener("pointerdown",onDown);
 canvas.addEventListener("pointermove",onMove);
 canvas.addEventListener("pointerup",onUp);
 canvas.addEventListener("pointercancel",onUp);

 let lastW=0,lastH=0,lastDpr=0;
 function frameCamera(){
  const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight);
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(w!==lastW||h!==lastH||dpr!==lastDpr){
   lastW=w;lastH=h;lastDpr=dpr;
   renderer.setPixelRatio(dpr);
   renderer.setSize(w,h,false);
  }
  camera.aspect=w/h;
  const r=activeEntry?.radius??3.2;
  const cy=activeEntry?.centerY??1.1;
  const vFov=camera.fov*Math.PI/180;
  const hFov=2*Math.atan(Math.tan(vFov/2)*camera.aspect);
  const minFov=Math.min(vFov,hFov);
  const dist=Math.max(r*1.85,(r*(w>h*1.45&&h>370?.96:1.18))/Math.sin(minFov/2));
  camera.position.set(0,cy+dist*.31,dist*.95);
  const portrait=currentKind==="walker"||currentKind==="chair";
  camera.lookAt(0,cy-r*(offsetY-(portrait&&h>w ? .17 : 0)),0);
  camera.updateProjectionMatrix();
  plinth.scale.setScalar(Math.max(2.6,r*2.65));
 }

 function showEntry(kind:string){
  const entry=cache.get(kind);
  if(!entry||disposed)return;
  if(activeEntry&&activeEntry!==entry)turntable.remove(activeEntry.group);
  activeEntry=entry;
  if(entry.group.parent!==turntable)turntable.add(entry.group);
  curScale=show.still?1:.92;targetScale=1;
  yaw=-.82;
  frameCamera();
 }

 function ensureKind(kind:string){
  if(cache.has(kind)){showEntry(kind);return}
  if(inflight.has(kind))return;
  const p=loadMachineGroup(kind).then(async built=>{
   if(disposed){built.dispose();return}
   await built.ready;
   if(disposed){built.dispose();return}
   const wrapper=new T.Group();
   wrapper.add(built.group);
   const crew=kind==="walker"||kind==="chair";
   const box=new T.Box3().setFromObject(built.group,crew);
   const center=box.getCenter(new T.Vector3());
   const size=box.getSize(new T.Vector3());
   built.group.position.set(-center.x,-box.min.y+.01,-center.z);
   const radius=Math.max(.85,Math.hypot(size.x,size.y,size.z)*(crew ? .61 : .5));
   const centerY=Math.max(.45,size.y*.48);
   cache.set(kind,{group:wrapper,radius,centerY,dispose:built.dispose});
   if(currentKind===kind)showEntry(kind);
  }).catch(err=>{
   console.warn("menu stage load failed",kind,String(err));
  }).finally(()=>{inflight.delete(kind)});
  inflight.set(kind,p);
 }

 function tick(now:number){
  if(disposed)return;
  raf=requestAnimationFrame(tick);
  const dt=Math.min(.05,Math.max(0,(now-lastT)/1000));
  lastT=now;
  if(!dragging&&!show.still)yaw+=dt*.19;
  curScale+=(targetScale-curScale)*Math.min(1,dt*12);
  turntable.rotation.y=yaw;
  turntable.scale.setScalar(curScale);
  plinth.rotation.z=-yaw*.18;
  frameCamera();
  renderer.render(scene,camera);
 }
 raf=requestAnimationFrame(tick);

 return {
  setMachine(kind:string){
   currentKind=kind;
   ensureKind(kind);
  },
  setReducedMotion(reduced:boolean){show.reduce(reduced)},
  setOffsetY(ndcOffsetY:number){offsetY=ndcOffsetY},
  dispose(){
   if(disposed)return;
   disposed=true;
   cancelAnimationFrame(raf);
   show.dispose();
   canvas.removeEventListener("pointerdown",onDown);
   canvas.removeEventListener("pointermove",onMove);
   canvas.removeEventListener("pointerup",onUp);
   canvas.removeEventListener("pointercancel",onUp);
   for(const entry of cache.values()){turntable.remove(entry.group);entry.dispose()}
   cache.clear();
   plinthGeo.dispose();plinthMat.dispose();plinthTex.dispose();
   renderer.dispose();
   canvas.width=0;canvas.height=0;
  }
 };
}
