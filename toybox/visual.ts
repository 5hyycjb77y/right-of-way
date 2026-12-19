import * as T from "three";
import {effect} from "../render/provenance";
import type {Race} from "../prix/race";

export function courseToybox(race:Race,group:T.Group){
 const tb=race.toybox!;
 const unitBox=new T.BoxGeometry(1,1,1);
 const paint=(color:number)=>new T.MeshBasicMaterial({color});
 const ink=paint(0x0b1724),gold=paint(0xffb22d),lime=paint(0x66ffce),red=paint(0xff4324),steel=paint(0x7c96a8),white=paint(0xfff9eb);
 function box(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){
  const m=new T.Mesh(unitBox,mat);
  m.position.set(x,y,z);m.scale.set(w,h,d);
  effect(m,"yard-dressing");
  parent.add(m);
  return m;
 }

 // Toy 1: Swing Bridge on the bypass causeway.
 const swPose=tb.anchor(tb.swing.gate,tb.swing.lane,tb.swing.mm);
 const swRoot=new T.Group();
 swRoot.position.set(swPose.x/1000,0,-swPose.y/1000);
 swRoot.rotation.y=swPose.h*Math.PI/180;
 group.add(swRoot);
 box(swRoot,0,.55,0,2.2,1.1,2.2,ink); // centre pivot pier
 const swDeck=new T.Group();
 swRoot.add(swDeck);
 box(swDeck,0,.3,0,14,.5,8.6,steel);
 box(swDeck,0,1.65,4.15,14,.45,.32,gold);
 box(swDeck,0,1.65,-4.15,14,.45,.32,gold);
 box(swDeck,-4,.95,4.15,.35,1.5,.35,ink);
 box(swDeck,4,.95,4.15,.35,1.5,.35,ink);
 box(swDeck,-4,.95,-4.15,.35,1.5,.35,ink);
 box(swDeck,4,.95,-4.15,.35,1.5,.35,ink);
 const swLamp=box(swRoot,-8,4.6,4.8,.9,.9,.9,lime);
 box(swRoot,-8,2.2,4.8,.3,4.4,.3,ink);
 const swBar=box(swRoot,-8,1.35,0,.32,.4,8.8,red);

 // Toy 2: Roll-Up Hangar Door on North bank (or Forge on First Bell).
 const hgPose=tb.anchor(tb.hangar.gate,tb.hangar.lane,tb.hangar.mm);
 const hgRoot=new T.Group();
 hgRoot.position.set(hgPose.x/1000,0,-hgPose.y/1000);
 hgRoot.rotation.y=hgPose.h*Math.PI/180;
 group.add(hgRoot);
 box(hgRoot,0,3.2,5.3,.65,6.4,.65,ink);
 box(hgRoot,0,3.2,-5.3,.65,6.4,.65,ink);
 box(hgRoot,0,6.2,0,1.2,1.1,11.3,steel);
 const hgShutter=new T.Group();
 hgRoot.add(hgShutter);
 for(let k=0;k<8;k++)box(hgShutter,0,.38+k*.58,0,.32,.52,9.8,k%2?gold:ink);
 const hgLamp=box(hgRoot,-0.8,5.8,5.3,.85,.85,.85,red);

 // Toy 3: Rolling Gantry Crane straddling lateral rails across the track.
 const gnPose=tb.anchor(tb.gantry.gate,tb.gantry.lane,tb.gantry.mm);
 const gnRoot=new T.Group();
 gnRoot.position.set(gnPose.x/1000,0,-gnPose.y/1000);
 gnRoot.rotation.y=gnPose.h*Math.PI/180;
 group.add(gnRoot);
 box(gnRoot,-2.1,.08,0,.22,.16,24,steel);
 box(gnRoot,2.1,.08,0,.22,.16,24,steel);
 const gnBogie=new T.Group();
 gnRoot.add(gnBogie);
 box(gnBogie,-2.1,3.5,0,.55,7,.55,gold);
 box(gnBogie,2.1,3.5,0,.55,7,.55,gold);
 box(gnBogie,0,7.1,0,5.2,.8,2.2,gold);
 box(gnBogie,0,2.1,0,3.2,2.6,3.4,ink);
 const gnLamp=box(gnBogie,0,7.9,0,.85,.85,.85,lime);

 // Toy 4: Tower-Crane Load Drop Zone with expanding asphalt warning shadow.
 const drPose=tb.anchor(tb.drop.gate,tb.drop.lane,tb.drop.mm);
 const drRoot=new T.Group();
 drRoot.position.set(drPose.x/1000,0,-drPose.y/1000);
 drRoot.rotation.y=drPose.h*Math.PI/180;
 group.add(drRoot);
 box(drRoot,0,7.2,7.2,1.1,14.4,1.1,gold); // tower mast
 box(drRoot,0,14.2,3.6,1.0,1.0,9.5,gold); // jib over carriageway
 const drCable=box(drRoot,0,12,0,.12,4,.12,ink);
 const drPallet=box(drRoot,0,10.5,0,3.2,1.3,3.6,steel);
 const drShadow=new T.Mesh(new T.RingGeometry(1.1,2.6,24),gold);
 drShadow.rotation.x=-Math.PI/2;drShadow.position.y=.08;
 effect(drShadow,"yard-dressing");drRoot.add(drShadow);
 const drShadowCore=new T.Mesh(new T.CircleGeometry(1.1,20),ink);
 drShadowCore.rotation.x=-Math.PI/2;drShadowCore.position.y=.07;
 effect(drShadowCore,"yard-dressing");drRoot.add(drShadowCore);

 // Toy 5: Scissor-Lift Shortcut platform + elevated steel gallery deck.
 const scMidMm=(tb.scissor.apronStart+tb.scissor.apronEnd)/2;
 const scPose=tb.anchor(tb.scissor.gate,tb.scissor.lane,scMidMm);
 const scRoot=new T.Group();
 scRoot.position.set(scPose.x/1000,0,-scPose.y/1000);
 scRoot.rotation.y=scPose.h*Math.PI/180;
 group.add(scRoot);
 const scDeck=box(scRoot,0,.22,0,9,.36,6.2,gold);
 const scStrutA=box(scRoot,0,.8,2.8,6.5,.24,.24,ink);
 const scStrutB=box(scRoot,0,.8,-2.8,6.5,.24,.24,ink);
 const scLamp=box(scRoot,-5.2,4.4,4.2,.9,.9,.9,lime);
 box(scRoot,-5.2,2.1,4.2,.28,4.2,.28,ink);
 // Elevated express gallery span ahead of the scissor lift.
 const scGalPose=tb.anchor(tb.scissor.gate,tb.scissor.lane,(scMidMm+tb.scissor.exitMm)/2);
 const scGal=new T.Group();
 scGal.position.set(scGalPose.x/1000,0,-scGalPose.y/1000);
 scGal.rotation.y=scGalPose.h*Math.PI/180;
 group.add(scGal);
 box(scGal,0,3.4,0,38,.45,6.4,steel);
 box(scGal,0,4.1,3.1,38,.3,.2,lime);
 box(scGal,0,4.1,-3.1,38,.3,.2,lime);
 for(const px of [-16,0,16])for(const pz of [-3.3,3.3])box(scGal,px,1.7,pz,.45,3.4,.45,ink);

 // Toy 6: Conveyor Belt Boost Lane with scrolling directional slats.
 const blLenM=(tb.belt.endMm-tb.belt.startMm)/1000;
 const blPose=tb.anchor(tb.belt.gate,tb.belt.lane,(tb.belt.startMm+tb.belt.endMm)/2);
 const blRoot=new T.Group();
 blRoot.position.set(blPose.x/1000,0,-blPose.y/1000);
 blRoot.rotation.y=blPose.h*Math.PI/180;
 group.add(blRoot);
 box(blRoot,0,.04,0,blLenM,.08,5.4,ink);
 box(blRoot,0,.22,2.85,blLenM,.36,.28,steel);
 box(blRoot,0,.22,-2.85,blLenM,.36,.28,steel);
 const blSlats:T.Mesh[]=[];
 const slatCount=14;
 for(let i=0;i<slatCount;i++)blSlats.push(box(blRoot,0,.1,0,.7,.06,4.6,lime));
 const blLamp=box(blRoot,-blLenM/2-1,4.2,3.6,.85,.85,.85,lime);
 box(blRoot,-blLenM/2-1,2.0,3.6,.28,4.0,.28,ink);

 return ()=>{
  const s=tb.swing;
  swDeck.rotation.y=s.openAngle*(Math.PI*0.42);
  swLamp.material=s.blocked?red:s.warn?gold:lime;
  swBar.visible=s.blocked||s.warn;

  const h=tb.hangar;
  hgShutter.position.y=h.lift*4.6;
  hgShutter.scale.y=Math.max(.08,1-h.lift*.85);
  hgLamp.material=h.blocked?red:(h.openUntil-race.tick<=180?gold:lime);

  const g=tb.gantry;
  gnBogie.position.z=g.offsetMm/1000;
  gnLamp.material=g.blocked?red:g.warn?gold:lime;

  const d=tb.drop;
  drPallet.position.y=d.loadZ;
  const cableLen=Math.max(.5,14.0-d.loadZ);
  drCable.scale.y=cableLen;
  drCable.position.y=d.loadZ+cableLen/2;
  drShadow.visible=drShadowCore.visible=d.shadow>0.01;
  const sc=0.4+0.65*d.shadow;
  drShadow.scale.setScalar(sc);drShadowCore.scale.setScalar(sc);
  drShadow.material=d.blocked?red:gold;

  const lift=tb.scissor;
  scDeck.position.y=.22+lift.deckZ;
  const tilt=0.12+lift.deckZ*0.18;
  scStrutA.position.y=.2+lift.deckZ/2;scStrutA.rotation.z=tilt;
  scStrutB.position.y=.2+lift.deckZ/2;scStrutB.rotation.z=-tilt;
  scLamp.material=lift.rider>=0?white:(lift.ready>race.tick?gold:lime);

  const b=tb.belt;
  const slatMat=b.dir>0?lime:gold;
  const stepM=blLenM/slatCount;
  for(let i=0;i<slatCount;i++){
   const slat=blSlats[i]!;
   slat.position.x=-blLenM/2+((i+b.scroll)%slatCount)*stepM;
   slat.material=slatMat;
  }
  blLamp.material=b.dir>0?lime:gold;
 };
}
