// Plain boxes with Neon's named pivots, then Neon's models once they arrive. World east, north, up -> Three x, -z, y.
import * as T from "three";
import type {Practice,Site} from "../machines/free";
import {roadPlan,RoadToys,roadSites,type Order} from "./road-toys";
import type {machineContacts} from "./machine-contacts";
import {readPainted} from "../render/scenery";
import {hasScenery} from "../web/scenery-src";

const ink=0x233d4b,steel=0x52707b,bone=0xe5e8de,amber=0xffb32c,teal=0x008c95;
const pavement=.026,floor=.15;
export function buildRoadToys(scene:T.Scene,toys:RoadToys){
 const root=new T.Group();root.name="XL road toys";scene.add(root);
 const block=new T.BoxGeometry(),disc=new T.CylinderGeometry(.5,.5,1,64);
 const mat=new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),parts:T.InstancedMesh[]=[];
 function group(name:string,parent:T.Group,x:number,y:number,z:number){
  const g=new T.Group();g.name=name;g.position.set(x,z,-y);parent.add(g);return g;
 }
 // One draw per independently moving set of boxes.
 type Part=[number,number,number,number,number,number,number,number?];
 function batch(parent:T.Object3D,boxes:Part[],geo:T.BufferGeometry=block){
  const m=new T.InstancedMesh(geo,mat,boxes.length),p=new T.Object3D();
  boxes.forEach(([x,y,z,w,d,h,color,yaw=0],i)=>{
   p.position.set(x,z,-y);p.scale.set(w,h,d);p.rotation.y=yaw;p.updateMatrix();
   m.setMatrixAt(i,p.matrix);m.setColorAt(i,new T.Color(color));
  });
  m.castShadow=m.receiveShadow=true;parent.add(m);parts.push(m);return m;
 }
 const {boom,turn,wash}=roadSites;
 const gate=group(boom.name,root,boom.x,boom.y,pavement);gate.rotation.y=Math.PI;
 let arm:T.Object3D=group("arm",gate,boom.hinge[0],0,boom.hinge[1]);
 const posts:Part[]=[],stripes:Part[]=[],arch:Part[]=[];
 for(const side of [-1,1]){
  posts.push([side*3.9,0,.8,.8,1.12,1.6,ink]);
  arch.push([side*4.64,0,2.675,.12,4,5.35,steel],[side*4.2,0,.14,1,4,.28,ink]);
  for(const end of [-1,1]){
   posts.push([side*3.9,end*.58,1.32,.78,.04,.22,amber]);
   arch.push([side*4.2,end*1.72,2.675,1,.46,5.35,bone],[side*4.2,end*1.965,.8,.9,.07,1.3,amber]);
  }
 }
 batch(gate,posts);
 for(let k=0;k<20;k++)stripes.push([.195+k*.39,0,0,.39,.18,.21,k%2?bone:amber]);
 batch(arm,stripes);
 const base=group(turn.name,root,turn.x,turn.y,pavement-floor);
 let deck:T.Object3D=group("deck",base,0,0,floor);
 batch(base,[[0,0,.074,13,13,.148,ink]],disc);
 batch(deck,[[0,0,-.075,12,12,.15,steel]],disc);
 const arrow:Part[]=[[0,-.5,.006,.52,7.8,.012,amber]];
 for(const s of [-1,1])arrow.push([s*1.12,3.02,.006,.56,3.5,.012,amber,s*.76]);
 batch(deck,arrow);
 const rim:Part[]=[];
 for(let k=0;k<36;k++){
  const a=Math.PI*k/18;
  rim.push([6.24*Math.cos(a),6.24*Math.sin(a),.155,.26,.54,.01,k%3?bone:amber,a]);
 }
 // Corner indicators outside both road widths. No raised sill across a lane.
 for(const s of [-1,1])for(const t of [-1,1])rim.push([s*6.25,t*6.25,.3,.5,.5,.6,amber]);
 batch(base,rim);
 const portal=group(wash.name,root,wash.x,wash.y,pavement-floor);
 arch.push([0,0,6.3,9.4,4,.6,bone],[0,0,5.675,9.4,4,.65,teal]);
 batch(portal,arch);
 let brushes:T.Object3D[]=[-1,1].map(s=>{
  const g=group(s<0?"brushA":"brushB",portal,4.17*s,0,2.75),blades:Part[]=[];
  for(let i=0;i<12;i++)blades.push([0,0,i*.4-2.2,.81,.26,.4,i%2?teal:bone,i*.43]);
  batch(g,blades);return g;
 });
 const jets:Part[]=[];
 for(let k=0;k<15;k++)jets.push([.45*(k-7),Math.sin(k*2.4),0,.09,.09,.22,0xc1eeff]);
 const mist=batch(portal,jets);
 const walls=toys.foam.map(w=>{
  const m=batch(root,[[w.x/1000,w.y/1000,pavement+.9,3.6,.12,1.8,bone]]);
  return {w,m};
 });
 const lamp=new T.MeshLambertMaterial({color:0xffe9bf,emissive:0x6b5a36});let gone=false;
 /** Each model takes over from its boxes, which stay when a file is missing. */
 async function dress(){
  if(![boom.name,turn.name,wash.name].every(n=>hasScenery("scenery/"+n+".glb")))return;
  const [g,d,w]=await Promise.all([readPainted(boom.name,lamp,amber),readPainted(turn.name,lamp,amber),readPainted(wash.name,lamp,teal)]);
  const a=g.getObjectByName("arm"),t=d.getObjectByName("deck"),b=[w.getObjectByName("brushA"),w.getObjectByName("brushB")];
  if(gone||!a||!t||!b[0]||!b[1])return;
  // The deck lies level with the road, so it wins where they meet.
  d.traverse(o=>{if(o instanceof T.Mesh)Object.assign(o.material,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})});
  d.rotation.y=Math.PI; // The model's arrow faces its own front. Trucks arrive from behind it.
  gate.clear();gate.add(g);arm=a;base.clear();base.add(d);deck=t;portal.clear();portal.add(w,mist);brushes=b as T.Object3D[];update();
 }
 root.userData.ready=dress().catch(e=>console.warn("The road toys kept their plain boxes",e));
 function update(){
  arm.rotation.z=toys.armAngle*Math.PI/180;
  deck.rotation.y=toys.degrees*Math.PI/180;
  brushes[0].rotation.y=(toys.tick%60)*Math.PI/30;brushes[1].rotation.y=-brushes[0].rotation.y;
  mist.visible=toys.spraying;mist.position.y=5.1-4.7*(toys.tick%24)/24;
  if(walls.length){const live=toys.foam;for(const {w,m} of walls)m.visible=live.includes(w)}
 }
 update();
 return {root,update,dispose(){
  gone=true;lamp.dispose();
  root.removeFromParent();for(const p of parts)p.dispose();block.dispose();disc.dispose();mat.dispose();
 }};
}

// Bind only the current Solo XL Practice. No prototype or replay changes.
type Walking={step():void;readonly active:boolean};
export function mountRoadToys(game:Practice,world:Site,scene:T.Scene,root:HTMLElement,
 feet:ReturnType<typeof machineContacts>,walk:Walking|undefined,seat:()=>number,demo=false){
 const toys=new RoadToys(game,world,feet),drive=game.step,foot=walk?.step;
 if(demo){
  Object.assign(game.units[0].c.pose,{x:0,y:160000,h:90});
  toys.seedFoam();
 }
 const view=buildRoadToys(scene,toys),button=document.createElement("button");
 button.type="button";button.hidden=true;button.dataset.toys=roadPlan.rules.toys;
 button.style.cssText="position:absolute;right:10px;top:31%;max-width:48%;min-height:46px;padding:10px 16px;background:#ffd272;color:#132d3a;font:bold 15px system-ui;pointer-events:auto;touch-action:manipulation;border-radius:9px";
 root.append(button);
 let request:Order|undefined;
 function press(){
  const i=seat(),p=toys.prompt(i);
  if(!p||walk?.active)return false;
  request={seat:i,actionId:p.actionId};return true;
 }
 function key(e:KeyboardEvent){
  if(e.code!=="KeyP"||e.defaultPrevented||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.isComposing)return;
  if(button.hidden||button.disabled||(e.target as Element|null)?.closest?.("select,input,textarea,[contenteditable]"))return;
  if(press()){e.preventDefault();e.stopImmediatePropagation()}
 }
 function draw(){
  view.update();
  const i=seat(),p=toys.prompt(i),label=p?"P  ·  "+p.label:toys.hint(i);
  button.hidden=!!walk?.active||!label;
  if(button.textContent!==label)button.textContent=label;
  button.disabled=!p;
 }
 button.onclick=()=>{press();button.blur()};
 // Mount before Free Drive installs its own capture handler. It consumes all ordinary keydowns.
 window.addEventListener("keydown",key,true);
 game.step=frame=>{toys.step(frame,request?.seat===seat()?request:undefined);request=undefined;draw()};
 if(walk&&foot)walk.step=()=>{request=undefined;toys.foot();foot();draw()};
 draw();
 let disposed=false;
 function dispose(){
  if(disposed)return;disposed=true;
  game.step=drive;if(walk&&foot)walk.step=foot;
  window.removeEventListener("keydown",key,true);window.removeEventListener("pagehide",hide);
  button.remove();view.dispose();toys.dispose();
 }
 function hide(e:PageTransitionEvent){if(!e.persisted)dispose()}
 window.addEventListener("pagehide",hide);
 return {toys,dispose};
}
