import * as T from "three";
import {effect} from "../render/provenance";
import {nodes} from "../royale/roads";
import type {Driven} from "../royale/driven";
import type {Match} from "../royale/match";
import {ROLLING_TOY_NODES} from "./rolling";

export function courseRollingToybox(m:Driven,group:T.Group){
 const unitBox=new T.BoxGeometry(1,1,1);
 const paint=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false});
 const ink=paint(0x0b1724),gold=paint(0xffb22d),lime=paint(0x58ffcc),red=paint(0xff4324),steel=paint(0x7c96a8);
 function box(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){
  const o=new T.Mesh(unitBox,mat);
  o.position.set(x,y,z);o.scale.set(w,h,d);
  effect(o,"yard-dressing");
  parent.add(o);
  return o;
 }

 // 1. Scheduled Road Train Crossing
 const trA=nodes[ROLLING_TOY_NODES.trainA],trB=nodes[ROLLING_TOY_NODES.trainB];
 const trRoot=new T.Group();
 trRoot.position.set((trA.x+trB.x)/2,0,-trA.y);
 group.add(trRoot);
 const trConsist=new T.Group();
 trRoot.add(trConsist);
 for(let c=0;c<4;c++){
  box(trConsist,0,1.5,c*5.2-7.8,2.6,2.8,4.6,c===0?gold:ink);
  box(trConsist,0,2.2,c*5.2-7.8,2.7,.65,4.2,c===0?ink:gold);
 }
 const trGateW=box(trRoot,-5.2,1.2,0,.3,.35,9.4,red);
 const trGateE=box(trRoot,5.2,1.2,0,.3,.35,9.4,red);
 const trLamp=box(trRoot,-5.2,4.4,5.2,.9,.9,.9,lime);
 box(trRoot,-5.2,2.1,5.2,.3,4.2,.3,ink);

 // 2. East Culvert Floodgate
 const flA=nodes[ROLLING_TOY_NODES.floodA],flB=nodes[ROLLING_TOY_NODES.floodB];
 const flRoot=new T.Group();
 flRoot.position.set((flA.x+flB.x)/2,0,-flA.y);
 group.add(flRoot);
 box(flRoot,0,3.1,5.4,.9,6.2,.9,ink);
 box(flRoot,0,3.1,-5.4,.9,6.2,.9,ink);
 box(flRoot,0,6.1,0,1.2,.9,11.8,steel);
 const flLeaf=box(flRoot,0,1.9,0,.5,3.6,10.0,gold);
 const flLamp=box(flRoot,-1.1,5.6,5.4,.85,.85,.85,red);

 // 3. Turntable Junction at (-145, -68)
 const tu=nodes[ROLLING_TOY_NODES.turnNode];
 const tuRoot=new T.Group();
 tuRoot.position.set(tu.x,0,-tu.y);
 group.add(tuRoot);
 const tuDisc=new T.Group();
 tuRoot.add(tuDisc);
 const discMesh=new T.Mesh(new T.CylinderGeometry(5.6,5.8,.16,24),steel);
 discMesh.position.y=.08;effect(discMesh,"yard-dressing");tuDisc.add(discMesh);
 box(tuDisc,0,.22,0,9.8,.12,1.5,lime);
 box(tuDisc,3.8,.25,0,2.2,.14,3.4,gold);

 // 4. Channel Refuge Pad at (+29.7, -68)
 const rf=nodes[ROLLING_TOY_NODES.refugeNode];
 const rfRoot=new T.Group();
 rfRoot.position.set(rf.x,0,-rf.y);
 group.add(rfRoot);
 box(rfRoot,0,.09,0,8.4,.18,8.4,ink);
 box(rfRoot,0,.19,0,7.4,.08,7.4,lime);
 const rfPosts=[[-3.6,-3.6],[3.6,-3.6],[-3.6,3.6],[3.6,3.6]].map(([px,pz])=>box(rfRoot,px,.9,pz,.45,1.8,.45,gold));

 return ()=>{
  const tb=m.toybox;
  if(!tb)return;
  trConsist.position.z=tb.trainOffsetM;
  trConsist.visible=tb.trainBlocking||tb.trainWarn;
  trGateW.visible=trGateE.visible=tb.trainBlocking||tb.trainWarn;
  trLamp.material=tb.trainBlocking?red:tb.trainWarn?gold:lime;

  flLeaf.position.y=tb.floodOpen?5.0:1.9;
  flLamp.material=tb.floodOpen?lime:red;

  tuDisc.rotation.y=tb.turnAxis===0?0:Math.PI/2;

  const anyAnchored=tb.anchorUntil.some(until=>m.t<until);
  for(const post of rfPosts){
   post.scale.y=anyAnchored?3.2:1.2;
   post.position.y=anyAnchored?1.6:.6;
  }
 };
}

export function paintRollingToybox2D(g:CanvasRenderingContext2D,m:Match,X:(x:number)=>number,Y:(y:number)=>number){
 const tb=m.toybox;
 if(!tb)return;
 g.save();
 const badge=(x:number,y:number,tag:string,bg:string,fg="#091621")=>{
  const px=X(x),py=Y(y);
  g.fillStyle=bg;g.beginPath();g.roundRect(px-18,py-10,36,20,4);g.fill();
  g.fillStyle=fg;g.font="bold 10px Menlo,monospace";g.textAlign="center";
  g.fillText(tag,px,py+3,34);
 };
 const trA=nodes[ROLLING_TOY_NODES.trainA],trB=nodes[ROLLING_TOY_NODES.trainB];
 badge((trA.x+trB.x)/2,trA.y-10,"TRN",tb.trainBlocking?"#ff5749":tb.trainWarn?"#ffb44f":"#6aebc0");
 const flA=nodes[ROLLING_TOY_NODES.floodA],flB=nodes[ROLLING_TOY_NODES.floodB];
 badge((flA.x+flB.x)/2,flA.y-10,tb.floodOpen?"OPN":"GAT",tb.floodOpen?"#6aebc0":"#ff8d78");
 const tu=nodes[ROLLING_TOY_NODES.turnNode];
 badge(tu.x-10,tu.y-10,tb.turnAxis===0?"EW":"NS","#ffb44f");
 const rf=nodes[ROLLING_TOY_NODES.refugeNode];
 badge(rf.x,rf.y+12,"PAD","#6aebc0");
 g.restore();
}
