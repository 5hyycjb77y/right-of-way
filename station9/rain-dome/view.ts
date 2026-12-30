import * as T from "three";
import {sceneryBytes} from "../../web/scenery-src";
import {isTouchViewport} from "../../web/viewport";
import {CENTRE,choose,layer,materials,open} from "./dome-pack";
import {contacts} from "./dome-contacts";
import {prepareDome,selectDome} from "./cull";
import {bind,apron} from "./state";

import {Conversion} from "./turns";
import {moving} from "./moving";
import {controls} from "./control";
import {split56,streams} from "./split";
import type {Raw} from "./dome-pack";
import kit from "./stand-kit.json";
import {sha256Bytes} from "../flood-engine/hash.mjs";

export async function commission(){
 const mats=materials(),root=new T.Group(),drive=new Conversion();
 root.name="Astrodome · slice 56";root.position.set(CENTRE.x,0,-CENTRE.y);
 type Prepared=ReturnType<typeof prepareDome>;
 const groups=new Map<string,Prepared>(),pending=new Set<string>();
 const originals=new Map<string,Raw>();
 const changed=new Map<string,{owner:string;g:Prepared}[]>();
 const put=(raw:Raw)=>{
  const g=layer(raw,mats);g.visible=false;root.add(g);return prepareDome(g);
 };
 const split=(name:string)=>{
  const raw=originals.get(name);
  if(!raw||changed.has(name))return;
  const pieces=split56(raw,streams[name]);
  const entries=[];
  for(const [owner,part] of Object.entries(pieces))if(owner!=="base"&&part){
   const g=put(part);g.root.name=name+"/"+owner;entries.push({owner,g});
  }
  changed.set(name,entries);
 };
 const packed=async(name:string)=>{
  const bytes=await sceneryBytes("dome/dome-"+name+".bin");
  const hash=globalThis.crypto?.subtle?
   Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes as BufferSource)),n=>n.toString(16).padStart(2,"0")).join(""):sha256Bytes(bytes);
  if(hash!==streams[name].sha)drive.fail("Stand model mismatch");
  return open(bytes);
 };
 const load=async(name:string)=>{
  if(groups.has(name)||pending.has(name))return;
  pending.add(name);
  try{
   const raw=await packed(name);
   groups.set(name,put(raw));
   if(name==="2-bowl"||name.startsWith("3-chairs")){
    originals.set(name,raw);if(drive.phase!=="baseball"||drive.proof)split(name);
   }
  }catch(e){drive.fail("Dome layer unavailable");if(name==="2-bowl"||name==="1-outside-far")throw e}
  finally{pending.delete(name)}
 };
 const extra=(s:string)=>open(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
 const [terrain,ready,field]=await Promise.all([packed("contacts"),extra(kit.field.prep.surface),
  extra(kit.field.finish.surface),load("1-outside-far"),load("2-bowl")]);
 const ground=put(await extra(kit.field.prep.mesh)),lines=put(await extra(kit.field.finish.mesh));
 try{bind(drive.fault?contacts(terrain):moving(terrain,ready,field,drive))}
 catch{drive.fail("Contact mismatch");bind(contacts(terrain))}
 async function prepare(){
  await Promise.all([load("3-chairs-far"),...(isTouchViewport()?[]:[load("3-chairs")])]);
  for(const name of originals.keys())split(name);
  return !drive.fault&&changed.has("2-bowl")&&changed.has("3-chairs-far");
 }
 // The existing flat ground stops at the bowl. Fill the four corners
 // while leaving a 13.4 m slot through the east side for the truck ramp.
 const pts:number[]=[];
 for(let i=0;i<512;i++){
  const pair=(j:number)=>{
   const a=j*Math.PI/256,c=Math.cos(a),s=Math.sin(a),r=110/Math.max(Math.abs(c),Math.abs(s));
   return [[106*c,-.01,-106*s],[r*c,-.01,-r*s]];
  };
  const [a,b]=pair(i),[c,d]=pair(i+1);
  if(a[0]>100&&Math.min(Math.abs(a[2]),Math.abs(c[2]))<6.7)continue;
  pts.push(...a,...b,...c,...c,...b,...d);
 }
 const patch=(v:number[],color:number)=>{
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.computeVertexNormals();
  root.add(new T.Mesh(g,new T.MeshLambertMaterial({color,side:T.DoubleSide})));
 };
 patch(pts,0x96a982);
 const p=(x:number,s:number)=>[x,apron(x)+.002,6.7*s];
 patch([...p(151,1),...p(166,1),...p(151,-1),...p(151,-1),...p(166,1),...p(166,-1)],0x616668);
 // Tangent service drive from the amber road, clear of the rail siding.
 const way=[...Array.from({length:25},(_,i)=>i*Math.PI/48),Math.PI/2];
 const lane=(left:number,right:number,z:number,col:number)=>{
  const v:number[]=[];
  function pos(i:number,d:number){
   const a=way[i],r=15+d;
   return [166+r*Math.sin(a),z,i===25?-65:r*Math.cos(a)-15];
  }
  for(let i=0;i<25;i++){
   const a=pos(i,left),b=pos(i,right),c=pos(i+1,left),d=pos(i+1,right);
   v.push(...a,...b,...c,...c,...b,...d);
  }
  patch(v,col);
 };
 lane(-6.7,6.7,.003,0x505960);
 for(const s of [-1,1])lane(6.24*s,6.37*s,.017,0xe9e3cd);
 const floor=new T.Mesh(new T.BoxGeometry(220,.3,220),new T.MeshLambertMaterial({color:0x403c39}));
 floor.position.y=-7.65;root.add(floor);
 let last={r:0,inside:false,visible:[] as string[],drawn:0,total:0};
 return {
  drive,controls,prepare,
  mount(scene:T.Scene){
   scene.add(root);
   const previous=scene.onBeforeRender;
   scene.onBeforeRender=function(...args){
    previous.apply(this,args);
    const camera=args[2],p=camera.position,r=Math.hypot(p.x-root.position.x,p.z-root.position.z);
    const phone=isTouchViewport(),want=choose(r,p.y,phone),inside=r<109&&p.y<60;
    if(r<525){void load("3-chairs-far");void load("4-roof-steel-far")}
    if(!phone&&r<240)void load("1-outside");
    if(!phone&&r<128){void load("3-chairs");void load("4-roof-steel")}
    const visible:string[]=[];
    function use(name:string,lod:"near"|"far"|"off"){
     if(lod!=="off")visible.push(lod==="near"&&groups.has(name)?name:name+"-far");
    }
    use("1-outside",want.outside);use("3-chairs",want.chairs);use("4-roof-steel",want.roof);
    if(want.bowl)visible.push("2-bowl");
    // Retain the exact original order at home. No duplicate drawing.
    const active=drive.phase!=="baseball";
    if(active)for(const name of originals.keys())split(name);
    const shown:Prepared[]=[];
    for(const [name,g] of groups){
     const on=visible.includes(name),parts=changed.get(name);
     g.root.visible=on&&!(active&&parts);
     if(g.root.visible)shown.push(g);
     for(const part of parts??[]){
      const o=part.g.root;
      o.visible=on&&active;
      if(!o.visible)continue;
      o.rotation.y=(part.owner==="E"?drive.east:part.owner==="W"?drive.west:0)*Math.PI/180;
      shown.push(part.g);
     }
    }
    ground.root.visible=active&&want.bowl;
    lines.root.visible=drive.phase==="football"&&want.bowl;
    for(const g of [ground,lines])if(g.root.visible)shown.push(g);
    root.updateMatrixWorld(true);
    // Each pass transforms the frustum into its own owner's current frame.
    for(const g of shown)selectDome([g],camera,g.root,inside);
    let drawn=0,total=0;
    for(const g of shown)for(const i of g.items){drawn+=i.o.count;total+=i.n}
    last={r,inside,visible,drawn,total};
   };
  },
  state:()=>({...last,stands:drive.state(),pending:[...pending]})
 };
}
