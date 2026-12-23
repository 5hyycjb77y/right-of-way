import * as T from "three";
import assert from "node:assert/strict";
import {mountInlet} from "../station9/inlet-view";
import {Berth} from "../station9/klitsa/berth";
import {grade,hillHeight,sea} from "../station9/inlet";
import {mountHour,lamp,lamps,roof,ambers,clock,type Hour} from "../station9/hour";
// Dusk, night and rain must leave no trace on a dry day, light what is drawn, and never cost more lights than the few in the pool.
// Plant a fault with its name: hour.ts trace
const canvas=require("@napi-rs/canvas"),fault=process.argv[2]?.replace("--fault=","");let calmer=false;
if(fault)assert.ok(["trace","shader","sea","post","lamp","beam","storm","shed","still"].includes(fault),"no fault called "+fault);
Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:calmer})});
const renderer={getDrawingBufferSize:(v:T.Vector2)=>v.set(1440,900)} as any;
function world(){
 const scene=new T.Scene(),sky=new T.Mesh(new T.SphereGeometry(390,8,4),new T.ShaderMaterial({fragmentShader:"day"})),sun=new T.DirectionalLight(0xffebca,2.72);
 scene.fog=new T.FogExp2(0xc9d6da,.0031);sun.castShadow=true;
 scene.add(sky,new T.HemisphereLight(0xe5f2ff,0xa1b0ba,1.74),new T.AmbientLight(0xfff8e9,.42),sun,sun.target);
 mountInlet(scene,new Berth(true,true));scene.updateMatrixWorld();
 return {scene,sky,sun};
}
/** Everything a picture is made from, except the hour's own lamps and rain. */
function state(scene:T.Scene){
 const out:string[]=[],fog=scene.fog as T.FogExp2,own=scene.getObjectByName("Hour"),seen=new Set<any>();
 out.push("fog "+fog.color.toArray()+" "+fog.density);
 scene.traverse((o:any)=>{
  for(let p=o;p;p=p.parent)if(p===own){if(o===own)out.push("hour "+o.visible);return}
  out.push([o.type,o.name,o.visible,o.isLight?[o.color.toArray(),o.groundColor?.toArray(),o.intensity,o.shadow?.intensity]:""].join());
  for(const m of [o.material].flat())if(m&&!seen.has(m)){
   seen.add(m);
   const text={uniforms:{} as any,vertexShader:"#include <project_vertex>",fragmentShader:"#include <color_fragment>\n#include <opaque_fragment>"};
   if(m.isMeshLambertMaterial||m.isMeshStandardMaterial)m.onBeforeCompile(text,renderer);
   out.push([m.type,m.color?.toArray(),m.emissive?.toArray(),m.fragmentShader,text.vertexShader,text.fragmentShader,Object.keys(text.uniforms)].join());
  }
 });
 return out;
}
const {scene,sky,sun}=world(),truck=new T.Group();scene.add(truck);
const seaOf=()=>(scene.getObjectByName("Chester water") as T.Mesh<T.BufferGeometry,T.ShaderMaterial>).material;
if(fault==="sea")seaOf().fragmentShader=seaOf().fragmentShader.replace(".0000096",".0000097");
const hour=mountHour(renderer,scene,sky,sun),before=state(scene),camera=new T.PerspectiveCamera(50,1.6,.07,570);
const same=(what:string)=>state(scene).forEach((s,i)=>assert.equal(s,before[i],what+" left a mark on the dry day"));
// Any order of hours and weather, then back.
const trips:[Hour,boolean][]=[["dusk",false],["night",false],["day",true],["night",true],["dusk",true],["day",false]];
let changed=0;
for(const [h,wet] of trips){
 hour.set(h,wet);scene.onBeforeRender(renderer,scene,camera,undefined as any,undefined as any,undefined as any);
 const kinds=new Set(state(scene).filter((s,i)=>s!==before[i]).map(s=>s.split(/[ ,]/)[0]));changed=Math.max(changed,kinds.size);
 // Sky and sea, air, every light, unlit paint, and in the rain the ground itself.
 if(h!=="day"||wet)for(const k of ["fog","hour","ShaderMaterial","DirectionalLight","HemisphereLight","AmbientLight","MeshBasicMaterial",...wet?["MeshLambertMaterial","MeshStandardMaterial"]:[]])
  assert.ok(kinds.has(k),`${h}${wet?" in the rain":""} leaves ${k} as it was`);
}
if(fault==="trace")(scene.fog as T.FogExp2).density*=1.0001;
if(fault==="shader")scene.traverse((o:any)=>{if(o.material?.isMeshLambertMaterial){const f=o.material.onBeforeCompile;o.material.onBeforeCompile=(s:any,r:any)=>{f(s,r);s.fragmentShader+=" "}}});
same("switching");
hour.set("night");assert.ok(seaOf().fragmentShader.includes("lampInk")&&!seaOf().fragmentShader.includes("-.00000"),"the sea keeps its daylight haze at night");hour.set("day");

// Every amber cap that is drawn answers the headlights from where it stands.
hour.set("night");
const rig=scene.getObjectByName("Hour")!,clouds=rig.children.filter((o:any)=>o.isPoints) as T.Points[],posts=clouds[0].geometry.getAttribute("position");
const hexes=ambers.map(c=>new T.Color(c).getHexString()),at:T.Vector3[]=[],c=new T.Color(),m=new T.Matrix4();
scene.traverse((o:any)=>{if(o.isInstancedMesh&&o.instanceColor)for(let i=0;i<o.count;i++){o.getColorAt(i,c);if(hexes.includes(c.getHexString())){o.getMatrixAt(i,m);at.push(new T.Vector3().setFromMatrixPosition(m.premultiply(o.matrixWorld)))}}});
if(fault==="post")at[7].x+=.5;
const p=new T.Vector3();let off=0;
for(const a of at){let d=Infinity;for(let i=0;i<posts.count;i++)d=Math.min(d,a.distanceTo(p.fromBufferAttribute(posts,i)));off=Math.max(off,d)}
assert.ok(at.length>100,"only "+at.length+" amber posts");assert.ok(off<.45,"an amber post stands "+off.toFixed(2)+" m from its reflector");

// Lamps hang over ground or water, at a height a post or a wall could hold.
if(fault==="lamp")lamp(140,-590,2);
let lowest=Infinity;
for(const l of lamps){
 const x=l.at.x,n=-l.at.z;if(!x&&!n)continue; // The ferry's and the truck's ride along and are placed each frame.
 const floor=n>-430?0:Math.max(sea,x>=60&&x<=465&&n>=-700?hillHeight(x,n):grade(x,n).height);
 lowest=Math.min(lowest,l.at.y-floor);assert.ok(l.at.y-floor>.5&&l.at.y-floor<20,`a lamp hangs ${(l.at.y-floor).toFixed(1)} m over the ground at E ${x} N ${n}`);
}

// The sign at the turn, from a truck on the coast road, 60 to 100 m short of it.
const sign=(()=>{let best:any;scene.traverse((o:any)=>{if(o.material?.isMeshBasicMaterial&&o.material.map&&o.geometry.type==="PlaneGeometry"){
 const w=o.getWorldPosition(new T.Vector3()),f=new T.Vector3(0,0,1).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()));
 if(Math.abs(w.x-511)<3&&Math.abs(w.z-456)<3&&f.z<-.7)best=o}});return best as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>})();
assert.ok(sign,"no 519 Chester sign faces the Works");
const unit={t:"flatbed",c:{v:8000,def:{layers:[{x:[-4200,4300],y:[-1250,1250]}]}}};
const lit=(metres:number,turn=0)=>{
 truck.position.set(498.2,0,456-metres-4.3);truck.rotation.y=-Math.PI/2+turn;hour.truck(truck,unit);
 scene.onBeforeRender(renderer,scene,camera,undefined as any,undefined as any,undefined as any);return sign.material.color.r;
};
const reach=[60,80,100].map(d=>lit(d,fault==="beam"?.7:0)),away=lit(60,Math.PI);
assert.ok(reach[0]>.95,"60 m off, the 519 Chester sign shows "+Math.round(reach[0]*100)+"% of its paint");
assert.ok(away<.2,"the sign lights up behind the truck");

// However many lamps are hung, the pool stays the same size, so no shader is rebuilt.
const real=()=>{let k=0;scene.traverse((o:any)=>{if(o.isPointLight||o.isSpotLight)k++});return k};
const bulbs=real();for(let i=0;i<300;i++)lamp(60+i,-600,40);
scene.onBeforeRender(renderer,scene,camera,undefined as any,undefined as any,undefined as any);
assert.equal(real(),bulbs);assert.ok(bulbs<=6);lamps.length-=300;

// A storm comes over in eight seconds and clears in eight, and the choice in the menu is not touched by it.
hour.set("day",false);let t=0;
const lambs:T.Material[]=[];scene.traverse((o:any)=>{if(o.material?.isMeshLambertMaterial&&!lambs.includes(o.material))lambs.push(o.material)});
let most=0,swapped=0;
for(let i=0;i<(fault==="storm"?200:481);i++){
 const was=lambs.map(m=>m.version);hour.tick(++t,true);const n=lambs.filter((m,k)=>m.version>was[k]).length;most=Math.max(most,n);swapped+=n;
}
assert.ok(swapped>2&&most===1,`a storm rebuilds ${most} ground shaders in one frame, ${swapped} in all`);
assert.equal(hour.rain,1,"the storm is not fully over us");assert.ok(clock.rain&&scene.getObjectByName("Rain")!.visible);
for(let i=0;i<481;i++)hour.tick(++t,false);
assert.equal(hour.rain,0);assert.ok(!clock.rain);same("a storm");

// A roof keeps the rain off until it comes down.
let standing=true;roof(-405,-5,-395,5,6).up=()=>standing;camera.position.set(-400,2,0);hour.set("day",true);
const dry=()=>{scene.onBeforeRender(renderer,scene,camera,undefined as any,undefined as any,undefined as any);
 return (scene.getObjectByName("Rain") as any).material.uniforms.roofAt.value.some((v:T.Vector3)=>v.x===-400&&v.y===6)};
assert.ok(dry(),"rain falls through a standing roof");standing=fault==="shed";assert.ok(!dry(),"a fallen roof still keeps the rain off");hour.set("day",false);

// Asked for less motion: the wet look stays and the streaks do not.
calmer=fault!=="still";const quiet=world(),q=mountHour(renderer,quiet.scene,quiet.sky,quiet.sun);q.set("night",true);
assert.ok(clock.rain&&!quiet.scene.getObjectByName("Rain"),"streaks fall for somebody who asked for less motion");
console.log({kindsChanged:changed,amberPosts:at.length,reflectorOffM:+off.toFixed(3),lamps:lamps.length,lowestLampM:+lowest.toFixed(2),signAt60_80_100:reach.map(v=>+v.toFixed(2)),signBehind:+away.toFixed(2),realLights:bulbs,stormShaders:swapped,atOnce:most});
