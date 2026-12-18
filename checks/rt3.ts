// Dot RT3 port. Isolate projection so geometry tuning cannot mask a duplicate.
import assert from "node:assert/strict";
import * as THREE from "three";
import { checkSweptPath, type PathObstacle, type PathSegment, type VehiclePath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { buildWorld } from "../world";
import { createDoors, doorViews, initDoors } from "../mech/safety";
import type { Match } from "../spine/contract";
import * as projection from "../render/model-scene";
const model=buildWorld(), m={ model,state:{},mech:new Map(),crews:[],tick:0 } as unknown as Match;
const doorway=createDoors();initDoors(m);doorway.preStep!(m);m.tick++;
const closed=doorViews(m);
assert.equal(closed.length,16);
m.state.doors["bay-w-south"].target=88;
for(let i=0;i<25;i++){ doorway.preStep!(m);m.tick++; }
type Leaf = {id:string,x:number,y:number,z:number,w:number,d:number,height:number,h:number};
const poses: Leaf[]=doorViews(m);
const changed=poses.find(d=>d.id.startsWith("bay-w-south") && Math.abs(d.h-closed.find((c:Leaf)=>c.id===d.id).h)>1);
assert.ok(changed);
const modelScene=projection.buildModelScene(model);
const dynamic=new Map<string,THREE.Mesh>(poses.map(d=>{
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(d.w/1000,d.height/1000,d.d/1000));
  mesh.position.set(d.x/1000,d.z/1000,-d.y/1000);
  mesh.rotation.y=d.h*Math.PI/180;
  return [d.id,mesh];
}));
const visible=(id:string)=> modelScene.group.children.filter(o=>o.name===`model:${id}` && o.visible).length
  + Number(dynamic.get(id)?.visible===true);
assert.equal(visible(changed.id),2,"both authored and posed models exist before the draw reconciliation");
const minGapMm=modelScene.group.getObjectByName(`model:${changed.id}`)!.position.distanceTo(dynamic.get(changed.id)!.position)*1000;
assert.ok(minGapMm > 100,"the representations no longer occupy the same position while the leaf moves");
const envelopes=Object.values(m.state.doors).flatMap((q:any)=>q.halves.flatMap((h:any)=>h.lastEnvelope)) as PathObstacle[];
let sampledCorners=0;
for(const [id,mesh] of dynamic) {
  const leaf=poses.find(d=>d.id===id)!;
  const boxes=envelopes.filter((o):o is Extract<PathObstacle,{kind:"box"}>=>o.kind==="box" && (o.id.startsWith(`door:${id}#`) || o.id.includes(`:${id}:`)));
  assert.ok(boxes.length>0,id);
  mesh.updateMatrixWorld(true);
  for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1]) {
    const corner=mesh.localToWorld(new THREE.Vector3(sx*leaf.w/2000,sz*leaf.height/2000,sy*leaf.d/2000));
    const [x,y,z]=[corner.x*1000,-corner.z*1000,corner.y*1000];
    assert.ok(boxes.some(o=>{
      const [cx,cy]=[(o.x[0]+o.x[1])/2,(o.y[0]+o.y[1])/2];
      const angle=-(o.rotDeg??0)*Math.PI/180;
      const lx=(x-cx)*Math.cos(angle)-(y-cy)*Math.sin(angle);
      const ly=(x-cx)*Math.sin(angle)+(y-cy)*Math.cos(angle);
      const eps=o.grade==="exact" ? 1e-3 : 1e-6; // Closed authored boxes are quantized to 0.001 mm.
      return Math.abs(lx)<=(o.x[1]-o.x[0])/2+eps && Math.abs(ly)<=(o.y[1]-o.y[0])/2+eps && z>=o.z[0]-eps && z<=o.z[1]+eps;
    }),`rendered corner outside matching referee envelope: ${id}: ${JSON.stringify({x,y,z,leaf,boxes})}`);
    sampledCorners++;
  }
}
const all = new Set(poses.map(d=>d.id));
const reconcile = (projection as typeof projection & {syncBayLeafProjection?:(scene:projection.ModelScene,ids:ReadonlySet<string>,moving:ReadonlyMap<string,THREE.Object3D>)=>void}).syncBayLeafProjection ?? (() => {});
reconcile(modelScene,all,dynamic);
assert.equal(visible(changed.id),1,"an opening bay leaf must not leave a visible closed ghost");
assert.ok(poses.every(d=>visible(d.id)===1));
const remainder=new Set([...all].filter(id=>id!==changed.id));
reconcile(modelScene,remainder,dynamic);
assert.equal(visible(changed.id),1);
assert.equal(dynamic.get(changed.id)!.visible,false);
assert.equal(modelScene.group.getObjectByName(`model:${changed.id}`)!.visible,true);
reconcile(modelScene,all,dynamic);
assert.equal(dynamic.get(changed.id)!.visible,true);
assert.equal(modelScene.group.getObjectByName(`model:${changed.id}`)!.visible,false);
assert.equal(m.model,model);
assert.ok(poses.every(d=>modelScene.partIds.has(d.id)));
console.log(JSON.stringify({sampledCorners,posed:poses.length,changed:changed.id,distinctCentersMm:Math.round(minGapMm),restoredAndFallback:true},null,2));
