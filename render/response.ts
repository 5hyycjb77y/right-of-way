import * as T from "three";
import {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {loadResponseGlb} from "../web/response-assets";
import {type Practice,type Site,type Unit,fixtures,origin,lightPoles,practiceTools} from "../machines/free";
import {fitOut} from "./cab-fitout";
import {unitMarks} from "./unit-marks";
import {type ResponseType,crewPlate} from "../machines/spec";
import {isYardRig,type FreeRig} from "../machines/free-fleet";
import {mountYard} from "./yard-rig";
import {computeFreeCameraPose,toolForPart,type FreeCameraState} from "./free-camera";
import {RoadCamera,sightline,bays} from "./road-camera";
import {Sharp} from "./sharp";
import {toMesh} from "../machines/mesh";
import {rad,transforms,specs} from "../machines/rig";
import {yardLight,worksSun} from "./yard-light";
import {buildYardMeshes} from "./yard";
import {buildModelScene} from "./model-scene";
import {yardMaterials} from "./materials";

const v=(x:number,y:number,z:number)=>new T.Vector3(x,z,-y);
const localPoint=(u:Unit,x:number,y:number,z:number)=>v(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),u.c.pose.h*rad)
  .add(v((u.c.pose.x-origin[0])/1000,(u.c.pose.y-origin[1])/1000,u.c.pose.z/1000));
function paint(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;draw(canvas.getContext("2d")!);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
const shadowMap=()=>paint(256,128,c=>{
  c.filter="blur(10px)";c.fillStyle="rgba(5,11,26,.84)";c.fillRect(28,28,200,72);
});
function launchError(kind:"webgl"|"content",label:string,cause:unknown){
  const detail=cause instanceof Error?cause.message:String(cause);
  const err=new Error(`${kind==="webgl"?"WebGL":"Content"} failure (${label}): ${detail}`) as Error&{failureKind:"webgl"|"content";cause?:unknown};
  err.name=kind==="webgl"?"WebGLFailure":"ContentFailure";
  err.failureKind=kind;
  err.cause=cause;
  return err;
}
async function model(t:ResponseType,lod:number,crew?:number,fleet=false){
  try{
    const raw=await loadResponseGlb(t,lod);
    const gltf=await new GLTFLoader().parseAsync(raw.slice().buffer,"");
    const root=gltf.scene;
    for(const o of root.children){
      o.matrixAutoUpdate=false;o.castShadow=o.receiveShadow=true;
      if(o instanceof T.Mesh){o.material.roughness=.38;o.material.metalness=.08;o.material.map.anisotropy=4}
    }
    if(fleet){fitOut(root,t);unitMarks(root,t,crew)}
    else if(crew!==undefined){
      // Only the existing livery stencil carries a number. The press camera
      // disables it. The plate lies within the body band on all three rigs.
      const [x,y,z]=t==="ambulance"?[460,1124,1770]:t==="pumper"?[2160,1280,1290]:[3600,1281,3210];
      const plate=toMesh({...specs[t],parts:crewPlate(x,y,z)}, {}, {crewNumber:crew,trim:0xffde7b});
      plate.name="livery";root.add(plate);
    }
    return root;
  }catch(err){
    throw launchError("content",`${t} LOD${lod}`,err);
  }
}
export async function responseView(canvas:HTMLCanvasElement,world:Site,types:FreeRig[],split:boolean,press:boolean,xl?:typeof import("../station9/site")){
  const point=xl?(u:Unit,x:number,y:number,z:number)=>localPoint(u,x,y,z).add(v(origin[0]/1000,origin[1]/1000,0)):localPoint;
  const params=new URLSearchParams(location.search);
  const low=params.get("tier")==="low";
  let r:T.WebGLRenderer;
  try{
    r=new T.WebGLRenderer({canvas,antialias:!low,powerPreference:"high-performance",preserveDrawingBuffer:press});
    if(!r.getContext())throw Error("Canvas did not return a WebGL context");
  }catch(err){
    throw launchError("webgl","renderer init",err);
  }
  r.shadowMap.enabled=!low&&(!split||press);r.shadowMap.type=T.PCFShadowMap;r.shadowMap.autoUpdate=false;
  if(low)r.setPixelRatio(Math.min(devicePixelRatio,split?.75:.85));
  // sharp=1.5 holds one ratio, to measure with. Otherwise the page's own loop calls pace, so a stepped test never changes size.
  const fixed=xl&&!low?Number(params.get("sharp")):0,sharp=xl&&!low&&!press&&!fixed?new Sharp():undefined;
  if(fixed)r.setPixelRatio(Math.max(.5,Math.min(3,fixed)));
  /** Call it before drawing, with the milliseconds since the last frame. */
  function pace(ms:number){
    const k=sharp?.frame(ms,canvas.clientWidth,canvas.clientHeight,devicePixelRatio);
    if(k&&Math.abs(k-r.getPixelRatio())>.01)r.setPixelRatio(k);
  }
  const scene=new T.Scene(),count=split?2:1;
  scene.background=new T.Color(0xa3cbe0);scene.fog=new T.FogExp2(0xc9d6da,.009);
  const sky=new T.Mesh(new T.SphereGeometry(390,32,16),new T.ShaderMaterial({
    uniforms:{zenith:{value:new T.Color(0x4f94c5)},horizon:{value:new T.Color(0xffeaca)}},
    vertexShader:"varying float f;void main(){f=position.y/390.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:`varying float f;uniform vec3 zenith,horizon;void main(){
       gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.085,.29,f)),1.);
       #include <colorspace_fragment>
    }`,side:T.BackSide,depthWrite:false}));
  sky.name="Sky";scene.add(sky,new T.HemisphereLight(0xe5f2ff,0xa1b0ba,1.74));
  const sun=new T.DirectionalLight(0xffebca,2.72);
  sun.castShadow=true;sun.shadow.mapSize.setScalar(press?2048:1024);
  Object.assign(sun.shadow.camera,{left:-15,right:15,bottom:-15,top:15,near:.1,far:95});
  sun.shadow.normalBias=.017;sun.shadow.bias=-.00014;sun.shadow.radius=2;
  scene.add(sun,sun.target);
  let hour:ReturnType<typeof import("../station9/hour")["mountHour"]>|undefined;
  if(xl){
    await (await import("../station9/world")).mount(scene,world.surface,low);
    hour=(await import("../station9/hour")).mountHour(r,scene,sky,sun,low);
    window.addEventListener("pagehide",()=>r.dispose(),{once:true});
  }else{
  const material=yardMaterials();
  const yard=buildYardMeshes(world.base,material),extras=buildModelScene(world.base).group;
  const all=new T.Group();all.add(yard,extras);all.position.set(-origin[0]/1000,0,origin[1]/1000);
  all.traverse(o=>{o.castShadow=false});scene.add(all);
  // Aggregate and weathering on the actual Northwest pad. Geometry remains
  // from the Works model. Road paint and contact shadows do not enter Moves.
  let seed=111;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const asphalt=paint(1024,1024,c=>{
    const img=c.createImageData(1024,1024);
    for(let i=0;i<img.data.length;i+=4){
      const b=94+rnd()*36-18+Math.cos(i*.003)*1.8;
      img.data.set([b-7,b-1,b+5,255],i);
    }
    c.putImageData(img,0,0);
    for(let j=0;j<1200;j++){c.fillStyle=rnd()>.5?"#25334015":"#e7dcd10d";c.fillRect(1024*rnd(),1024*rnd(),rnd()*20,1+rnd()*4)}
    for(let j=0;j<15;j++){c.strokeStyle="#26344739";c.lineWidth=.8+rnd();c.beginPath();let x=rnd()*1024,y=rnd()*1024;
      for(let k=0;k<15;k++){c.lineTo(x,y);x+=rnd()*20-5;y+=rnd()*14-6}c.stroke()}
  });
  asphalt.wrapS=asphalt.wrapT=T.RepeatWrapping;asphalt.repeat.set(.31,.31);
  for(const o of yard.children)if(o instanceof T.Mesh&&o.userData.elementId==="pad-laydown-nw")
    o.material=new T.MeshStandardMaterial({map:asphalt,roughness:.95});
  const baked=yardLight(r,params.get("lightmaps")!=="off",low);
  await baked.ready;
  // Use the original map frame, before the Northwest pad's parent offset.
  baked.sync(yard,extras);
  window.addEventListener("pagehide",()=>{baked.dispose();r.dispose()},{once:true});
  const parts:T.BufferGeometry[]=[];
  function box(x:number,y:number,z:number,w:number,d:number,h:number,color:number){
    const g=new T.BoxGeometry(w,h,d),col=new T.Color(color),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)col.toArray(a,i);
    g.setAttribute("color",new T.BufferAttribute(a,3));g.translate(x,z,-y);parts.push(g);
  }
  const sign=(name:string,x:number,y:number,z:number,w:number,h:number,angle:number,bg="#103c42")=>{
    const tex=paint(1024,192,c=>{
      c.fillStyle=bg;c.fillRect(0,0,1024,192);c.fillStyle="#fff9df";c.font="900 128px Helvetica, Arial";c.textAlign="center";c.textBaseline="middle";c.fillText(name,512,103,962);
    });
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));
    mesh.position.copy(v(x,y,z));mesh.rotation.y=angle;scene.add(mesh);
  };
  for(const o of fixtures)if(o.kind==="box"){
    const x=((o.x[0]+o.x[1])/2-origin[0])/1000,y=((o.y[0]+o.y[1])/2-origin[1])/1000,
      w=(o.x[1]-o.x[0])/1000,d=(o.y[1]-o.y[0])/1000,h=(o.z[1]-o.z[0])/1000,z=o.z[0]/1000+h/2;
    if(o.id==="First aid"){
      box(x,y,z,w,d,h,0x2d585c);
      for(let j=-16;j<=16;j++)box(x+2,y+j*.205,z,.048,.045,h,0x477075);
      box(x,y,h-.1,w+.13,d+.19,.21,0xece1c8);
      box(x+2.05,y,1.28,.066,2.76,2.55,0x122b36);
      for(const s of [-1,1]){
        box(x+2.09,y+s*.665,1.19,.08,1.29,2.38,0xd6ddce);
        box(x+2.14,y+s*.665,1.61,.03,.98,.87,0x294655);
        box(x+2.146,y+s*.665,.89,.028,.98,.098,0xeb792f);
        box(x+2.07,y+s*2.43,1.98,.12,.94,.29,0xfff5d9);
        box(x+2.071,y+s*2.43,1.98,.12,.29,.94,0xfff5d9);
      }
      sign("FIRST AID",x+2.125,y,3.02,3.65,.72,Math.PI/2);
    }else if(o.id.startsWith("Bollard")){
      box(x,y,z,w,d,h,0xe69a22);for(const height of [.82,1.13])box(x,y,height,w+.004,d+.004,.144,0x172833);
    }else if(["Dispatch","Workshop","Store"].includes(o.id)){
      box(x,y,z,w,d,h,0x526775);
      box(x,y,h,w+.15,d+.15,.25,0x314754);
      const front=o.id==="Store",side=x<0?1:-1;
      for(let i=-Math.floor((front?w:d)/4);i<=Math.floor((front?w:d)/4);i++){
        const cx=front?x+i*1.88:x+side*w/2,cy=front?y-d/2:y+i*1.88;
        box(cx,cy,h*.43,front?1.82:.07,front?.07:1.82,h*.84,0x97a7a9);
        box(cx,cy,h*.77,front?1.81:.09,front?.09:1.81,.99,0x233f51);
        box(cx,cy,h*.68,front?1.88:.12,front?.12:1.88,.15,0xe6923e);
        box(cx,cy,.44,front?1.88:.12,front?.12:1.88,.88,0x435562);
      }
      // Recessed overhead doors with contrasting reveals and high glazing.
      for(const j of [-1,0,1]){
        const cx=front?x+9*j:x+side*(w/2+.065),cy=front?y-d/2-.065:y+j*6.8;
        const face=(offset:number,z:number,len:number,height:number,colour:number)=>
          box(cx+(front?0:side*offset),cy-(front?offset:0),z,front?len:.054,front?.054:len,height,colour);
        face(0,2.45,5.53,4.9,0x243b44);face(.042,2.29,5.13,4.58,0x63747b);
        for(let n=1;n<=11;n++)face(.08,n*.38,5.12,.024,0x3d5059);
        face(.09,3.22,4.8,.29,0x263f50);face(.13,4.82,1.49,.105,0xffdd92);
        for(const s of [-1,1])box(cx+(front?2.91*s:.12*side),cy+(front?-.12:2.91*s),.7,.18,.18,1.4,0xdf982b);
      }
      if(front)sign("THE WORKS",x,y-d/2-.06,h-.58,5.6,.84,0,"#2c414d");
    }else{
      box(x,y,z,w,d,h,0xe89827);
      if(o.id==="Gun Bay")sign("GUN BAY   3.30 m",x-.24,y,z,3.3,.41,-Math.PI/2,"#182937");
      if(o.id==="Low Bay")sign("LOW BAY   4.20 m",x-.24,y,z,3.3,.41,-Math.PI/2,"#182937");
      if(o.id.startsWith("Needle")){box(x,y,1.45,w+.02,d+.02,2.26,0x344e59);sign("NEEDLE",x,y+Math.sign(-7-y)*.24,1.64,3.2,.66,y<-7?Math.PI:0)}
      for(let j=0;j<4;j++)if(o.z[0]===0)box(x,y,.38+.68*j,w+.01,d+.01,.23,0x202d35);
    }
  }
  for(let i=-5;i<=5;i++){
    box(0,i*6,.004,80,.018,.005,0x424952);
    box(i*6,0,.004,.018,70,.005,0x424952);
  }
  for(const s of [-1,1]){
    for(const y of [s*1.63,s*6.38])box(.98,y,.012,14.5,.083,.013,0xf5d081);
    for(let j=0;j<8;j++)box(-10+j*4,s*10.5,.01,2,.11,.01,0xeee6d4);
    for(let j=0;j<5;j++)box(-6+j*.59,s*4,.01,.22,3.8,.01,0xd5d2bb);
    for(let j=0;j<2;j++)box(12,s*7+(j?1:-1)*1.66,.01,11,.095,.01,0xe6a533);
  }
  for(let i=0;i<9;i++)box(-12+i*3,0,.009,1.44,.12,.01,0xe7e1c8);
  for(const [x,y] of lightPoles){
    box(x,y,7.4,.16,.16,14.8,0x45545e);
    box(x,y,14.55,3.2,.17,.18,0x25394a);
    for(const s of [-1,0,1])box(x+s*.86,y,14.4,.74,.38,.46,0xfde7b4);
  }
  const scenery=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.84}));
  scenery.castShadow=scenery.receiveShadow=true;scene.add(scenery);
  }
  const shadow=shadowMap();
  const models=await Promise.all(types.map(async(t,i)=>{
    const group=new T.Group();
    const pickup=t==="pickup"&&xl?(await import("../station9/survey-pickup.js")).surveyPickup(group,xl.surfaceAt):undefined;
    const versions=t==="pickup"||isYardRig(t)?[]:await Promise.all([0,1].map(j=>model(t,j,press?undefined:i+1,!!xl)));
    if(versions.length)group.add(...versions);scene.add(group);
    const length=t==="pickup"?6.14:isYardRig(t)?5:t==="pumper"?9.86:t==="ambulance"?6.86:12.65;
    const contact=new T.Mesh(new T.PlaneGeometry(length*1.27,4.7),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}));
    contact.rotation.x=-Math.PI/2;contact.position.set(length*.225,.032,0);group.add(contact);
    return {group,versions,contact,pickup};
  }));
  const road=xl&&!split?new RoadCamera(sightline(world.obstacles,xl.lookGround)):undefined,calm=matchMedia("(prefers-reduced-motion: reduce)");
  let driven=-1,rush=0;
  const rear=new T.PerspectiveCamera(50,2.6,.08,125);
  const cams=Array.from({length:count},()=>new T.PerspectiveCamera(43,1,.07,570));
  let w=0,h=0;
  /** still puts the rigs and the sun where they are now and leaves the picture to whoever is on foot. */
  function draw(game:Practice,follow:number,cameras:readonly FreeCameraState[],film=false,shot=-1,still=false){
    const tick=game.match.tick;
    if(w!==canvas.clientWidth||h!==canvas.clientHeight){
      w=canvas.clientWidth;h=canvas.clientHeight;r.setSize(w,h,false);
    }
    for(const [i,cam] of cams.entries()){
      const unitIndex=split?i:follow;
      const u=game.units[unitIndex];
      let camState=cameras[unitIndex]??cameras[0];
      if(road&&xl&&!film){
        const p=xl.pose(u);
        if(driven!==unitIndex){road.rest();driven=unitIndex}
        camState=road.view(camState,{x:p.x,n:p.y,z:p.z,h:p.h,v:u.c.v/1000,bend:Math.tan(u.c.steer*rad)*1000/u.c.def.wheelbase},tick,xl.openRoad(p.x,p.y),calm.matches);
      }
      // The eye drops back as the road starts to fly past.
      rush+=((road&&xl&&!film&&!calm.matches&&camState.mode==="follow"?Math.min(1,Math.max(0,Math.abs(u.c.v)/1000-9)/45):0)-rush)*(still?0:.08);
      if(rush>.002)camState={...camState,zoom:camState.zoom+4*rush,pitch:camState.pitch*(1-.25*rush)};
      cam.aspect=w/count/h;cam.fov=split?50:39;
      const pose=computeFreeCameraPose(camState,{split,mastLift:film?0:u.t==="hazmat"?u.q.mast||0:u.t==="reach"?u.q.lift||0:0});
      let eye=point(u,pose.eye[0],pose.eye[1],pose.eye[2]);
      let target=point(u,pose.target[0],pose.target[1],pose.target[2]);
      if(camState.wide&&!film){eye=v(14,-13.2,6.5);target=v(1.1,0,.5);cam.fov=40}
      if(film){
        const a=game.units[0],p=game.units[1],k=shot>=0?shot:tick<157?0:tick<404?1:tick<566?2:tick<828?3:4;
        const set=(unit:Unit,x:number,y:number,z:number,tx:number,ty:number,tz:number,fov:number)=>{
          eye=point(unit,x,y,z);target=point(unit,tx,ty,tz);cam.fov=fov;
        };
        if(k===0)set(a,9.9-tick*.004,-8.7,3.65,1.2,0,1.18,32);
        if(k===1)set(a,-6.14,-4.7+(tick-157)*.012,2.34,-1.26,0,1.12,37);
        if(k===2)set(p,-8.32,-9.15+(tick-404)*.009,4.18,.92,0,1.54,37);
        if(k===3)set(p,10.6,-12.6+(tick-566)*.006,4.48,2.42,0,1.94,33);
        if(k===4){const k2=(tick-828)/372;set(a,9.5-3.1*k2,-7.3+3*k2,1.85-.64*k2,1.96+1.8*k2,0,1.16-.36*k2,34)}
        if(k===5)set(p,-9.3,-8,3.45,1,0,1.46,34);
        if(k===6)set(p,13.1,5.9,2.27,2.87,0,1.4,31);
        if(k===7){eye=v(14,-12.8,4.65);target=v(1.6,0,1.45);cam.fov=35}
      }
      if(xl){
        const p=xl.pose(u);
        cam.fov=50+17*rush;eye.y+=p.z;target.y+=p.z;
        if(camState.mode==="follow"){
          bays(p.x,p.y,eye);
          if(!film&&!split&&!camState.wide&&Math.hypot(target.x-p.x,-target.z-p.y)<4){
            const at={x:p.x,y:p.y,z:p.z+2.2};
            const test=(v:T.Vector3)=>xl.eyeClear(world.obstacles,at,{x:v.x,y:-v.z,z:v.y});
            let clear=test(eye);
            if(clear<1){
              const pivot=new T.Vector3(at.x,at.z,-at.y),delta=eye.clone().sub(pivot);
              for(const yaw of [0,.8,-.8,1.57,-1.57,Math.PI]){
                const q=delta.clone().applyAxisAngle(new T.Vector3(0,1,0),yaw).add(pivot);
                q.y+=3.5;
                const room=test(q);
                if(room>clear){clear=room;eye.copy(q)}
                if(clear===1)break;
              }
              if(clear<1)eye.lerpVectors(pivot,eye.clone(),clear*.95);
            }
          }
        }
      }
      const cab=(camState as any).cab;
      if(cab&&!split&&!film){
        eye=cab.localToWorld(new T.Vector3(-.51,2.42,-.79));
        const look=new T.Vector3(5.91,-2.54,.67);
        if(camState.mode==="manual"){
          look.applyAxisAngle(new T.Vector3(0,0,1),Math.max(-.78,Math.min(.95,camState.pitch-.25)));
          look.applyAxisAngle(new T.Vector3(0,1,0),-camState.yaw-.12);
        }
        target=cab.localToWorld(look.add(new T.Vector3(-.51,2.42,-.79)));
        cam.fov=cam.aspect<1?82:66;
      }
      cam.near=Math.max(.07,!film&&world.doors?.cutaway(u,[eye.x,-eye.z,eye.y],[target.x,-target.z,target.y])||0);
      cam.position.copy(eye);cam.lookAt(target);cam.updateProjectionMatrix();
    }
    models.forEach(({group,versions,contact,pickup},i)=>{
      const u=game.units[i];group.position.copy(point(u,0,0,0));group.rotation.y=u.c.pose.h*rad;
      if(xl){const p=xl.pose(u);contact.visible=p.supported;group.position.y=p.z-xl.tyreLift(u.t);contact.position.y=.032+xl.tyreLift(u.t);group.rotation.set(p.roll,p.h,p.pitch,"YZX")}
      // Past the haze nobody can see it, so it is not drawn.
      group.visible=!xl||i===follow||cams.some(c=>c.position.distanceTo(group.position)<560);
      if(!group.visible&&(!isYardRig(u.t)||group.userData.yard))return;
      if(u.t==="pickup"){pickup!(u);return}
      const lod=split||cams.every(c=>c.position.distanceTo(group.position)>10)&&!press?1:0;
      if(isYardRig(u.t)){
        if(!group.userData.yard){
          try{mountYard(group,u.c,i===1?0x4edacc:0xffb866,undefined,press||xl?null:i+1);if(xl)unitMarks(group,u.t,press?undefined:i+1)}
          catch(err){throw launchError("content",u.t,err)}
        }
        group.userData.yard(u.c,tick,lod,undefined,undefined,0,false,u.q);
        return;
      }
      const matrices=transforms(u.t,u.q,u.c.steer,u.metres*1000);
      versions.forEach((root,j)=>{
        root.visible=j===lod;if(!root.visible)return;
        for(const o of root.children)if(matrices[o.name]){
          o.matrix.copy(matrices[o.name]);o.matrix.elements[12]/=1000;o.matrix.elements[13]/=1000;o.matrix.elements[14]/=1000;o.matrixWorldNeedsUpdate=true;
        }
      });
    });
    scene.userData.drawWorker?.(models[follow].group,cams[0]);
    const centre=models[film&&tick>=404&&tick<828?1:follow].group.position;
    sun.target.position.copy(centre);sun.position.copy(centre).addScaledVector(hour?.sun??worksSun,Math.sqrt(965));
    hour?.truck(models[follow].group,game.units[follow]);
    r.shadowMap.needsUpdate=true;
    r.setScissorTest(split);
    if(!still)cams.forEach((cam,i)=>{
      sky.position.copy(cam.position);r.setViewport(i*w/count,0,w/count,h);r.setScissor(i*w/count,0,w/count,h);r.render(scene,cam);
    });
    // A second live camera below the top controls, only while backing
    // at either landing. Keep all input and orbit state on the main camera.
    const rig=game.units[follow],c=rig.c;
    if(xl&&!still&&!film&&!split&&c.v<0&&Math.abs(c.pose.x/1000-500)<19&&c.pose.y< -515000&&c.pose.y> -820000){
      const tail=Math.min(...c.def.layers.map(l=>l.x[0]))/1000-.14,z=xl.pose(rig).z-c.pose.z/1000;
      rear.position.copy(point(rig,tail,0,z+2.35));rear.lookAt(point(rig,tail-8,0,z+.15));
      const width=Math.floor(Math.min(w*.42,h*.50)),height=Math.floor(width/rear.aspect);
      const left=Math.floor((w-width)/2),bottom=h-height-64;
      r.setScissorTest(true);r.setViewport(left,bottom,width,height);r.setScissor(left,bottom,width,height);
      r.clearDepth();sky.position.copy(rear.position);r.render(scene,rear);
      sky.position.copy(cams[0].position);r.setScissorTest(false);r.setViewport(0,0,w,h);r.setScissor(0,0,w,h);
    }
  }
  function pick(index:number,x:number,y:number,unit=index){
    if(w<=0||h<=0)return undefined;
    const cam=cams[index];
    if(!cam)return undefined;
    const ray=new T.Raycaster();
    ray.setFromCamera(new T.Vector2((x*count/w-index)*2-1,1-y/h*2),cam);
    const hits=ray.intersectObjects(models[unit].versions.filter(o=>o.visible),true);
    const hit=hits[0]?.object;
    return hit?toolForPart(practiceTools(types[unit]),hit.name):undefined;
  }
  function partBox(unit:number,toolId:string){
    const visible=models[unit]?.versions.find(o=>o.visible);
    if(!visible)return undefined;
    const allowed=practiceTools(types[unit]);
    const box=new T.Box3();
    let found=false;
    for(const o of visible.children){
      if(toolForPart(allowed,o.name)===toolId){
        box.expandByObject(o);found=true;
      }
    }
    return found?box:undefined;
  }
  function partTarget(unit:number,toolId:string):[number,number,number]|undefined{
    const box=partBox(unit,toolId);
    if(!box)return undefined;
    const worldCenter=box.getCenter(new T.Vector3());
    const local=models[unit].group.worldToLocal(worldCenter.clone());
    // Convert Three local (x, y_up, z_right) to Free Drive rig frame (x=forward, y=-z=left, z=y=up)
    // relative to the default follow target (1.55, 0, split ? 1.15 : 0.63).
    const baseZ=split?1.15:.63;
    return [local.x-1.55,-local.z,local.y-baseZ];
  }
  function projectPart(index:number,unit:number,toolId:string){
    const cam=cams[index];
    const box=partBox(unit,toolId);
    if(!cam||!box||w<=0||h<=0)return undefined;
    const center=box.getCenter(new T.Vector3());
    const ndc=center.project(cam);
    const x=((ndc.x+1)/2+index)*(w/count);
    const y=(1-ndc.y)/2*h;
    const inView=ndc.z>=-1&&ndc.z<=1&&x>=index*(w/count)&&x<=(index+1)*(w/count)&&y>=0&&y<=h;
    return {x,y,inView,picked:inView?pick(index,x,y,unit):undefined};
  }
  const ready=()=>Promise.all(models.map(m=>m.group.userData.yardReady)).then(()=>{});
  function customYard(index:number,install:(parent:T.Group)=>()=>void){
    const group=models[index].group;
    group.userData.yard=install(group);
  }
  return {draw,pace,pick,partTarget,projectPart,ready,renderer:r,scene,hour,customYard,deck:models[0].group};
}
