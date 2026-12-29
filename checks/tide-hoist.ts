import assert from "node:assert/strict";
import {createRequire} from "node:module";
import * as T from "three";
import {dockProof,limitKgf} from "../station9/tide-hoist";
import {midway} from "../station9/tide-play";
import {check} from "./r11-midway";
for(const worn of [false,true]){
 const live=dockProof(worn);
 assert(live);
 assert.equal(live.allow,!worn);
 assert(worn?live.pull[0]>limitKgf:live.pull[1]<limitKgf);
 console.log(worn?"Worn":"New",live);
 if(process.argv.includes("full")){
  const stroke=dockProof(worn,true);
  assert(stroke&&stroke.allow===live.allow);
  assert(stroke.angle[1]<1.5);
  for(const i of [0,1])assert(Math.abs(stroke.pull[i]-live.pull[i])<.001);
  console.log("Full 1.95 m",stroke);
 }
}
const {JSDOM}=createRequire(__filename)("jsdom");
const doc:Document=new JSDOM("<main/>").window.document;
Object.assign(globalThis,{document:doc});
check();
const root=doc.querySelector<HTMLElement>("main")!,play=midway(root,new T.Scene(),undefined,()=>{});
function step(n:number){while(n-->0)play.step({x:-224,y:152},true)}
function click(n:number){root.querySelectorAll("button")[n].click()}
step(1);click(0);click(5);
for(let i=0;i<6;i++)click(1);
step(600);click(2);step(210);
assert.match(root.textContent!,/Lift held/);assert.match(root.textContent!,/198 \/ 150 kgf/);
click(5);step(1);click(2);step(120);
assert.match(root.textContent!,/Hoisting/);
assert(root.querySelectorAll("button")[5].disabled);
step(80);assert.match(root.textContent!,/Cargo up/);
assert.match(root.textContent!,/145 \/ 150 kgf/);
click(4);assert.equal(root.querySelector("output"),null);
console.log("Dock passed · worn sheaves refused, fresh sheaves lifted, returned to trip");
