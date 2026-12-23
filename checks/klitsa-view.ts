import * as T from "three";
import {mountInlet} from "../station9/inlet-view";
import {Berth} from "../station9/klitsa/berth";
import assert from "node:assert/strict";
const canvas=require("@napi-rs/canvas");
Object.assign(globalThis,{document:{createElement:()=>canvas.createCanvas(8,8)},matchMedia:()=>({matches:false})});
const scene=new T.Scene(),b=new Berth(true);
mountInlet(scene,b);
const ship=scene.getObjectByName("Klitsa")!;
const driver={t:"flatbed",c:{pose:{x:500000,y:-525000,h:-90},v:0}} as any;
assert.ok(ship);
const stripes:T.Mesh[]=[];
ship.traverse((m:any)=>{if(m.isMesh&&m.material?.color?.getHex()===0x6cf8cf)stripes.push(m)});
assert.equal(stripes.length,6);
function checkBay(){
 for(const m of stripes){
  const g=m.geometry;
  assert.ok(m.visible&&g.drawRange.start===0&&g.drawRange.count>=36&&g.index?.count===36,"mint strip must draw all 12 triangles");
 }
}
checkBay();
for(let i=0;i<=1600;i++){
 if(i)b.begin([driver]);
 if(i%100===0){
  scene.userData.klitsaDraw();scene.updateMatrixWorld();
  const box=new T.Box3().setFromObject(ship);
  assert.ok(Number.isFinite(box.min.x)&&box.max.z>590);
  if(!i||i===1600)console.log(i,box.min,box.max);
 }
}
assert.ok(b.run.released);
const water=scene.getObjectByName("Chester water") as T.Mesh<T.PlaneGeometry,T.ShaderMaterial>;
const refresh=()=>{scene.userData.klitsaDraw();(water.onBeforeRender as Function)();return water.material.uniforms.boat.value.clone()};
assert.equal(refresh().z,0);
Object.assign(driver.c.pose,{x:500000,y:-573000,h:-90});
let out=false,back=false;
for(let i=0;i<4900;i++){
 b.begin([driver]);
 if(i%30===0){
  const v=refresh();
  checkBay();
  assert.ok(v.w>=0&&v.w<64);
  if(v.z>3){out=true;assert.ok(v.y< -driver.c.pose.y/1000)}
  if(v.z< -3){back=true;assert.ok(v.y> -driver.c.pose.y/1000)}
 }
}
assert.ok(out&&back&&b.returned);
assert.ok(b.run.events.some((e:any)=>e.id==="release.withdrawn"&&e.why==="crossing"));
assert.equal(refresh().z,0);
console.log("Wake reversed ends and stopped at home");
const next={...driver,c:{pose:{x:500000,y:-536000,h:-90},v:0}} as any;
b.begin([next]);
assert.equal(b.trip,0);assert.equal(b.returned,false);assert.equal(b.run.tick,1);
assert.equal(b.anchors,null);assert.equal(b.run.released,false);
