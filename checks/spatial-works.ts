import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { checkSweptPath, type PathObstacle, type PathSegment, type PathResult } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { prefilterSweptObstacles } from "../spatial";
import { buildWorks } from "../works/world";
import { modelObstacleSnapshot, nominalSpeedMmPerTick, r2Vehicle } from "../works/drive";

// W2B now defaults to its expanded yard. Keep the original 271-obstacle
// control at the same Forge coordinates and test the expanded map separately.
const world = buildWorks({originalYard:true});
const obstacles: readonly PathObstacle[] = modelObstacleSnapshot(world.model).obstacles;
assert.equal(obstacles.length, 271, "read-only BIG-W fixture obstacle count changed");

const vehicle = r2Vehicle("broom");
// The Works' obstacle-rich Forge Bay line; BIG-W's full load check uses the same bounds.
const startX = 22_000, endX = 88_000, y = -21_000;
const stepMax = nominalSpeedMmPerTick("broom");
const ticks = 3_600;
const signature = (result: PathResult) => ({
  state: result.state,
  firstContact: result.firstContact,
  touchPossible: result.touchPossible,
});
const stats = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    median: Number(sorted[Math.floor(sorted.length / 2)]!.toFixed(4)),
    p95: Number(sorted[Math.floor(sorted.length * 0.95)]!.toFixed(4)),
    max: Number(sorted.at(-1)!.toFixed(4)),
  };
};

let x = startX, direction = 1;
const fullMs: number[] = [], filteredMs: number[] = [];
const verdicts: ReturnType<typeof signature>[] = [];
let totalCandidates = 0, minCandidates = obstacles.length, maxCandidates = 0, accepted = 0, refused = 0;

// Pair both paths at the exact same pose and advance only from the full result.
// This makes geometry equivalence independent of timing and candidate count.
for (let tick = 0; tick < ticks; tick++) {
  let remaining = direction > 0 ? endX - x : x - startX;
  if (remaining <= 0) {
    direction *= -1;
    remaining = direction > 0 ? endX - x : x - startX;
  }
  const amount = Math.min(stepMax, remaining), length = amount * direction;
  const start = { x, y, headingDeg: 0 };
  const segments: readonly PathSegment[] = [{ kind: "straight", length }];
  const fullStarted = performance.now();
  const full = checkSweptPath({ vehicle, start, segments, obstacles });
  fullMs.push(performance.now() - fullStarted);

  const filteredStarted = performance.now();
  const nearby = prefilterSweptObstacles(vehicle, start, segments, obstacles);
  const filtered = checkSweptPath({ vehicle, start, segments, obstacles: nearby });
  filteredMs.push(performance.now() - filteredStarted);
  assert.deepEqual(signature(filtered), signature(full), `BIG-W tick ${tick} verdict changed`);
  verdicts.push(signature(full));
  totalCandidates += nearby.length;
  minCandidates = Math.min(minCandidates, nearby.length);
  maxCandidates = Math.max(maxCandidates, nearby.length);
  if (full.state === "clear") {
    x += length;
    accepted++;
  } else refused++;
}

// Time eight independent crew queries against the identical Works inventory.
// Neither the all-obstacle control nor assertions run inside the timed block.
const batchMs:number[]=[];
const spacing=(endX-startX)/8;
for(let tick=0;tick<450;tick++){
  const startBatch=performance.now();
  const answers:PathResult[]=[];
  for(let i=0;i<8;i++){
    const phase=(tick*stepMax+i*spacing)%(endX-startX-stepMax);
    const start={x:startX+phase,y,headingDeg:0};
    const segments:PathSegment[]=[{kind:"straight",length:stepMax}];
    const nearby=prefilterSweptObstacles(vehicle,start,segments,obstacles,60);
    answers.push(checkSweptPath({vehicle,start,segments,obstacles:nearby}));
  }
  batchMs.push(performance.now()-startBatch);
  assert.equal(answers.length,8);
  assert.ok(answers.every(r=>r.state==="clear"),"Forge Bay control track must stay open");
}
assert.equal(accepted,3600);
assert(maxCandidates>0 && maxCandidates<obstacles.length,"fixture must exercise a real local inventory");
console.log(JSON.stringify({
  modelId: world.model.modelId,
  district: "Forge Bay",
  staticObstacleCount: obstacles.length,
  ticks,
  accepted,
  refused,
  candidateCount: { mean: Number((totalCandidates / ticks).toFixed(2)), min: minCandidates, max: maxCandidates },
  fullMs: stats(fullMs),
  filteredMs: stats(filteredMs),
  eightChecksMs: stats(batchMs),
  batches: batchMs.length,
}, null, 2));
assert(stats(filteredMs).median <= 0.5, "Ruling 33 median per-check target exceeded");
assert(stats(batchMs).median <= 4, "Ruling 33 median eight-query budget exceeded");
