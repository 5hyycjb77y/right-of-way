import "./xl-globals";
import assert from "node:assert/strict";
import {practice} from "../machines/free";
import {site} from "../station9/site";
import {dressing,bridgeY} from "../station9/neon";
import {contactResponse} from "../station9/contacts";
import {Flight} from "../station9/climb";
import {setSceneHit} from "../station9/solid";
import {Roll} from "../station9/roll";
import {floorAt,tread} from "../station9/footing";
import {installCreek} from "../station9/creek-play";
import * as T from "three";
import {createRequire} from "node:module";
import map from "../works-xl/works-xl.json";
const {JSDOM}=createRequire(__filename)("jsdom"),doc=new JSDOM("<div></div>").window.document;
Object.assign(globalThis,{document:doc});
const world=site(),scene=new T.Scene(),layout=dressing(true);
setSceneHit(layout.touches);
console.log(layout.pieces.length,"placements",layout.boxes.length,"volumes");
for(const b of layout.boxes){
 if(b.lo>5||b.hi<=0)continue;
 for(const l of map.lanes)for(let i=1;i<l.polylineM.length;i++){
  const [x,y]=l.polylineM[i-1],[a,c]=l.polylineM[i];
  const dx=Math.max(0,Math.min(x,a)-b.x,b.x-Math.max(x,a));
  const dy=Math.max(0,Math.min(y,c)-b.y,b.y-Math.max(y,c));
  assert(dx>=(l.widthM+b.w)/2||dy>=(l.widthM+b.d)/2,b.id+" "+l.id);
 }
}
world.obstacles.push(...layout.trucks);
const panel=installCreek(scene,doc.querySelector("div"),{obstacles:world.obstacles,person:()=>undefined},()=>[],()=>({start:540,duration:1800}),{update(){},dispose(){}});
panel.step(0);
const stops=(p:{x:number;y:number})=>scene.userData.bankStops(p.x,p.y);
for(const sign of [-1,1]){
 const chair=new Roll();
 let p={x:-114-sign*11,y:bridgeY,z:0},q=p,lip=0;
 for(let j=0;j<1100&&sign*(p.x+114)<11;j++){
  const next=chair.step(p,sign<0?Math.PI:0,sign,0,false,a=>floorAt(a.x,a.y),stops).pos;
  lip=Math.max(lip,Math.abs(next.z-p.z));p=next;
 }
 for(let j=0;j<445;j++)q=tread(q,sign*.05,0,null,stops)??q;
 console.log("bridge",sign,p,q,"max lip",lip);
 assert(sign*(p.x+114)>10&&sign*(q.x+114)>10&&lip<=.013);
}
for(const [x,y] of [[-418,32],[-414,32],[-410,32],[282,-169],[-364,-187]]){
 assert.equal(floorAt(x,y),null);
 const g=practice(["flatbed","pumper"],world),u=g.units[0],hits=contactResponse(world);
 Object.assign(u.c.pose,{x:x*1000,y:(y===-187?y+12:y-12)*1000,h:y===-187?-90:90});
 for(let t=0;t<350&&!hits.last;t++){
  const i=g.match.log.length,v=u.c.v;
  g.step([{throttle:1},{}]);hits.step(g,i,[v,0]);
 }
 console.log("flatbed",x,y,hits.last?.target,hits.last?.speed);
 if(!hits.last)console.log(u.c.pose,JSON.stringify(g.match.log.at(-1))?.slice(0,500));assert(hits.last?.target.startsWith("Neon "));
 hits.reset(); // Restore the upright rig for the subsequent independent flight probe.
}
const flight=new Flight(Math.PI/2);
let p={x:-418,y:24,z:4};
for(let i=0;i<60&&!flight.bumped;i++)p=flight.step(p,0,false,stops).pos;
console.log("glider",p,flight.bumped);
assert(flight.bumped&&p.y<32);
panel.dispose();
