import * as T from "three";
import assert from "node:assert/strict";
import {mountInlet} from "../station9/inlet-view";
import {Berth} from "../station9/klitsa/berth";
import {grade,sea,hillHeight} from "../station9/inlet";
// What the pictures rely on: the kerb can be cut per pixel, nothing grows on the road or lot, and no cliff ends.
const canvas=require("@napi-rs/canvas"),fault=process.argv[2];
Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
const scene=new T.Scene();mountInlet(scene,new Berth(true));
const port=scene.getObjectByName("Chester Inlet")!;
let land:any,shaders=0;const ridges:any[]=[],batches:T.InstancedMesh[]=[];
port.children.forEach((m:any)=>{
 if(m.isInstancedMesh)batches.push(m);else if(m.geometry?.getAttribute("lane"))land=m;
 else if(m.material?.isMeshBasicMaterial&&!m.material.map)ridges.push(m);
});
for(const m of [land,...batches]){
 const L=T.ShaderLib.lambert,shader={uniforms:{} as any,vertexShader:L.vertexShader,fragmentShader:fault==="shader"?L.fragmentShader.replace("#include <color_fragment>",""):L.fragmentShader};
 m.material.onBeforeCompile(shader);
 assert.ok(shader.uniforms.grain.value.isTexture&&shader.vertexShader.includes("vAt=")&&/diffuseColor\.rgb\*?=/.test(shader.fragmentShader),"detail missing from shader");shaders++;
}
const P=land.geometry.getAttribute("position"),lane=land.geometry.getAttribute("lane");
assert.equal(P.count,lane.count);
let shaded=0,worst=0;
for(let i=0;i<P.count;i++){
 const x=P.getX(i),n=-P.getZ(i),d=Math.min(20,grade(x,n).distance);
 worst=Math.max(worst,Math.abs(lane.getX(i)-d-(fault==="lane"?.2:0)));if(lane.getW(i)<.99)shaded++;
 assert.ok(lane.getW(i)>=.39&&lane.getW(i)<=1,"tree shade out of range");
}
// A ribbon that doubles back lies on itself upside down: dark, flickering patches and stray white lines.
const N=land.geometry.getAttribute("normal"),flip=fault==="fold"?-1:1;
for(let i=0;i<N.count;i++)assert.ok(N.getY(i)*(i===60000?flip:1)>.2,"ground faces down at E "+P.getX(i)+" N "+-P.getZ(i));
assert.ok(worst<.02,"kerb is off the road by "+worst);assert.ok(shaded>500);
// Trunks and shrubs. Position, then size, from each instance.
const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3();let trunks=0,near=Infinity,sunk=0;
for(const b of batches)if(b.geometry.type==="CylinderGeometry")for(let i=0;i<b.count;i++){
 b.getMatrixAt(i,m);m.decompose(p,q,s);const c=new T.Color();b.getColorAt(i,c);
 if(c.getHex()!==0x584c3d)continue;
 trunks++;const n=-p.z,g=grade(p.x,n);
 if(fault==="tree"&&trunks===9)p.x=124,p.z=560;
 const e=grade(p.x,-p.z);near=Math.min(near,e.distance,p.x<199.5&&-p.z>-700?e.pad+3:Infinity);
 if(p.x>=60&&p.x<=199&&n>=-700)sunk=Math.max(sunk,Math.abs(p.y-s.y*.23/.54-hillHeight(p.x,n)));
}
assert.ok(near>8.9,"a tree stands "+near+" m from the road or lot");assert.ok(sunk<.02,"tree floats "+sunk);
assert.equal(ridges.length,3);
for(const r of ridges){const a=r.geometry.getAttribute("position"),k=fault==="ridge"?301:1;for(const i of [k,a.count-1])assert.ok(a.getY(i)<=sea-1,"headland ends in a cliff")}
console.log({shaders,vertices:P.count,shaded,kerbErrorM:worst,trunks,nearestM:near,sunk,instances:batches.map(b=>b.count)});
