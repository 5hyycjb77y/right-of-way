import assert from "node:assert/strict";
import {createRequire} from "node:module";
import * as T from "three";
import {checkPlate,liftStroke,plateParts} from "../station9/wheel-lift";
import {mountWinter} from "../station9/winter-set";

const blocked=checkPlate(true),clear=checkPlate(false);
assert.equal(clear.state,"clear");
assert.deepEqual(clear.prefix,{distanceMm:940,includesLimit:true,limits:[]});
assert.equal(blocked.state,"blocked");
assert.equal(blocked.firstContactMm,480);
assert.deepEqual(blocked.contacts,[{obstacleId:"test-pin",enterMm:480,exitMm:667}]);
assert.equal(blocked.prefix.includesLimit,false);
assert.notEqual(blocked.basis.geometryKey,clear.basis.geometryKey);
for(const result of [blocked,clear]){
 assert.deepEqual(result.coverage.map(x=>x.id).sort(),["east-post","plate","test-pin","west-post"]);
 assert(result.coverage.every(x=>x.grade==="exact"));
 assert.deepEqual(result.unresolved,[]);
}

// Exercise the real scene, menu and keyboard adapter without a GPU. The canvas
// is only needed for sign lettering. No render-loop or vehicle fixture here.
const {JSDOM}=createRequire(__filename)("jsdom");
const doc:Document=new JSDOM("<main></main>").window.document,win=doc.defaultView!;
Object.assign(globalThis,{document:doc,Option:win.Option});
Object.assign(win.HTMLCanvasElement.prototype,{getContext:()=>({fillRect(){},fillText(){}})});
const scene=new T.Scene(),root=doc.querySelector("main")!;
let rings=0,clock=0;
const fair=mountWinter(scene,root,()=>rings++);
const menu=root.querySelector<HTMLElement>("#wheelCall")!;
const test=menu.querySelector<HTMLButtonElement>("[data-pin]")!,button=menu.querySelector("button")!;
const pick=menu.querySelector("select")!,receipt=menu.querySelector("output")!;
const plate=scene.getObjectByName("Wheel lift")!,pin=scene.getObjectByName("Wheel test pin")!;
const draw=(foot=true,disabled=false)=>fair(clock,445,91,foot,disabled);
const run=(n:number)=>{for(let k=0;k<n;k++){fair.step();clock++}draw()};
const tap=()=>{assert(fair.key("KeyP"));draw()};
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,a+" vs "+b);
draw(false);assert(menu.hidden);assert(!fair.key("KeyP"));
draw();assert(!menu.hidden);assert.equal(pick.options.length,12);
test.click();draw();
assert.equal(menu.dataset.plate,"blocked");assert.match(receipt.textContent!,/480 mm/);
assert.match(button.textContent!,/Pull pin/);assert(test.hidden);
near(pin.position.x,1.13);near(plate.position.y,0);
const bounds=(o:T.Object3D)=>new T.Box3().setFromObject(o);
near(bounds(pin).min.y-bounds(plate).max.y,.48);
assert(bounds(pin).min.x<bounds(plate).max.x);
pick.selectedIndex=4;pick.dispatchEvent(new win.Event("change"));
run(420);assert.equal(rings,0);near(plate.position.y,0);assert(!fair.riding);
draw(true,true);assert(menu.hidden);assert(!fair.key("KeyP"));draw();
tap();assert.equal(menu.dataset.plate,"clear");assert.match(receipt.textContent!,/940 mm/);
near(pin.position.x,1.74);assert(bounds(pin).min.x>bounds(plate).max.x);
run(400);assert.equal(rings,1);near(plate.position.y,liftStroke/1000);assert.match(button.textContent!,/Board/);
test.click();draw();assert.equal(menu.dataset.plate,"clear");near(pin.position.x,1.74);
tap();run(90);assert(fair.riding);near(plate.position.y,0);
tap();run(540);assert.match(button.textContent!,/Release brake/);
tap();run(630);assert(!fair.riding);near(plate.position.y,.94);assert.equal(rings,2);
draw(false);draw();assert.equal(menu.dataset.plate,"idle");
test.click();draw(false);draw();assert.equal(menu.dataset.plate,"idle");near(pin.position.x,1.74);
// A bad input must never advance the boarding clock or manufacture a pass.
const edge=plateParts[1],w=edge.size[0];
try{
 edge.size[0]=NaN;
 button.click();run(400);
 assert.equal(menu.dataset.plate,"not-proven");near(plate.position.y,0);assert.equal(rings,2);
}finally{edge.size[0]=w}
button.click();run(400);assert.equal(menu.dataset.plate,"clear");assert.equal(rings,3);
near(plate.position.y,.94);
win.close();
console.log("Wheel lift passed · Native 480 mm contact, 940 mm clear, held and retry, key and button, cabin selection, ride, return and reset.");
