// zsh checks/run.sh xl-solid. Uses the actual motion code, including sub-tick truck travel.
import assert from "node:assert/strict";
import * as T from "three";
import {practice} from "../machines/free";
import {quick} from "../machines/boost";
import {wholeFleet} from "../station9/rides";
import {exitPoint,nearCab,blocksRig} from "../station9/cabs";
import {floorAt} from "../station9/footing";
import {Flight} from "../station9/climb";
import {vegetation} from "../station9/tree-solids";
import {Surfaces} from "../station9/solid-view";
import {setSceneHit} from "../station9/solid";
import {Roll} from "../station9/roll";
const trees=vegetation([
 {id:"pine",kind:"trunk",x:20,y:0,radius:.125,bottom:0,top:5},
 {id:"shrub",kind:"bush",x:5,y:0,radius:.65,bottom:0,top:1}
]);
assert(trees.touches("trunk",20.18,0,0,2,.28));
assert(!trees.touches("trunk",20,0,5.01,7,.28));
assert(!trees.touches("trunk",5,0,0,2,.28));assert(trees.touches("bush",5,0,0,2,.28));
assert.equal(trees.trucks.length,1);
assert.equal(floorAt(63.65,65.6),null);
const field=new Surfaces(),mesh=new T.Mesh(new T.BoxGeometry(.04,30,15));
mesh.position.set(8,15,0);mesh.updateMatrixWorld(true);field.add(mesh);
const volume=new T.Mesh(new T.BoxGeometry(2,3,2));
volume.position.set(-6,1.5,9);volume.updateMatrixWorld(true);field.add(volume);
const hit=field.hit;
assert(hit(-6,-9,.28,2,.28),"A loaded pose completely inside a solid box");
setSceneHit(hit);
assert(hit(7.76,0,.26,2,.28));assert(!hit(7.66,0,.26,2,.28));
const wing=new Flight(0);let p={x:0,y:0,z:20},turns=0;
for(let k=0;k<80;k++){
 const q=wing.step(p,0,false,()=>false);
 assert(Math.hypot(q.pos.x-p.x,q.pos.y-p.y)<.21);
 p=q.pos;assert(p.x<7.98);if(wing.bumped)turns++;
}
assert(turns>0);
const chair=new Roll(),origin={x:5,y:0,z:0};
let at=origin,h=0;
for(let j=0;j<250;j++){
 const next=chair.step(at,h,1,0,true,q=>hit(q.x,q.y,.1,2,.28)?null:0,()=>false);
 at=next.pos;h=next.heading;
}
assert(at.x>6&&at.x<7.6);
console.log("Thin wall bank",turns,"chair stops at",at.x);
const names=wholeFleet(["flatbed","pumper"]);
let trials=0;
for(const t of names){
 for(const sign of [-1,1])for(const velocity of [1300,quick[t].top*1000])for(const kind of ["wall","trunk","drum","post"]){
  const width=kind==="wall"?40:kind==="trunk"?250:kind==="drum"?600:120;
  const X=sign*24000;
  const obstacle={kind:"box",id:kind,x:[X-width/2,X+width/2],y:[-1200,1200],z:[0,kind==="drum"?940:4500]};
  const g=practice([t,t==="flatbed"?"pumper":"flatbed"],{obstacles:[obstacle]} as any,"quick",quick),u=g.units[0];
  g.units[1].c.pose.y=1e7;Object.assign(u.c.pose,{x:0,y:0,h:0});u.c.v=sign*velocity;
  const clear=(q:{x:number,y:number})=>q.y<.2;
  const saved=u.c.v;u.c.v=0;
  const exit=exitPoint(g.units,0,clear);assert(exit&&exit.y<0&&!blocksRig(g.units,exit));assert.equal(nearCab(g.units,exit,clear),0);
  u.c.v=saved;
  let moved=0;
  for(let k=0;k<1300;k++){
   g.step([{throttle:sign},{}]);moved=Math.max(moved,sign*u.c.pose.x);
   assert(moved<24000,t+" passed "+kind);
   if(!u.c.v&&moved>1000)break;
   if(velocity===1300&&Math.abs(u.c.v)>1300)u.c.v=sign*1300;
  }
  assert(moved>9000&&u.c.v===0,t+" did not stop "+kind+" "+moved+" "+u.notice);
  trials++;
 }
 console.log(t,"forward and reverse, crawl and full input, alternate cab exit");
}
console.log(trials,"truck trials");
