import {structure} from "./sites";
import * as T from "three";
import {sin,cos} from "../../spine/deterministic-math";
import {hitch,type Body} from "./physics";
import {type Yard} from "./game";
import {bayX,bayZ,bayCount,pieces} from "./shed";
import {pose} from "./clip";
import {apron} from "./quay";

import {shotFor,shore,type Lens} from "./camera";
import type {Pair} from "./rivals";

const steel=0x243847,rubber=0x172531,glass=0x28576a,ivory=0xfff0c9,amber=0xffb21c,red=0xe45333;
const memberColor:Record<string,number>={column:red,beam:amber,brace:0xff7430,transfer:0x168c91,anchor:steel,
 ring:0x017c83,hopper:0x506d72,hatch:red,cap:amber,roof:0x338589,wall:0x709197,parapet:amber,floor:0xe2dac8};
const paint=[amber,0x009894,0xf25f36,0xd8dcce,0x4274a5,0xe66536,0xeeba34,0x72c1be];
const half=Math.PI/2;
export function createView(canvas:HTMLCanvasElement,low:boolean){
 const renderer=new T.WebGLRenderer({canvas,antialias:!low,alpha:false,powerPreference:"high-performance"});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-25,25,15,-15,.1,250);
 scene.background=new T.Color(0xcedacb);scene.fog=new T.Fog(0xe4dcc4,123,196);
 scene.add(new T.HemisphereLight(0xfff6e8,0xb1c8da,1.85));
 const sun=new T.DirectionalLight(0xffe3b6,2.12);sun.position.set(-28,40,18);scene.add(sun);
 const matte=new T.MeshLambertMaterial(),dummy=new T.Object3D(),col=new T.Color();
 const pool=(g:T.BufferGeometry,n:number,material:T.Material=matte)=>{
  const mesh=new T.InstancedMesh(g,material,n);mesh.frustumCulled=false;mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);return mesh;
 };
 const terrain=pool(new T.BoxGeometry(),4800),boxes=pool(new T.BoxGeometry(),3200);
 const wheels=pool(new T.CylinderGeometry(.5,.5,1,12),250);
 const smoke=pool(new T.IcosahedronGeometry(.5,0),640,new T.MeshLambertMaterial({transparent:true,opacity:.24,depthWrite:false}));
 const glow=pool(new T.BoxGeometry(),320,new T.MeshBasicMaterial());
 let target=terrain,bank=-1;
 const accent=[0xffad20,0x1cf0d2];
 function block(x:number,y:number,z:number,w:number,h:number,d:number,color:number,yaw=0,roll=0,mesh=target,q?:number[]){
  const sign=bank===1?-1:1;
  dummy.position.set(x,y,bank<0?z:shore(bank,z));dummy.scale.set(w,h,d);
  if(q)dummy.quaternion.set(sign*q[0],sign*q[1],q[2],q[3]);
  else dummy.rotation.set(sign*roll,-sign*yaw,0,"YXZ");
  dummy.updateMatrix();mesh.setMatrixAt(mesh.count,dummy.matrix);mesh.setColorAt(mesh.count++,col.setHex(color));
 }
 function upload(mesh:T.InstancedMesh){
  mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor){
   mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,mesh.count*3);
   mesh.instanceColor.needsUpdate=true;
  }
 }
 // Permanent wharf, inlaid road markings, container cranes and quay furniture.
 block(0,-.65,0,300,.65,260,0x26596d);
 for(let i=0;i<150;i++){
  block((i*17)%144-72,-.30,(i*23)%17-8,1+i%5*.6,.015,.085,i%3?0x427b8e:0x74a8ad);
 }
 for(bank=0;bank<2;bank++){
 block(0,-.08,-28,88,.26,.65,accent[bank]);
 for(let i=-42;i<43;i+=3)block(i,.24,-27.6,1.5,.45,.42,accent[bank]);
 block(0,-.2,0,88,.4,56,0xa2a39a);
 if(!low)for(let x=-40;x<=40;x+=5)for(let z=-25;z<=25;z+=6)
  block(x,0,z,4.963,.023,5.96,[0x9d9b8d,0xa19f92,0x99998e,0xaaa697][Math.abs(x+z)%4]);
 for(const z of [-17,5,18]){
  block(0,.017,z,88,.02,7.1,0x4f5c60);
  for(const side of [-1,1]){
   block(0,.034,z+side*3.22,88,.012,.1,0xe1cd8f);
   block(0,.035,z+side*1.04,88,.013,.22,0x485357);
  }
  for(let x=-42;x<43;x+=4)block(x,.04,z,2.2,.012,.11,ivory);
 }
 for(let x=-42;x<43;x+=2){
  block(x,.24,-26,1.95,.44,.45,x%4?amber:steel);
  block(x,.24,26,1.95,.44,.45,x%4?amber:steel);
 }
 for(const x of [-38,-30,31,39])for(const z of [-22,12,22])for(let i=0;i<(Math.abs(x+z)%3)+1;i++){
  const y=1.3+2.6*i,c=paint[Math.abs(x+z+i)%8];
  block(x,y,z,6,2.52,2.4,c);
  if(!low)for(let j=-2.8;j<3;j+=.4)block(x+j,y,z+1.22,.09,2.32,.09,c);
  block(x,y+1.22,z,6.06,.09,2.52,steel);
 }
 for(const x of [-40,40]){
  for(const a of [-1,1]){
   block(x+a*4,6,33,.65,12,.8,red);
   block(x+a*4,.7,33,1.5,1.4,4,steel);
  }
  block(x,12,33,10,1.2,1.8,red);block(x,13,38,1.6,.8,25,red);
  block(x,10,27,1.2,2,1.5,ivory);block(x,10,26.2,1,.9,.1,glass);
  for(const z of [44,31])block(x,8,z,.08,10,.08,steel);
 }
 for(let x=-36;x<38;x+=9){
  block(x,3.8,-23,.16,7.6,.16,steel);block(x,7.6,-23,1.9,.28,.48,steel);
  block(x,7.55,-22.73,1.65,.18,.08,ivory);
 }
 for(let i=0;i<50;i++){
  const x=(i*17)%98-49,z=55+i%4*8,h=5+i%11;
  block(x,h/2,z,5,h,7,0x7b9092);block(x,h+.1,z,5.12,.2,7.12,steel);
 }
 }
 upload(terrain);target=boxes;
 function vehicle(b:Body,selected:boolean,tick:number){
  const c=cos(b.yaw),s=sin(b.yaw),color=b.id===0?accent[bank]:paint[b.id+bank*4],w=b.w*2,l=b.l*2;
  const local=(x:number,y:number,z:number,a:number,h:number,d:number,k:number,mesh=boxes,roll=0)=>
   block(b.x+x*c-z*s,y-(b.brake?x*.055:0),b.z+x*s+z*c,a,h,d,k,b.yaw,roll,mesh);
  local(.36,.065,-.26,l+.4,.035,w+.4,0x37434a);
  local(0,.89,0,l,.66,w*.91,steel);
  local(-l*.09,1.32,0,l*.79,.72,w,color);
  local(-l*.22,2.2,0,l*.29,1.5,w*.73,steel);
  local(-l*.22,2.37,0,l*.3,1.04,w*.75,glass);
  local(-l*.22,3,0,l*.34,.18,w*.84,color);
  local(-l*.22,3.18,0,.26,.26,.26,b.brake&&tick%8<4?0xff3311:amber,glow);
  for(const side of [-1,1]){
   local(-l*.22,2.4,side*w*.38,.07,1.1,.05,steel);
   local(-l*.22,2.73,side*w*.38,l*.26,.06,.04,0x90c9d6);
   for(const x of [-l*.31,l*.31]){
    local(x,.74,side*w*.46,1.46,.45,1.46,rubber,wheels,half);
    local(x,.74,side*(w*.46+.235),.8,.08,.8,color,wheels,half);
    local(x,.74,side*(w*.46+.295),.34,.07,.34,steel,wheels,half);
   }
   local(l*.48,1.15,side*w*.31,.12,.22,.36,ivory,glow);
   local(-l*.48,1.15,side*w*.32,.12,.2,.34,red,glow);
   local(-l*.41,1.8,side*w*.32,.13,1.8,.13,steel);
  }
  if(b.rig==="flatbed"){
   const t=hitch(b);block(t.x,1.05,t.z,6,.34,2.4,0x9c6241,t.yaw);
   for(const side of [-1,1]){
    block(t.x-sin(t.yaw)*side,1.24,t.z+cos(t.yaw)*side,6,.18,.16,amber,t.yaw);
    block(t.x-cos(t.yaw)*1.9-sin(t.yaw)*side,.55,t.z-sin(t.yaw)*1.9+cos(t.yaw)*side,1.09,.44,1.09,rubber,t.yaw,half,wheels);
   }
  }else{
   const reach=b.rig==="reach",high=reach?3.95:2.3;
   for(const side of [-1,1]){
    local(l*.19,high*.75,side*w*.23,l*.6,.38,.28,color);
    local(l*.43,high*.61,side*w*.23,.22,high*.76,.26,steel);
   }
   if(reach)local(l*.45,high,0,.64,.45,w*1.25,amber);
   else if(b.rig==="loader"){
    local(l*.47,.83,0,.34,1.42,w*1.05,color);local(l*.51,.23,0,.94,.22,w*1.07,steel);
   }else for(const side of [-1,1])local(l*.51,.32,side*.52,1.44,.14,.16,steel);
  }
  if(selected){
   for(const side of [-1,1])local(0,.083,side*(b.w+.45),l,.035,.09,0xafffd2,glow);
   local(0,4.1,0,.75,.18,.75,0x9affc0,glow);
  }
 }
 function clouds(x:number,z:number,age:number,id:number){
  if(age<0||age>100)return;
  let seed=id+41;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<(low?18:72);i++){
   const a=random()*6.28,v=random(),t=(age-24*random())/60,g=random();
   if(t<0||t>1.25)continue;
   const r=(1+v*5)*t,px=x+cos(a)*r,pz=z+sin(a)*r;
   if(i%3){
    const d=(1+v*3.6)*(1.35-t)*.95;
    block(px,.35+g*t*3,pz,d,d*.83,d,i%2?0xe7d6ae:0xb8a687,a,t,smoke);
   }else{
    const y=.26+(5+g*6)*t-10*t*t;if(y<0)continue;
    block(px,y,pz,.1+v*.24,.12,.14,i%4?0x70685d:amber,a,t*9,i%4?boxes:glow);
   }
  }
 }
 let visibleBank=-1;
 let cx=-3,cz=-2,span=42,lastCut="";
 function draw(pair:Pair,side:number,id:number,lens:Lens,snap=false){
  boxes.count=wheels.count=smoke.count=glow.count=0;
  const aspect=canvas.clientWidth/canvas.clientHeight;
  const view=shotFor(pair,lens,side,id,aspect<.85);
  const shot=lens+":"+(view.cut?pair[view.focus].shot.tick+"/"+view.focus:"wide");
  const ease=snap||lastCut!==shot?1:.08;lastCut=shot;
  cx+=(view.x-cx)*ease;cz+=(view.z-cz)*ease;span+=(view.span-span)*ease;
  const wide=Math.max(span,span*.61*aspect);
  camera.left=-wide/2;camera.right=wide/2;camera.top=wide/2/aspect;camera.bottom=-camera.top;
  const close=view.cut||lens==="amber"||lens==="tide";
  visibleBank=close?view.focus:-1;
  const high=close&&pair[view.focus].buildingId!=="shed"&&pair[view.focus].stacks;
  camera.position.set(cx+(close?20:13),close?41:43,cz+(close?48:95));camera.lookAt(cx,high?4:1.8,cz);camera.updateProjectionMatrix();
  for(bank=0;bank<2;bank++){
   if(close&&view.focus!==bank)continue;
   quay(pair[bank],side===bank?id:-1,wide,close);
  }
  for(const mesh of [boxes,wheels,smoke,glow])upload(mesh);
  renderer.render(scene,camera);return renderer.info.render.calls;
 }
 function quay(s:Yard,seat:number,wide:number,close:boolean){
  const {tick}=s;
  for(const pile of s.piles){
   if(pile.phase==="clear")continue;
   const pad=apron(pile);
   if(pile.phase==="tip"){
    for(const side of [-1,1]){
     block(pad.x+side*pad.l,.068,pad.z,.11,.02,pad.w*2,red,0,0,glow);
     block(pad.x,.068,pad.z+side*pad.w,pad.l*2,.02,.11,red,0,0,glow);
    }
   }
   for(const p of pile.tiers){
    if(Math.abs(p.x-cx)>wide*.5+14)continue;
    block(p.x+.25,p.id*.001+.061,p.z-.22,p.l*2+.36,.012,6.4,0x4a4941);
    const c=[0x007c83,0xf29d22,0xe55532,0x426c97,0xe4d6af][(p.id+pile.id*2+bank*2)%5],a=p.roll;
    const ca=cos(a),sa=sin(a);
    const part=(x:number,y:number,z:number,l:number,h:number,d:number,k:number)=>
     block(p.x+y*sa+z*ca,p.y+y*ca-z*sa,p.z-x,l,h,d,k,-half,a);
    part(0,0,0,6,2.5,2.38,c);
    for(const side of [-1,1]){
     if(!low&&close)for(let j=-2.8;j<3;j+=.31)part(j,0,side*1.205,.105,2.31,.055,c);
     for(const y of [-1.22,1.22])part(0,y,side*1.2,6.06,.12,.12,steel);
     for(const z of [-.96,-.26,.26,.96])part(side*3.016,0,z,.09,2.33,.065,ivory);
    }
    part(-1.94,.56,1.25,1.18,.42,.035,ivory);
    if(!low)for(let j=-2.29;j<-1.58;j+=.18)part(j,.56,1.28,.07,.26,.03,steel);
   }
   if(pile.start>=0)clouds(pad.x,pad.z,tick-pile.start-52,pile.id);
  }
  const site=structure(s);
  if(site){
   const {bays,dz}=site;
   for(const p of bays.pieces){
    const b=bays[p.bay];
    if(!p.part){
     block(p.x,.05,p.z+dz,p.w-.05,.08,p.d,0x707475);
     for(let k=-2;k<=2;k++)block(p.x+k,.105,p.z+dz+p.d/2+.2,.55,.02,.39,k%2?steel:amber,-.32);
     if(b.start>=0)clouds(p.x,p.z+dz,tick-b.start-34,2+p.bay);
     continue;
    }
    if(b.removed&(1<<p.part))continue;
    const pose=bays.pose(b.variant,b.start<0?0:tick-b.start,p.part);
    const color=memberColor[p.kind]??0xc5cbbf;
    block(bays.bayX(p.bay)+pose.x,pose.y,-7+pose.z+dz,p.w,p.h,p.d,color,0,0,boxes,pose.q);
   }
  }else{
   for(let i=0;i<bayCount;i++){
    const x=bayX(i);block(x,.05,bayZ(i),4.95,.08,6.35,0x707475);
    for(let k=0;k<8;k++)block(x-2.22+k*.62,.105,bayZ(i)+3.32,.32,.02,.56,k%2?steel:amber,-.32);
   }
   for(const p of pieces){
    const bay=s.bays[p.bay];if(!p.part||bay.removed&(1<<p.part))continue;
    const f=pose(bay.variant,bay.start<0?0:tick-bay.start,p.part);
    const x=bayX(p.bay)+f.x,z=f.z+bayZ(p.bay);
    const color=p.kind==="column"?red:p.kind==="beam"?amber:p.kind==="wall"?0x709197:0xd1d4c3;
    block(x,f.y,z,p.w,p.h,p.d,color,0,0,boxes,f.q);
    if(p.kind==="slab"&&bay.start<0){
     for(let k=-2.2;k<=2.3;k+=.45)block(x+k,f.y+.16,z,.06,.06,5.95,0x9caeb0);
     block(x,6.57,z,2,.12,4,0x51737b);
    }
    if(p.kind==="wall"&&bay.start<0){
     for(let k=-1.8;k<2;k+=.8)block(x+k,4.4,z+.14,.73,1.3,.12,glass);
    }
   }
   for(const bay of s.bays)if(bay.start>=0)clouds(bayX(bay.id),bayZ(bay.id)+1,tick-bay.start-34,2+bay.id);
  }
  for(const m of s.machines){
   if(low&&Math.abs(m.x-cx)>wide*.5+22)continue;
   vehicle(m,m.id===seat,tick);
  }
  for(const p of s.people){
   const h=p.chair?1:1.4;
   block(p.x,h,p.z,.5,.74,.38,amber);block(p.x,h+.54,p.z,.4,.41,.4,0x995f40);
   block(p.x,h+.78,p.z,.52,.18,.5,ivory);
   for(const side of [-1,1]){
    block(p.x+side*.15,h-.78,p.z,.2,.9,.28,steel);
    if(p.chair)block(p.x+side*.39,.44,p.z,.87,.11,.87,steel,half,half,wheels);
   }
   for(let i=0;i<8;i++)block(p.x+cos(i*Math.PI/4)*1.25,.4,p.z+sin(i*Math.PI/4)*1.25,.14,.8,.14,amber);
  }
 }
 function resize(){renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)}
 resize();window.addEventListener("resize",resize);
 function anchor(side:number,x:number,z:number){
  if(visibleBank!==-1&&visibleBank!==side)return;
  const p=new T.Vector3(x,3.8,z).project(camera);
  return {x:(1+p.x)/2,y:(1-p.y)/2};
 }
 return Object.assign(draw,{anchor});
}
