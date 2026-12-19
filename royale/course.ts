import * as T from "three";
import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {effect} from "../render/provenance";
import {nodes,roads,radius,adj,other,depots,kiosk,inward,posts,path,eta} from "./roads";
import {R,final} from "./rules";
import {position} from "./match";
import type {Driven} from "./driven";
import {courseRollingToybox} from "../toybox/rolling-visual";

const mint=0x58ffcc,amber=0xffac32,navy=0x102533;
const paint=(color:number)=>new T.MeshBasicMaterial({color,toneMapped:false});
const cube=new T.BoxGeometry(1,1,1);
function boxGeo(x:number,y:number,z:number,w:number,h:number,d:number,rotY=0){
 const g=new T.BoxGeometry(w,h,d);
 if(rotY)g.rotateY(rotY);
 return g.translate(x,y,z);
}
function mergeBoxes(geos:T.BufferGeometry[]){
 const m=mergeGeometries(geos,false);
 for(const g of geos)g.dispose();
 return m;
}
function part(parent:T.Group,geo:T.BufferGeometry,material:T.Material){
 const mesh=new T.Mesh(geo,material);effect(mesh,"yard-dressing");parent.add(mesh);return mesh;
}
function sign(parent:T.Group,w:number,y:number){
 const canvas=document.createElement("canvas");canvas.width=768;canvas.height=128;
 const ctx=canvas.getContext("2d")!,tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;
 const label=new T.Sprite(new T.SpriteMaterial({map:tex,toneMapped:false,depthWrite:false}));
 effect(label,"yard-dressing");label.scale.set(w,w/6,1);label.position.y=y;parent.add(label);
 let prev="";
 return (text:string,gold=false)=>{
  if(prev===text+gold)return;prev=text+gold;
  ctx.fillStyle="#071726";ctx.fillRect(0,0,768,128);ctx.fillStyle=gold?"#ffb146":"#70f9d1";
  ctx.fillRect(0,0,768,9);ctx.fillRect(0,119,768,9);ctx.textAlign="center";
  ctx.font="italic 900 74px Helvetica";ctx.fillText(text,384,90,735);tex.needsUpdate=true;
 };
}
function batch(parent:T.Group,n:number,color:number){
 const mesh=new T.InstancedMesh(cube,paint(color),n);mesh.frustumCulled=false;
 parent.add(mesh);effect(mesh,"yard-dressing");const temp=new T.Object3D();
 return {reset(){mesh.count=0},put(x:number,y:number,z:number,w:number,h:number,d:number,turn=0){
  temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.y=turn;temp.updateMatrix();
  mesh.setMatrixAt(mesh.count++,temp.matrix);
 },finish(){mesh.instanceMatrix.needsUpdate=true}};
}
export function course(m:Driven){
 const group=new T.Group(),ink=paint(navy),green=paint(mint),gold=paint(amber);
 const glass=new T.MeshBasicMaterial({color:mint,transparent:true,opacity:.19,side:T.DoubleSide,depthWrite:false,toneMapped:false});
 const water=()=>{const g=new T.Group();group.add(g);return g};

 // Shared merged geometries for curtains, post arches, and depot/kiosk booths.
 const curtainGlassGeo=boxGeo(0,2.1,0,.05,4.2,1);
 const curtainFrameGeo=mergeBoxes([
  ...([.16,1.05,4.23].map(y=>boxGeo(0,y,0,.09,.065,1))),
  ...([-.48,.48].map(z=>boxGeo(0,2.3,z,.24,4.6,.018))),
 ]);
 const curtains=Array.from({length:24},()=>{
  const g=water();
  part(g,curtainGlassGeo,glass);
  part(g,curtainFrameGeo,green);
  const title=water();return {g,title,write:sign(title,6.2,4.9)};
 });

 const archInkGeos:T.BufferGeometry[]=[boxGeo(0,5.7,0,.34,.36,9.9)];
 const archGoldGeos:T.BufferGeometry[]=[];
 const archGreenGeos:T.BufferGeometry[]=[];
 for(const side of [-1,1]){
  archInkGeos.push(boxGeo(0,2.85,side*4.75,.34,5.7,.34));
  for(let j=0;j<4;j++)archGoldGeos.push(boxGeo(0,.5+j*.9,side*4.75,.36,.4,.36));
 }
 for(let j=-4;j<=4;j++)(j%2?archInkGeos:archGreenGeos).push(boxGeo(0,.078,j,.65,.035,.98));
 const archInkGeo=mergeBoxes(archInkGeos),archGoldGeo=mergeBoxes(archGoldGeos),archGreenGeo=mergeBoxes(archGreenGeos);
 const archBeamGeo=boxGeo(0,5.45,0,.32,.16,9.7);
 const arches=Array.from({length:3},()=>{
  const g=water(),label=water();
  part(g,archInkGeo,ink);
  part(g,archGoldGeo,gold);
  part(g,archGreenGeo,green);
  const beam=part(g,archBeamGeo,green);
  return {g,label,beam,write:sign(label,8,6.35)};
 });

 const boothInkGeos:T.BufferGeometry[]=[boxGeo(0,1.25,0,2.1,2.5,1.9)];
 for(const x of [-1,1])for(const z of [-.94,.94])boothInkGeos.push(boxGeo(x,1.3,z,.14,2.6,.14));
 const boothInkGeo=mergeBoxes(boothInkGeos);
 const boothGreenGeo=boxGeo(0,1.66,0,2.16,.85,1.96);
 const boothGoldGeo=mergeBoxes([boxGeo(0,2.6,0,2.75,.22,2.6),boxGeo(0,.57,0,2.19,.16,2.01)]);
 const booths=[...depots,kiosk].map(id=>{
  const g=water(),p=nodes[id];
  g.position.set(p.x+(id===kiosk?0:5.7),0,-p.y-(id===kiosk?6.6:0));
  part(g,boothInkGeo,ink);
  part(g,boothGreenGeo,green);
  part(g,boothGoldGeo,gold);
  return {g,write:sign(g,5.8,3.45)};
 });

 const wet=batch(group,roads.length,0xbf7350),set=batch(group,roads.length,0x969892);
 const tape=batch(group,roads.length*2,0xecc054),line=batch(group,1024,mint);
 const arrow=water(),east=nodes[inward],boundary=nodes[posts[2].id],length=boundary.x-east.x;
 arrow.position.set(east.x,0,-east.y-2.2);
 part(arrow,mergeBoxes([
  boxGeo(length/2,.115,0,length-.4,.04,.44),
  boxGeo(1.29,.12,-.69,2.71,.05,.49,.57),
  boxGeo(1.29,.12,.69,2.71,.05,.49,-.57),
 ]),gold);
 const returnLabel=water();returnLabel.position.set((east.x+boundary.x)/2,0,-east.y+4.5);
 const writeBack=sign(returnLabel,5.8,1.05);
 const toybox=m.toybox&&courseRollingToybox(m,group);
 let last=-1,lastLineKey="";
 function update(time:number){
  toybox?.();
  const [ann,close,next]=R.phases[m.wave];
  const key=Math.floor(time*5);if(last===key)return;last=key;
  wet.reset();set.reset();tape.reset();
  let n=0;
  for(const l of roads){
   let {a,b}=l;if(radius[a]>radius[b])[a,b]=[b,a];
   const p=nodes[a],q=nodes[b],angle=p.x===q.x?Math.PI/2:0;
   if(radius[a]<=next&&radius[b]>next){
    const f=(next-radius[a])/l.len,x=p.x+(q.x-p.x)*f,z=-p.y-(q.y-p.y)*f;
    const {g,title,write}=curtains[n++];g.visible=title.visible=true;g.position.set(x,0,z);
    title.position.copy(g.position);g.scale.z=l.width;g.rotation.y=angle;
    write(time>=close?"ZONE EDGE":"EDGE  /  "+Math.ceil(close-time)+" s");
   }
   if(radius[a]<=m.limit)continue;
   const fill=Math.min(1,Math.max(0,(time-R.phases[m.active][1])/R.cure));
   const x=(p.x+q.x)/2,z=-(p.y+q.y)/2;
   if(fill<1)wet.put(x,.05,z,l.len+.01,.025,l.width,angle);
   if(fill>0)set.put(p.x+(q.x-p.x)*fill/2,.073,-p.y-(q.y-p.y)*fill/2,l.len*fill,.02,l.width,angle);
   for(const j of [-1,1])tape.put(x+Math.sin(angle)*j*l.width*.44,.09,z+Math.cos(angle)*j*l.width*.44,l.len*.77,.023,.2,angle);
  }
  for(let i=n;i<curtains.length;i++)curtains[i].g.visible=curtains[i].title.visible=false;
  wet.finish();set.finish();tape.finish();
  booths.forEach(({g,write},i)=>{
   g.visible=i===depots.length?m.wave===final:m.t<R.driven.stockWindow;
   write(i===depots.length?"KIOSK  +9s":m.stock[i]>=0?"SWAP  /  "+R.roles[m.stock[i]].toUpperCase():"DEPOT  +9s",true);
  });
  arrow.visible=returnLabel.visible=m.wave===final;
 }
 // Several legal scan receipts can share a post. Keep its closest representative
 // visible in each viewport, just as Grand Prix ghosts close traffic.
 const visibleIds=new Set<number>();
 function pane(i:number){
  const c=m.crews[i],a=c.trip?.b??c.at;
  const to=m.destination(c);
  const here=position(c,m.frame/R.driven.hz);
  visibleIds.clear();visibleIds.add(i);
  const shown=[{...here,space:c.rig<2?1:6.25}];
  for(const rival of m.live){
   if(i===rival.i)continue;
   const p=position(rival,m.frame/R.driven.hz),space=rival.rig<2?1:6.25;
   if(shown.some(s=>Math.hypot(s.x-p.x,s.y-p.y)<s.space+space))continue;
   shown.push({...p,space});visibleIds.add(rival.i);
  }
  for(const curtain of curtains){
   if(!curtain.g.visible)continue;
   const v=curtain.g.position;
   const dx=v.x-here.x,dy=-v.z-here.y,angle=m.headings[i]*Math.PI/180;
   curtain.title.visible=Math.hypot(dx,dy)>5&&(m.wave===final||dx*Math.cos(angle)+dy*Math.sin(angle)>0);
  }
  const lineKey=a+":"+to;
  if(lineKey!==lastLineKey){
   lastLineKey=lineKey;
   const route=path(a,to);
   line.reset();
   for(let j=1;j<route.length;j++){
    const p=nodes[route[j-1]],q=nodes[route[j]];
    for(const f of [.25,.75])line.put(p.x+(q.x-p.x)*f,.11,-p.y-(q.y-p.y)*f,2.4,.032,.25,p.x===q.x?Math.PI/2:0);
   }
   line.finish();
  }
  arches.forEach(({g,label,beam,write},j)=>{
   const offer=c.offers[j];g.visible=label.visible=!!offer&&(!c.done||m.wave!==final&&!m.coast[c.i]&&j===c.pick);
   if(!g.visible)return;
   const p=nodes[offer.id],u=nodes[other(adj[offer.id][0],offer.id)];
   g.position.set(p.x,0,-p.y);label.position.copy(g.position);g.rotation.y=u.x===p.x?Math.PI/2:0;
   const selected=c.pick===j;beam.material=selected?gold:green;
   const dx=p.x-here.x,dy=p.y-here.y;
   if(m.wave!==final&&c.rig<2&&Math.hypot(dx,dy)<4)label.visible=false;
   if(m.wave!==final&&!selected&&Math.hypot(dx,dy)<17)label.visible=g.visible=false;
   const name=m.wave===final?offer.name.toUpperCase():"POST "+"ABC"[j];
   const timer=c.done?"MOVE":selected&&c.job?.kind==="scan"?"SCAN "+Math.ceil(c.job.end-m.t)+"s":offer.open>m.t?"IN "+(offer.open-m.t)+"s":"+"+m.ticketPoints(c,offer)+"  /  "+offer.hold+"s";
   write(name+"    "+timer,selected);
  });
  writeBack("← EAST   "+eta(posts[2].id,inward,c.rig,c.skill,0).toFixed(1)+"s",true);
 }
 function visible(i:number){return visibleIds.has(i)}
 return {group,update,pane,visible};
}
