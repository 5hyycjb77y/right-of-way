import assert from "node:assert/strict";
import { siteOf } from "../../../moves-answer/packages/bim-kernel/src/index";
import { buildWorld, obstaclesFromModel } from "../world";
import { yardFloorAnchor } from "../world-dress";

const model = buildWorld();
const walls = Object.values(model.elements).filter((e) => e.kind === "wall");
const ids = walls.map((e) => e.id);
assert.equal(new Set(ids).size, ids.length, "duplicate model wall IDs");
const obstacles = obstaclesFromModel(model);
const obstacleIds = obstacles.map((o) => o.id);
assert.equal(new Set(obstacleIds).size, obstacleIds.length, "duplicate obstacle IDs");
for (const id of ["stack-nw-s","stack-nw-n","stack-nw-w","stack-nw-e",
  "north-rail-post--38000","north-rail-post--14710","north-rail-lower-0","north-rail-upper-0",
  "fence-e-south","fence-e-north"]) {
  assert(model.elements[id], `missing CROSSDOCK / annex element ${id}`);
}
const annexIncluded=model.elements["shed-front"]?.kind==="wall";
if(annexIncluded)for(const id of ["shed-bay1-front","shed-drive-spawn","shed-drive-finish"])
  assert(model.elements[id],`missing certified annex element ${id}`);
for (const x of [-14000,14000]) assert(!model.elements[`north-rail-post-${x}`], `pedestrian gap at ${x} was filled`);
assert.equal(Object.values(model.elements).filter((e)=>e.kind==="level").length,annexIncluded?6:3,
  "expected yard levels and, when certified, three shed levels");
assert.equal(model.elements["yard-release-paving"],undefined,"paint-only dressing added a physical yard slab");
const decals=siteOf(model).visualContext?.decals??[];
assert(decals.length>0,"yard paint missing");
assert(decals.every(d=>d.id.startsWith("row-release:")),"unexpected site artwork in yard context");
assert(decals.filter(d=>d.normal.z===1).every(d=>yardFloorAnchor(d)==="yard"),"floor marks are not on the yard datum");
console.log(JSON.stringify({annexIncluded,levels:annexIncluded?6:3,walls:walls.length,obstacles:obstacles.length,decals:decals.length,
  physicalPaving:false,uniqueElementIds:true,uniqueObstacleIds:true}));
