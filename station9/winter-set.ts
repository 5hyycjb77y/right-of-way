// SPDX-License-Identifier: Apache-2.0
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
// Adapted from MutinyBIM fe305646 tools/holiday-wheel/set.ts for the XL renderer.
// The display uses the closed-form plumb pose of the holiday-wheel example.
import {WheelBoard,cabinName} from "./wheel-board";
import {checkPlate,liftStroke,plateParts,pedestals,testPin,type LiftBox} from "./wheel-lift";
import {winter,trees,stalls,poles} from "./winter";
const count=12,height=13,radius=10,drop=1.25,cabinHalf=[.9,.82,.88] as const;

type XYZ = [number,number,number];
const gold=0xffc35a, cream=0xfff0ca, ink=0x13293a, pine=0x116153, red=0xc83142, snow=0xd9edfc;
const tau=Math.PI*2;
let seed=132;
const random=()=> (seed=(seed*16807)%2147483647)/2147483647;
const mats=new Map<string,T.Material>();
function paint(color:number,lit=false) {
  const key=color+"/"+lit;
  if(!mats.has(key)) mats.set(key,lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.7,metalness:.15}));
  return mats.get(key)!;
}
function group(parent:T.Object3D,x=0,y=0,z=0){
  const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
}
function mesh(g:T.Object3D,geom:T.BufferGeometry,c:number,x:number,y:number,z:number,l=false){
  const m=new T.Mesh(geom,paint(c,l));m.position.set(x,y,z);g.add(m);return m;
}
const box=(g:T.Object3D,w:number,h:number,d:number,c:number,x:number,y:number,z:number,l=false)=>mesh(g,new T.BoxGeometry(w,h,d),c,x,y,z,l);
const bulb=(g:T.Object3D,x:number,y:number,z:number,c=cream,r=.065)=>mesh(g,new T.SphereGeometry(r,7,5),c,x,y,z,true);
function beam(g:T.Object3D,a:XYZ,b:XYZ,r:number,c:number,lit=false){
  const u=new T.Vector3(...a),v=new T.Vector3(...b),p=u.clone().lerp(v,.5);
  const obj=mesh(g,new T.CylinderGeometry(r,r,u.distanceTo(v),7),c,p.x,p.y,p.z,lit);
  obj.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize());return obj;
}
function label(g:T.Object3D,text:string,w:number,h:number,x:number,y:number,z:number,color="#ffe6a6",bg="#11322f"){
  const cv=document.createElement("canvas");cv.width=1024;cv.height=Math.round(1024*h/w);
  const ctx=cv.getContext("2d")!;ctx.fillStyle=bg;ctx.fillRect(0,0,cv.width,cv.height);ctx.fillStyle=color;
  ctx.font="bold "+Math.floor(cv.height*.64)+"px Georgia";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(text,512,cv.height*.52,970);
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));m.position.set(x,y,z);g.add(m);
}
// Combine stationary pieces once. No scene traversal or mesh reconstruction during a turn.
function batch(g:T.Group) {
  const bins=new Map<T.Material,T.BufferGeometry[]>();
  for (const m of [...g.children]) if(m instanceof T.Mesh && !m.material.map){
    m.updateMatrix();const b=m.geometry.index?m.geometry.toNonIndexed():m.geometry;
    b.applyMatrix4(m.matrix);const bucket=bins.get(m.material)??[];bucket.push(b);bins.set(m.material,bucket);g.remove(m);
  }
  for (const [material,geos] of bins) g.add(new T.Mesh(mergeGeometries(geos),material));
}
function clockFace(g:T.Group,x:number,y:number,z:number){
  const face=group(g,x,y,z);
  mesh(face,new T.CircleGeometry(1.63,64),cream,0,0,0,true);
  for(const r of [1.68,1.51]) mesh(face,new T.TorusGeometry(r,.055,8,64),ink,0,0,.03);
  for(let i=0;i<60;i++){
    const a=i*tau/60;
    box(face,i%5?.025:.09,i%5?.08:.24,.04,ink,1.34*Math.sin(a),1.34*Math.cos(a),.04).rotation.z=-a;
  }
  batch(face);
  const hands=[.84,1.17].map((h,i)=>{const a=group(face,0,0,.1+i*.04);box(a,.10,h+.2,.06,ink,0,h/2-.1,0);return a});
  bulb(face,0,0,.22,0xb53825,.13);
  const local=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Toronto",hourCycle:"h23",hour:"2-digit",minute:"2-digit"});
  return ()=>{const [hour,min]=local.format(new Date()).split(":").map(Number);
    hands[0]!.rotation.z=-tau*(hour!+min!/60)/12;hands[1]!.rotation.z=-tau*min!/60;};
}
function market(g:T.Group) {
  const front=-9, cx=-17;
  for(let x=-39;x<37;x+=6) {
    box(g,5.98,8,7,0x9c4939,x,4,front-3.6);
    for(const y of [2.3,6])for(const dx of [-1.45,0,1.45]){
      box(g,1.3,2.85,.16,ink,x+dx,y,front);
      for(const j of [-1,1])for(const k of [-1,1])
        box(g,.51,1.23,.05,random()<.68?0xffbb68:0x387486,x+dx+j*.295,y+k*.68,front+.1,true);
    }
    for(const dx of [-2.65,2.65])box(g,.45,8.35,.45,0xb86145,x+dx,4.1,front+.13);
    box(g,6,.2,7.6,snow,x,8.2,front-3.42);
    const door=x%4?1.45:-1.45;
    box(g,1.36,3.68,.25,ink,x+door,1.84,front+.16);
    box(g,1.16,3.36,.11,pine,x+door,1.68,front+.28);
    box(g,.89,2.09,.04,ink,x+door,2,front+.356);
    box(g,.78,1.91,.024,0x387486,x+door,2,front+.392,true);
    box(g,.09,.52,.101,snow,x+door+.476,1.31,front+.39);
    box(g,3.14,.166,.46,snow,x-door*.5,.817,front+.257);
    box(g,6,.16,1.6,x%4?pine:0x73392d,x,4,front+.65).rotation.x=.19;
    for(let i=0;i<12;i++)bulb(g,x-2.75+i*.5,3.87,front+1.48);
  }
  const tower=group(g,cx,0,front+1.8);
  box(tower,6.4,13.5,5,0x7a968d,0,6.75,-1);
  for(let i=-3;i<=3;i++) {
    box(tower,.85,10,.2,0x367480,i*.86,6.8,1.58);
    box(tower,.10,11,.22,cream,i*.86-.4,7,1.73);
  }
  for(let i=1;i<=7;i++)box(tower,6.45,.12,.4,0xa4c5bc,0,1.7*i,1.74);
  for(const s of [-1,1]){
    box(tower,1.1,10.8,4.6,0xb45536,s*3.6,5.4,-.12);
    box(tower,1.4,.3,5.1,snow,s*3.6,10.8,-.12);
    for(const d of [0,.38])beam(tower,[0,16.4-d,2.05],[s*3.55,13.3-d,2.05],.14,0xbcd4cc);
    for(let j=0;j<15;j++)bulb(tower,s*j*.235,16.4-j*.203,2.19,gold,.085);
  }
  for(let i=-15;i<=15;i++) {
    const h=2.9-Math.abs(i)*.18;
    box(tower,.215,h,5.4,0x648d8c,i*.21,13.45+h/2,-.65);
  }
  for(let j=0;j<20;j++){
    const arc=(i:number):XYZ=>[-6+.6*i,4.4+1.9*Math.sin(Math.PI*i/20),3.25];
    beam(tower,arc(j),arc(j+1),.17,pine);bulb(tower,...arc(j),gold,.095);
  }
  label(tower,"COVENT GARDEN MARKET",11.5,1.02,0,5.02,3.46,"#ffe4ad","#942932");
  label(tower,"THEATRE   ↑   LEVEL 2",5.4,.63,0,3.53,2.32);
  const update=clockFace(tower,0,12.15,2.3);batch(tower);return update;
}

import bake from "./winter-light.json";
// Static visibility covers local east [-54,46], south [-34,16].
function contactShadows(g:T.Group){
  const map=new T.TextureLoader().load("data:image/png;base64,"+bake.png);
  map.colorSpace=T.SRGBColorSpace;
  const shade=new T.Mesh(new T.PlaneGeometry(100,50),
    new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;shade.position.set(-4,.009,-9);g.add(shade);
}

function fair(g:T.Group){
  if(typeof Image!=="undefined")contactShadows(g);
  box(g,180,.2,155,0x8ba7be,0,-.101,-20);
  for(let x=-42;x<=42;x+=2)box(g,.024,.012,50,0x7895af,x,0,5);
  for(let z=-18;z<30;z+=2)box(g,90,.012,.025,0x7895af,0,0,z);
  for(const [x,z,h] of trees){
    for(let j=0;j<4;j++){
      const r=h*(.27-j*.042),y=h*(.31+j*.164);
      mesh(g,new T.ConeGeometry(r,h*.43,11),j%2?0x145a47:0x164335,x,y,z);
      mesh(g,new T.ConeGeometry(r*.78,h*.33,11),snow,x,y+h*.057,z);
      for(let k=0;k<17;k++)bulb(g,x+r*.88*Math.cos(k*2.4),y-h*.15+.06*Math.sin(k),z+r*.88*Math.sin(k*2.4),k%3?gold:0xff7951);
    }
    bulb(g,x,h*1.02,z,cream,.18);
  }
  for(const [x,z] of stalls){
    // A recessed hatch, with crockery and stock behind the counter.
    box(g,3.3,2.6,1.03,0x73392d,x,1.3,z-.635);
    box(g,3.3,.91,1.26,0x73392d,x,.455,z+.52);
    box(g,3.3,.36,1.28,0x73392d,x,2.42,z+.5);
    for(const s of [-1,1])box(g,.22,1.35,1.31,0x73392d,x+s*1.54,1.57,z+.5);
    box(g,2.96,1.31,.05,0xffae52,x,1.57,z-.09,true);
    box(g,3.32,.09,1.41,snow,x,.92,z+.54);
    for(const h of [1.33,1.81]){
      box(g,2.88,.053,.38,ink,x,h,z+.11);
      for(let i=-3;i<=3;i++){
        box(g,.233,.214,.21,i%2?pine:0x73392d,x+i*.35,h+.136,z+.13);
        box(g,.246,.039,.213,snow,x+i*.35,h+.241,z+.13);
      }
    }
    for(let i=-1;i<=1;i++){
      const px=x+i*.45;
      if(x<0){
        mesh(g,new T.CylinderGeometry(.106,.083,.206,12),pine,px,1.068,z+.881);
        mesh(g,new T.TorusGeometry(.06,.015,6,12),snow,px+.099,1.082,z+.881);
      }else{
        box(g,.367,.024,.375,ink,px,.978,z+.9);
        for(let k=0;k<3;k++)mesh(g,new T.CylinderGeometry(.137,.14,.031,10),0x73392d,px,1.008+k*.039,z+.9);
      }
    }
    for(const s of [-1,1]){
      box(g,.49,.35,.36,ink,x+s*.991,1.145,z+.83);
      box(g,.46,.29,.031,pine,x+s*.991,1.145,z+1.015);
      for(let j=0;j<3;j++)box(g,.31-.035*j,.018,.023,snow,x+s*.991,1.203-j*.069,z+1.038);
    }
    for(const s of [-1,1]) box(g,2.2,.2,3,snow,x+s*.96,3,z).rotation.z=-s*.49;
    label(g,x<0?"HOT COCOA":"GINGERBREAD",3.1,.47,x,2.42,z+1.27);
  }
  for(let i=0;i<120;i++){
    const x=-30+i*.5,y=7.8-2.3*Math.abs(Math.sin(x*Math.PI/15));
    bulb(g,x,y,-5.2,i%4?cream:gold,.079);
  }
  for(const x of poles)beam(g,[x,0,-5.2],[x,8,-5.2],.06,ink);
}

function set(scene:T.Group){
  seed=132;
  const lot=group(scene);
  fair(lot);const clock=market(lot);
  const axle=group(scene,0,height,0),stands=group(scene);
  for (const s of [-1,1]){
    const z=s*1.14;
    for(const r of [radius,radius-.65,2.1,1.6])mesh(axle,new T.TorusGeometry(r,.095,8,120),cream,0,0,z);
    for(let i=0;i<count;i++){
      const a=tau*i/count;
      const p=(r:number,b:number):XYZ=>[r*Math.sin(b),-r*Math.cos(b),z];
      beam(axle,p(1.7,a),p(radius,a),.106,red);
      for(const sign of [-1,1])beam(axle,p(2.1,a),p(radius-.65,a+sign*Math.PI/count),.04,cream);
      beam(axle,p(radius,a),p(radius-.65,a+tau/count),.049,0xffba60);
      for(let j=0;j<7;j++)bulb(axle,...p(2.35+j*.99,a),gold,.075);
      for(let j=0;j<12;j++)bulb(axle,...p(radius-.03,a+j*tau/144),i%2?cream:gold,.095);
      beam(axle,p(radius,a),[radius*Math.sin(a),-radius*Math.cos(a),0],.072,ink);
    }
    for(const dx of [-5.7,5.7]){
      beam(stands,[dx,0,s*2.65],[0,height,s*1.52],.29,0x216e76);
      beam(stands,[dx+.35,0,s*2.65],[0,height,s*1.52],.09,cream);
      box(stands,1.9,.52,1.55,0x43566c,dx,.26,s*2.65);
    }
  }
  beam(axle,[0,0,-2],[0,0,2],.7,ink);
  mesh(axle,new T.CircleGeometry(1.52,52),0x962d36,0,0,2.04);
  for(let i=0;i<12;i++){const a=tau*i/12;beam(axle,[0,0,2.12],[Math.sin(a)*(i%2?.72:1.31),Math.cos(a)*(i%2?.72:1.31),2.12],.085,gold,true)}
  bulb(axle,0,0,2.18,cream,.29);
  const pods=Array.from({length:count},(_,i)=>{
    const g=group(scene),c=i===0?gold:i%2?red:pine;
    const [x,z,y]=cabinHalf;
    box(g,x*2,.07,z*2,c,0,-y+.035,0);
    box(g,x*2,.61,.05,c,0,-y+.375,-z+.025);
    const door=group(g,-x,-.54,z);door.name="Latch";
    box(door,2*x,.61,.05,c,x,0,0);
    for(const s of [-1,1])box(g,.05,.61,z*2,c,s*(x-.025),-y+.375,0);
    box(g,x*2,.125,z*2,c,0,y-.065,0);
    box(g,x*2,.064,.05,cream,0,-.19,-z);
    for(const s of [-1,1]){
      for(const t of [-1,1])box(g,.075,1.1,.075,c,s*(x-.04),.31,t*(z-.04));
      beam(g,[0,drop,0],[s*.71,y,0],.046,ink);
      box(g,.35,.24,1.4,0x793d32,s*.58,-.23,0);
      if(s<0){
       box(g,1.57,.72,.04,0xffbd65,0,.26,s*.67,true);
       for(const j of [-1,0,1])box(g,.058,1,.06,ink,j*.57,.28,s*.71);
      }else{
       box(door,1.8,.07,.048,cream,x,.38,0);
       box(door,1.8,.05,.048,ink,x,.53,0);
      }
      for(let k=0;k<7;k++)bulb(g,-.75+k*.25,.76,s*.82,cream,.045);
    }
    label(door,String(i+1).padStart(2,"0"),.61,.43,x,0,.03,"#fff6d5","#182e41");batch(g);return g;
  });
  batch(lot);batch(stands);batch(axle);
  lot.children.forEach(o=>{if(o instanceof T.Mesh&&!o.material.map&&o.material.color.getHex()===0x8ba7be)o.receiveShadow=true});
  for(const part of [axle,...pods])part.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=true});
  return {axle,pods,clock};
}

function stage(scene:T.Group){
  const rig=group(scene,-14,0,3.3);
  const dims=[2.94,.12,.1] as const;
  const bar=box(rig,2*dims[0],2*dims[2],2*dims[1],0x202638,0,0,.95);
  for(let i=-6;i<=6;i++)bulb(bar,i*.445,0,.12,cream,.085);
  const phases=[group(rig),group(rig),group(rig),group(rig)];
  const [deck,towers,roof,show]=phases as [T.Group,T.Group,T.Group,T.Group];
  for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    const x=-3+2*i,z=j-1;
    box(deck,1.97,.19,.98,0x243041,x,.84,z);
    for(const s of [-1,1])for(const t of [-1,1])beam(deck,[x+s*.89,0,z+t*.4],[x+s*.89,.78,z+t*.4],.047,0x7b8890);
  }
  box(deck,8,.76,.07,ink,0,.39,1.46);
  label(deck,"ROTARY SQUARE   ✦   LIVE",6.1,.59,0,.43,1.52);
  for(const s of [-1,1])for(const t of [-1,1]){
    const x=3.74*s,z=1.24*t;
    for(const a of [-1,1])for(const b of [-1,1])beam(towers,[x+a*.15,.94,z+b*.15],[x+a*.15,5.72,z+b*.15],.046,0xc1d3de);
    for(let i=0;i<12;i++)beam(towers,[x+(i%2?-.15:.15),.94+i*.39,z+.15],[x+(i%2?.15:-.15),1.33+i*.39,z+.15],.033,snow);
  }
  box(roof,8.55,.26,3.7,ink,0,5.81,0);
  box(roof,8.6,.09,3.8,snow,0,5.98,0);
  box(roof,7.3,4.64,.1,0x431336,0,3.27,-1.44);
  for(let i=0;i<32;i++)bulb(roof,-3.875+i*.25,5.62,1.76,gold,.069);
  label(show,"BEEP BEEP!",5.85,1.06,0,4.49,-1.22,"#fff5ac","#93203e");
  for(const s of [-1,1])box(show,.8,1.68,.68,ink,s*3.08,1.78,.72);
  const players=[-1,0,1].map((n,i)=>{
    const g=group(show,n*1.75,.96,.25);
    const c=[0x38bda6,0xffc744,0xe8395e][i]!;
    box(g,.62,.76,.46,c,0,.86,0);
    const arms=[-1,1].map(k=>{
      box(g,.17,.52,.2,ink,k*.18,.26,0);
      const arm=group(g,k*.24,1.14,0);
      beam(arm,[0,0,0],[k*.31,.26,n*.12],.11,c);
      bulb(arm,k*.31,.26,n*.12,cream,.12);
      return arm;
    });
    g.userData.arms=arms;
    mesh(g,new T.SphereGeometry(.35,12,10),[0xb96e49,0xefab78,0x9d6245][i]!,0,1.55,0);
    mesh(g,new T.ConeGeometry(.44,.54,12),c,0,1.99,0);bulb(g,0,2.26,0);
    for(const k of [-1,1])box(g,.05,.07,.04,ink,k*.12,1.55,.327);
    batch(g);return g;
  });
  const bus=group(show,0,0,1.03);
  box(bus,3.9,.92,.16,0xffb72e,0,1.8,0);
  for(let i=-2;i<=2;i++)box(bus,.58,.43,.04,0x14475f,i*.73,1.97,.11);
  for(const s of [-1,1]){mesh(bus,new T.CircleGeometry(.31,24),ink,s*1.31,1.34,.14);bulb(bus,s*1.31,1.34,.17,cream,.11)}
  for(const i of [-1,0,1])bulb(show,i*2,5.27,1.06,cream,.185);
  for(const g of phases)batch(g);
  return {players,bus,bar};
}

export function placeCabin(p:T.Vector3,turn:number,i:number){
  const a=turn+i*tau/count;
  return p.set(radius*Math.sin(a),height-drop-radius*Math.cos(a),0);
}
export function mountWinter(scene:T.Scene,root:HTMLElement,ring:()=>void){
  const square=group(scene,winter.x,.014,-winter.y);
  const ride=set(square),show=stage(square);
  show.bar.position.y=5.34;
  ride.pods.forEach((pod,i)=>pod.name="Cabin "+String(i+1).padStart(2,"0"));
  const station=group(square,0,0,0),lever=group(station,-1.43,.63,2.06);
  const plate=group(station,0,0,1.98);
  plate.name="Wheel lift";
  // The renderer and the vertical sweep consume the same measured pieces.
  const solid=(g:T.Group,b:LiftBox,c:number,lit=false)=>{
    const [e,n,u]=b.center,[w,d,h]=b.size;
    return box(g,w/1000,h/1000,d/1000,c,e/1000,u/1000,(g===plate?0:plate.position.z)-n/1000,lit);
  };
  plateParts.forEach((b,i)=>solid(plate,b,!i?ink:i%2?gold:cream,i%2===1));
  for(const post of pedestals)solid(station,post,pine);
  bulb(station,-1.43,.73,2.06,gold,.13);
  const signal=bulb(station,1.43,.73,2.06,gold,.13);
  const pin=solid(station,testPin(false),cream,true);
  pin.name="Wheel test pin";
  batch(plate);
  beam(lever,[0,0,0],[0,.43,0],.039,gold);
  bulb(lever,0,.43,0,red,.109);
  label(station,"P   •   CALL A CAR",2.08,.32,-2.41,.73,2.27);
  const dial=mesh(station,new T.CircleGeometry(.34,24),gold,1.43,.88,2.27);
  const needle=box(station,.045,.25,.04,ink,1.43,1,2.31);
  const board=new WheelBoard();
  const menu=document.createElement("div");
  menu.id="wheelCall";menu.hidden=true;
  menu.style.cssText="position:absolute;left:50%;transform:translateX(-50%);top:max(84px,25%);z-index:10;pointer-events:auto;text-align:center;width:max-content;max-width:94vw;box-sizing:border-box;background:#102e39;border-radius:12px;padding:5px";
  menu.innerHTML='<select aria-label="Call a numbered cabin"></select><button type="button"></button><button type="button">Exit</button><button type="button" data-pin>Test stop</button><output aria-live="polite" aria-atomic="true"></output>';
  const pick=menu.querySelector("select")!,[act,exit,test]=menu.querySelectorAll("button");
  const receipt=menu.querySelector("output")!;
  receipt.style.cssText="display:block;white-space:normal;font:600 13px/1.4 system-ui;padding:4px 7px 2px;color:#d3eeef";
  for(const item of [pick,act,exit,test])item.style.cssText="font:bold 14px system-ui;padding:4px 8px;min-height:44px;min-width:44px;color:#102e39;background:#ffd576;border:0;border-radius:9px;margin:1px";
  test.style.background="#d9e8f4";
  exit.style.background="#b5e8e0";
  ride.pods.forEach((_,i)=>pick.add(new Option(cabinName(i),String(i))));
  root.append(menu);
  let last=-1,away=false,inward=false;
  function placePin(on:boolean){
    inward=on;
    pin.position.x=testPin(on).center[0]/1000;
    pin.material=paint(on?0xff653d:cream,true);
  }
  function report(state:string,text:string){
    const color=state==="clear"?0x7be5c0:state==="idle"?gold:0xff774e;
    signal.material=paint(color,true);
    receipt.style.color=state==="clear"?"#99f6d4":state==="idle"?"#d3eeef":"#ffb877";
    receipt.textContent=text;
    menu.dataset.plate=state;
  }
  const idle=()=>report("idle","Lift plate · Test the stop before calling a car");
  idle();
  // The test pin can change only when the plate is down and unoccupied.
  // The same unobstructed interval covers the return trip with this pin fixed.
  function call(){
    try{
      const proof=checkPlate(inward);
      if(proof.state==="clear"&&!inward){
        report("clear","Plate clear · "+proof.prefix.distanceMm+" mm past posts and pin");
        board.call(pick.selectedIndex);return;
      }
      if(proof.state==="blocked"&&proof.firstContactMm!==null&&proof.contacts[0]?.obstacleId==="test-pin"){
        report("blocked","Plate held · Pin contact at "+proof.firstContactMm+" mm");return;
      }
    }catch(error){console.warn("Wheel plate check unavailable",error)}
    report("not-proven","Plate held · Clearance unconfirmed");
  }
  test.onclick=()=>{
    if(menu.hidden||board.mode!=="pass"||inward)return;
    placePin(true);call();test.blur();
  };
  function press(){
    if(menu.hidden)return;
    if(board.mode==="pass"){placePin(false);call()}
    else board.press();
    act.blur();
  }
  pick.onchange=()=>{if(!menu.hidden&&!board.aboard)call();pick.blur()};
  act.onclick=press;
  exit.onclick=()=>{board.reset();away=true;menu.hidden=true};
  // The observer rides at seated eye height with the plumb cabin. The
  // grounded position stays reserved until the plate returns.
  scene.userData.wheelView=(cam:T.PerspectiveCamera)=>{
   if(!board.aboard)return false;
   const p=ride.pods[board.index].position;
   const d=Math.max(0,(board.deck-.25)/.75);
   cam.position.set(winter.x+p.x,.014+p.y-.81+1.22,-winter.y+.14+d*1.92);
   cam.lookAt(cam.position.x-.32,cam.position.y-.16-.23*(1-Math.cos(board.turn+board.index*tau/count)),cam.position.z+1);
   cam.near=.042;cam.fov=80;
   return true;
  };
  const draw=(tick:number,x:number,y:number,onFoot:boolean,disabled:boolean)=>{
    const near=onFoot&&Math.abs(x-winter.x)<4.6&&y<winter.y&&y>winter.y-7;
    if(!near){
      away=false;if(board.mode!=="pass")board.reset();
      if(menu.dataset.plate!=="idle"){placePin(false);idle()}
    }
    menu.hidden=!near||disabled||away;
    act.disabled=["coming","dock","board","leave"].includes(board.mode);
    pick.hidden=board.aboard;
    exit.hidden=!board.aboard;
    test.hidden=board.mode!=="pass"||inward;
    receipt.style.display=board.aboard?"none":"block";
    const text=(act.disabled?"":"P  ")+(inward?"Pull pin & call":board.button);
    if(act.textContent!==text)act.textContent=text;
    square.visible=Math.hypot(x-winter.x,y-winter.y)<420;
    if(!square.visible)return;
    const second=Math.floor(tick/60);
    if(second!==last){ride.clock();last=second}
    const turn=board.turn;
    const beta=board.index*tau/count;
    needle.rotation.z=-beta;needle.position.set(dial.position.x+.119*Math.sin(beta),.88+.119*Math.cos(beta),2.31);
    lever.rotation.x=board.mode==="brake"||board.mode==="open"?1.04:.12;
    plate.position.y=liftStroke/1000*Math.min(1,board.deck*4);
    ride.pods.forEach((p,i)=>p.getObjectByName("Latch")!.rotation.y=i===board.index?-1.54*Math.min(1,board.deck*4):0);
    ride.axle.rotation.z=turn;
    ride.pods.forEach((pod,i)=>placeCabin(pod.position,turn,i));
    const beat=tick*tau*145/3600;
    show.bus.position.x=1.1*Math.sin(beat/8);
    show.players.forEach((p,i)=>{
      const swing=Math.sin(beat+i*2);
      p.position.y=.96+.16*Math.max(0,swing);
      p.rotation.z=.09*swing;
      for(const arm of p.userData.arms)arm.rotation.z=.42*swing;
    });
  };
  const controls=Object.assign(draw,{
    step(){if(board.step())ring()},
    key(code:string){
      if(menu.hidden)return false;
      if(code==="KeyP"){press();return true}
      if(board.aboard&&code==="Escape"){exit.click();return true}
      return board.aboard&&!["Tab","Space","Enter"].includes(code)
    }
  });
  // Object.assign would read a getter once and freeze the initial false.
  return Object.defineProperty(controls,"riding",{get:()=>board.aboard}) as typeof controls & {readonly riding:boolean};
}
