import * as T from "three";
import {effect} from "../render/provenance";
import type {Match} from "../spine/contract";
import type {CrossdockToyboxState} from "./crossdock";

export function crossdockToyboxView(m:Match){
 const group=new T.Group();
 const unitBox=new T.BoxGeometry(1,1,1);
 const paint=(color:number)=>new T.MeshBasicMaterial({color});
 const ink=paint(0x0b1724),gold=paint(0xffb22d),lime=paint(0x66ffce),red=paint(0xff4324),steel=paint(0x7c96a8),teal=paint(0x2ca9a0);
 function box(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){
  const o=new T.Mesh(unitBox,mat);
  o.position.set(x,y,z);o.scale.set(w,h,d);
  effect(o,"yard-dressing");
  parent.add(o);
  return o;
 }

 // Toy 5: Dock Leveller at (0, 1.1 m)
 const levRoot=new T.Group();
 levRoot.position.set(0,0,-1.1);
 group.add(levRoot);
 const levPlate=new T.Group();
 levPlate.position.set(0,.15,-.8);
 levRoot.add(levPlate);
 box(levPlate,0,.12,.85,4.8,.22,1.7,gold);
 box(levPlate,0,.24,.85,4.4,.06,1.3,steel);
 const levLamp=box(levRoot,2.8,2.6,0,.6,.6,.6,red);
 box(levRoot,2.8,1.3,0,.2,2.4,.2,ink);

 // Toy 6: Container Stack Shuffle along y = -25.5 m
 const shufRoot=new T.Group();
 shufRoot.position.set(0,0,25.5);
 group.add(shufRoot);
 box(shufRoot,0,.05,1.25,19,.08,.18,steel);
 box(shufRoot,0,.05,-1.25,19,.08,.18,steel);
 const shufBox=new T.Group();
 shufRoot.add(shufBox);
 box(shufBox,0,1.3,0,6.0,2.6,2.4,teal);
 box(shufBox,0,2.65,0,6.05,.18,2.45,gold);
 for(const rx of [-2.2,-1.1,0,1.1,2.2])box(shufBox,rx,1.3,1.22,.16,2.3,.06,ink);
 const shufLamp=box(shufBox,0,3.1,0,.65,.65,.65,gold);

 return {
  group,
  update(){
   const tb=m.state.crossdockToybox as CrossdockToyboxState|undefined;
   if(!tb)return;
   levPlate.rotation.x=-tb.levellerAngle*(Math.PI*0.42);
   levLamp.material=tb.levellerAngle<0.15?lime:red;
   shufBox.position.x=tb.shuffleX/1000;
   shufLamp.material=m.tick<tb.shuffleReady?red:lime;
  },
 };
}
