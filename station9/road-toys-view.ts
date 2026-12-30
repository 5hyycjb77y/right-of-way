// Plain boxes with Neon's named pivots, then Neon's models once they arrive. World east, north, up -> Three x, -z, y.
import * as T from "three";
import type {Practice,Site} from "../machines/free";
import {foamStops,roadPlan,RoadToys,roadSites,type Order} from "./road-toys";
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
 // Keep markings outside the measured kit bounds. The loader may swap all
 // three meshes on the next frame, but the stop marks stay on the road.
 const inked=group("Road toy markings",root,0,0,pavement);
 const markings:Part[]=[],mud:Part[]=[],stops:Part[]=[],lanes:Part[]=[];
 for(const side of [-1,1]){
  const x=boom.x+side*4.85;
  for(const end of [-1,1]){
   const y=boom.y+end*2.75;
   markings.push([x,y,.016,1.98,2.05,.014,amber],[x,y,.025,1.72,1.8,.014,ink]);
   for(const a of [-1,1])markings.push([x+a*.18,y,.043,.12,.63,.018,bone,a*.55*end]);
  }
  markings.push([boom.x,boom.y+side*7.1,.011,6.75,.28,.02,amber]);
  // Two rails of paired stop marks run up both sides of the deck.
  for(const end of [-1,1])for(let k=0;k<3;k++){
   const offset=end*(3.25+k*.67);
   for(const [x,y,w,d] of [[side*2.44,offset,.92,.31],[offset,side*2.44,.31,.92]]){
    stops.push([x,turn.y+y,.12,w,d,.022,bone]);
   }
  }
  for(let i=0;i<6;i++)mud.push([0,wash.y+side*(12.3+.26*i),.015,6.6,.22,.013,i%2?0x79412a:0xb57638]);
  lanes.push([-7.85,turn.y+side*.44,.08,1.44,.25,.015,bone,side*.78]);
 }
 const gateMarks=batch(inked,markings),mudMarks=batch(inked,mud);
 const signal=batch(inked,stops);
 const exitLamps=batch(inked,lanes);
 const counter=group("Gate balance",root,boom.x+3.9,boom.y,1+pavement);
 batch(counter,[[.5,0,0,.9,.43,.45,ink],[.82,0,0,.17,.445,.47,amber]]);
 const shade=batch(inked,[[0,0,0,1,.26,.008,0x2c3741]]);
 const rinse=group("Rinse",root,0,0,0);
 batch(rinse,[[0,wash.y-2.01,5.76,3.75,.04,1.1,ink]]);
 const suds=Array.from({length:7},(_,k)=>batch(rinse,[[.52*(k-3),wash.y-2.07,5.76,.515,.05,1.02,bone]]));
 const star:Part[]=[];
 for(let n=0;n<5;n++){
  const a=n*Math.PI*.4;
  star.push([Math.sin(a)*.21,0,.21*Math.cos(a),.14,.08,.48,amber]);
 }
 const badge=group("Clean",rinse,0,wash.y-2.09,5.76);
 for(const [x,,z,w,d,h,col] of star){
  const mark=batch(badge,[[0,0,0,w,d,h,col]]);
  mark.position.set(x,z,0);mark.rotation.z=-Math.atan2(x,z);
 }
 // Paint the gate name on both approaches. Avoid any canvas in headless math checks.
 const signs:T.Mesh[]=[];
 function sign(text:string,x:number,y:number,w:number,h:number,a:number){
  if(typeof CanvasRenderingContext2D==="undefined")return;
  const cv=document.createElement("canvas");cv.width=640;cv.height=Math.round(640*h/w);
  const g=cv.getContext("2d")!;
  g.fillStyle="#122c39";g.fillRect(0,0,640,cv.height);
  g.textAlign="center";g.textBaseline="middle";g.fillStyle="#ffd469";
  g.font="bold "+Math.floor(.73*cv.height)+"px sans-serif";g.fillText(text,320,cv.height*.54,612);
  const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;
  const board=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
  board.rotation.order="YXZ";board.rotation.y=a;board.rotation.x=-Math.PI/2;
  board.position.set(x,pavement+.063,-y);root.add(board);signs.push(board);
 }
 sign("BOOM",-170,205,5,1.48,0);sign("BOOM",-170,225,5,1.48,Math.PI);
 // Westbound flatbed: lift off before the crossing, then turn left.
 sign("↰  BOOM",-134,247.1,4.4,1.65,Math.PI/2);
 sign("BOOM  ←",-10,245,5.8,1.5,0);
 sign("MUD",0,174,3.7,1.08,0);sign("MUD",0,200,3.7,1.08,Math.PI);
 const walls=foamStops.map(y=>{
  const m=batch(root,[[-1.65,y/1000,pavement+.9,3.6,.12,1.8,bone]]);
  return {y,m};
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
 let lit=-1;
 function update(){
  gate.visible=counter.visible=shade.visible=gateMarks.visible=toys.ready("boom");
  base.visible=signal.visible=exitLamps.visible=toys.ready("turn");
  portal.visible=rinse.visible=mudMarks.visible=toys.ready("wash");
  for(const board of signs)board.visible=board.position.x===0?portal.visible:gate.visible;
  const light=toys.spinning!==undefined?1:toys.degrees===90?2:0;
  if(light!==lit){
   lit=light;
   const tint=new T.Color(light===1?0xf06538:light===2?0x51ffce:amber);
   for(const m of [signal,exitLamps]){for(let i=0;i<m.count;i++)m.setColorAt(i,tint);m.instanceColor!.needsUpdate=true}
  }
  const span=7.8*Math.cos(toys.armAngle*Math.PI/180);
  counter.rotation.z=-toys.armAngle*Math.PI/180;
  shade.position.set(boom.x+3.9-span/2,.025,-boom.y-.32);shade.scale.x=Math.max(.06,span);
  const j=toys.jet;
  if(j){
   mist.position.x=j.centre*.55;mist.position.z=-j.along*1.45;
   for(const [i,b] of brushes.entries())b.rotation.z=(i?1:-1)*Math.sin(j.coverage*Math.PI)*.116;
  }else for(const b of brushes)b.rotation.z=0;
  for(const [i,b] of suds.entries()){
   b.scale.y=1-Math.min(1,Math.max(0,toys.coverage*7-i));
   b.position.y=6.27*(1-b.scale.y);b.visible=b.scale.y>.002;
  }
  badge.visible=toys.coverage>=.999;

  arm.rotation.z=toys.armAngle*Math.PI/180;
  deck.rotation.y=toys.degrees*Math.PI/180;
  brushes[0].rotation.y=(toys.tick%60)*Math.PI/30;brushes[1].rotation.y=-brushes[0].rotation.y;
  mist.visible=toys.spraying;mist.position.y=5.1-4.7*(toys.tick%24)/24;
  if(walls.length){const live=toys.foam;for(const {y,m} of walls)m.visible=live.some(f=>f.y===y)}
 }
 update();
 return {root,update,dispose(){
  gone=true;lamp.dispose();for(const s of signs){s.geometry.dispose();const m=s.material as T.MeshBasicMaterial;m.map?.dispose();m.dispose()}
  root.removeFromParent();for(const p of parts)p.dispose();block.dispose();disc.dispose();mat.dispose();
 }};
}

// Bind only the current Solo XL Practice. No prototype or replay changes.
type Walking={step():void;readonly active:boolean;draw?(paint:false):{x:number;y:number};person?():{x:number;y:number}};
export function mountRoadToys(game:Practice,world:Site,scene:T.Scene,root:HTMLElement,
 feet:ReturnType<typeof machineContacts>,walk:Walking|undefined,seat:()=>number,demo=false,bell=()=>{},available=()=>true,trip=false){
 const toys=new RoadToys(game,world,feet,()=>walk?.active?walk.person?.()??walk.draw?.(false):undefined,trip),drive=game.step,foot=walk?.step;
 if(demo){
  Object.assign(game.units[0].c.pose,{x:0,y:160000,h:90});
  toys.seedFoam();
 }
 const view=buildRoadToys(scene,toys),button=document.createElement("button");
 button.type="button";button.hidden=true;button.dataset.toys=roadPlan.rules.toys;
 button.setAttribute("aria-keyshortcuts","P");
 const shortcut=()=>root.classList.contains("touchXL")?"":"P  ·  ";
 root.append(button);
 let request:Order|undefined;
 const cancel=()=>{request=undefined};
 root.addEventListener("xlRelease",cancel);
 function pad(){
  if(!toys.ready("boom")||!walk?.active||!walk.draw||!available())return false;
  const {x,y}=walk.draw(false);
  return Math.abs(Math.abs(x-roadSites.boom.x)-4.85)<1.6&&Math.abs(Math.abs(y-roadSites.boom.y)-2.75)<1.65;
 }
 function press(){
  if(!available())return false;
  if(pad()){if(toys.pull())bell();return true}
  const i=seat(),p=toys.prompt(i);
  if(demo&&!walk?.active&&toys.canRefill(i)){toys.seedFoam();return true}
  if(!p||walk?.active)return false;
  request={seat:i,actionId:p.actionId};return true;
 }
 function key(e:KeyboardEvent){
  if(e.code!=="KeyP"||e.defaultPrevented||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||e.isComposing)return;
  if(button.hidden||button.disabled||(e.target as Element|null)?.closest?.("select,input,textarea,[contenteditable]"))return;
  if(press()){e.preventDefault();e.stopImmediatePropagation()}
 }
 function draw(){
  toys.install();
  view.update();
  if(!available()){button.hidden=true;return}
  if(pad()){
   button.hidden=false;button.disabled=toys.gateClosed?!toys.latched:!toys.clearGate;
   button.textContent=toys.latched?shortcut()+"Lift boom":toys.gateClosed?"Gate moving…":!toys.clearGate?"Wait for the tail":shortcut()+"Cycle gate";
   return;
  }
  const i=seat(),p=toys.prompt(i),label=p?shortcut()+p.label:toys.hint(i);
  if(demo&&!walk?.active&&toys.canRefill(i)){
   button.hidden=button.disabled=false;button.textContent=shortcut()+"Refill foam";return;
  }
  button.hidden=!!walk?.active||!label;
  if(button.textContent!==label)button.textContent=label;
  button.disabled=!p;
 }
 button.onclick=()=>{press();button.blur()};
 // Mount before Free Drive installs its own capture handler. It consumes all ordinary keydowns.
 window.addEventListener("keydown",key,true);
 game.step=frame=>{
  const shut=toys.gateClosed,turn=toys.spinning;
  toys.step(frame,available()&&request?.seat===seat()?request:undefined);request=undefined;
  if((!shut&&toys.gateClosed)||(turn!==undefined&&toys.spinning===undefined))bell();
  draw()
 };
 if(walk&&foot)walk.step=()=>{request=undefined;toys.foot();foot();draw()};
 draw();
 let disposed=false;
 function dispose(){
  if(disposed)return;disposed=true;
  root.removeEventListener("xlRelease",cancel);
  game.step=drive;if(walk&&foot)walk.step=foot;
  window.removeEventListener("keydown",key,true);window.removeEventListener("pagehide",hide);
  button.remove();view.dispose();toys.dispose();
 }
 function hide(e:PageTransitionEvent){if(!e.persisted)dispose()}
 window.addEventListener("pagehide",hide);
 return {toys,dispose,draw};
}
