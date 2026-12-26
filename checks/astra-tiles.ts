// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import * as T from "three";
import {installFrameTiles} from "../station9/frame-tiles";
const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.1,100);
const boxes=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),5016);
const mat=new T.Matrix4(),col=new T.Color();
for(let i=0;i<boxes.count;i++){
 boxes.setMatrixAt(i,mat.makeTranslation(i<24?0:226+i%9,0,-20));
 boxes.setColorAt(i,col.setHex(i));
}
boxes.frustumCulled=false;scene.add(boxes);
const port=new T.Group();port.name="Chester Inlet";scene.add(port);
const land=new T.BufferGeometry();
land.setAttribute("position",new T.Float32BufferAttribute([0,0,-15,1,0,-15,0,1,-15,200,0,-15,201,0,-15,200,1,-15],3));
land.setAttribute("lane",new T.Float32BufferAttribute(new Array(24).fill(1),4));
land.setIndex(Array.from({length:102400*3},(_,i)=>(i<768?0:3)+i%3));
const source=new T.Mesh(land,new T.MeshBasicMaterial());port.add(source);
const original=scene.onBeforeRender,end=scene.onAfterRender;
const renderer={shadowMap:{enabled:false},xr:{isPresenting:false}} as T.WebGLRenderer;
function begin(){
 camera.updateMatrixWorld();scene.updateMatrixWorld();
 Reflect.apply(scene.onBeforeRender,scene,[renderer,scene,camera]);
}
function done(){Reflect.apply(scene.onAfterRender,scene,[renderer,scene,camera])}
const controls=installFrameTiles(scene);assert.equal(controls.count,2);
const visible=boxes.children[0] as T.InstancedMesh,strip=source.children[0] as T.Mesh;
boxes.layers.mask=5;
begin();assert.equal(visible.count,24);assert.equal(strip.geometry.drawRange.count,768);
assert.equal(visible.layers.mask,5);assert.equal(boxes.layers.mask,0);done();
assert.equal(boxes.layers.mask,5);assert.equal(visible.visible,false);
camera.position.x=230;begin();assert.equal(visible.count,4992);done();
land.setDrawRange(0,3);begin();assert(!strip.visible);done();
land.setDrawRange(0,land.index!.count);
renderer.shadowMap.enabled=true;begin();assert(!visible.visible&&!strip.visible);done();
renderer.shadowMap.enabled=false;
begin();begin();done();assert.equal(boxes.layers.mask,5);
boxes.instanceMatrix.needsUpdate=true;begin();assert(!visible.visible);done();
assert(controls.dispose());assert.equal(scene.onBeforeRender,original);assert.equal(scene.onAfterRender,end);
assert.equal(boxes.children.length+source.children.length,0);
console.log("PASS two cameras, terrain draw range, shadow fallback, layer recovery, changed instance data and disposal.");
