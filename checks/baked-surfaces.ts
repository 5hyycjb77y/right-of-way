import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import * as T from "three";
import vis from "../station9/floor-ao.json";
import asphalt from "../station9/pavement.json";
import {ground} from "../station9/site";
import {floorUV,projectFloor} from "../station9/floor-light";
import {addRoad} from "../station9/pavement";

const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
assert.equal(sha(readFileSync("station9/c44.json")),vis.source,"recheck the bake against changed geometry");
const checks=[
 [vis.visibility,"2b43a3cf2eaacc4bbb37a330e144b6beac4eca9578423a6a5a72bbf8a5058766"],
 [asphalt.albedo,"c9c70d3cb93329d2f24c02ebd4abe1f291feb3dad67ee3d02fd53bae63729608"],
 [asphalt.normal,"d4a3a2d65ec5bccfc1df3f36a5266a2cbb8003e5f0034198c4ff7a07c1b3ff75"],
 [asphalt.orm,"78f69ce0fb2c996c384a53b044824d9badb47c3b56fc20916345627cdf31ea16"],
];
for(const [payload,digest] of checks)assert.equal(sha(Buffer.from(payload,"base64")),digest);
const mid=floorUV(23.57,-11.5);
assert(Math.abs(mid[0]-.5)<1e-6&&Math.abs(mid[1]-.5)<1e-6);
assert(floorUV(12,-20)[1]>floorUV(12,-2)[1]);
assert(floorUV(10,-12)[0]<0&&floorUV(37,-12)[0]>1);
const g=new T.BufferGeometry(),scene=new T.Scene();
g.setAttribute("position",new T.Float32BufferAttribute(ground.points.flatMap(([x,y,z])=>[x,z,-y]),3));
g.setIndex(ground.faces.flat());g.computeVertexNormals();
addRoad(scene,g,new T.MeshStandardMaterial());
projectFloor(g,new T.Vector3(49.43,0,-43));
const road=(scene.getObjectByName("North Road") as T.Mesh).geometry;
assert.equal(road.getAttribute("position"),g.getAttribute("position"));
assert.equal(asphalt.tile,4);
const original=new Set(ground.faces.map(f=>f.join()));
for(const part of [g,road]){
 const indices=part.index!.array;
 assert(indices.length>0);
 for(let n=0;n<indices.length;n+=3){
  const face=Array.from(indices.slice(n,n+3));
  assert(original.delete(face.join()),"missing or repeated civil triangle");
  assert.equal(face.every(i=>ground.points[i][1]<=15),part===road);
 }
}
assert.equal(original.size,0);
console.log(ground.faces.length,"civil facets retained once, receivers and GPU texture hashes matched");
