import assert from "node:assert/strict";
import { checkSweptPath, type PathObstacle, type PathSegment, type PathResult, type Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { filterObstaclesByBounds, prefilterSweptObstacles, sweptPathBounds } from "../spatial";

const RAD = Math.PI / 180;
const vehicle: Vehicle = {
  wheelbase: 300, track: 400, maxSteerDeg: 45,
  layers: [{ id: "body", x: [-300, 400], y: [-200, 250], z: [0, 1000] }],
};
const start = { x: 12_000, y: -8_000, headingDeg: 27 };

function pointOnPath(segments: readonly PathSegment[], endAt: number, fraction: number) {
  let x = start.x, y = start.y, h = start.headingDeg * RAD;
  for (let i = 0; i <= endAt; i++) {
    const seg = segments[i]!;
    const f = i === endAt ? fraction : 1;
    if (seg.kind === "straight") {
      const d = seg.length * f;
      x += d * Math.cos(h);
      y += d * Math.sin(h);
    } else if (seg.kind === "arc") {
      const side = seg.side === "left" ? 1 : -1, da = seg.deg * side * RAD * f;
      const chord = 2 * seg.radius * side * Math.sin(da / 2);
      x += chord * Math.cos(h + da / 2);
      y += chord * Math.sin(h + da / 2);
      h += da;
    } else {
      throw new Error("pointOnPath fixture expects straight and arc steps");
    }
  }
  return { x, y };
}

function box(id: string, x: number, y: number, half = 15, rotDeg = 0): PathObstacle {
  return { id, kind: "box", x: [x - half, x + half], y: [y - half, y + half], z: [0, 1000], rotDeg, grade: "exact" };
}

function signature(result: PathResult) {
  const gap = result.clearance.reduce<{ obstacle: string; lower: number; upper: number; at: number } | undefined>(
    (best, item) => !best || item.lower < best.lower ? item : best, undefined);
  const refused = result.state !== "clear" || (gap?.lower ?? Infinity) < 60;
  return {
    state: result.state,
    refused,
    witness: refused ? result.firstContact ?? gap ?? result.touchPossible[0] ?? null : null,
  };
}

function equivalent(label: string, segments: readonly PathSegment[], contactSegment: number, fraction: number) {
  const contact = pointOnPath(segments, contactSegment, fraction);
  const obstacles: PathObstacle[] = [
    box("swept-contact", contact.x, contact.y, 18, 31),
    { id: "swept-post", kind: "post", at: [contact.x + 45, contact.y - 20], radius: 12, z: [0, 1000], grade: "outer" },
    box("far-east", start.x + 2_000_000, start.y, 500),
    { id: "far-post", kind: "post", at: [start.x, start.y - 2_000_000], radius: 100, z: [0, 1000] },
    { id: "fail-closed-rot", kind: "box", x: [start.x + 1_000_000, start.x + 1_000_100], y: [start.y, start.y + 100], z: [0, 1000], rotDeg: Number.NaN },
  ];
  const full = checkSweptPath({ vehicle, start, segments, obstacles });
  const candidates = prefilterSweptObstacles(vehicle, start, segments, obstacles, 60);
  const reduced = checkSweptPath({ vehicle, start, segments, obstacles: candidates });
  assert.deepEqual(signature(reduced), signature(full), `${label}: reported game-rule refusal changed`);
  assert(candidates.some((obstacle) => obstacle.id === "swept-contact"), `${label}: swept contact was filtered out`);
  assert(candidates.some((obstacle) => obstacle.id === "fail-closed-rot"), `${label}: malformed obstacle must fail open`);
  assert(candidates.length < obstacles.length, `${label}: far obstacles should be pruned`);
  return { label, retained: candidates.length, total: obstacles.length, state: full.state, refused: signature(full).refused };
}

const rows = [
  equivalent("straight", [{ kind: "straight", length: 1_200 }], 0, 0.5),
  equivalent("left arc", [{ kind: "arc", radius: 500, side: "left", deg: 80 }], 0, 0.5),
  equivalent("right reverse arc", [{ kind: "arc", radius: 500, side: "right", deg: -75 }], 0, 0.5),
  equivalent("multi-step straight/arc/straight", [
    { kind: "straight", length: 800 },
    { kind: "arc", radius: 700, side: "left", deg: 40 },
    { kind: "straight", length: 500 },
  ], 1, 0.5),
];

const bufferObstacle: PathObstacle = { id: "below-sixty", kind: "box", x: [100, 200], y: [300, 310], z: [0, 1000], grade: "exact" };
const bufferPath = { vehicle, start: { x: 0, y: 0, headingDeg: 0 }, segments: [{ kind: "straight", length: 1_000 }] as const };
const fullBuffer = checkSweptPath({ ...bufferPath, obstacles: [bufferObstacle] });
const bufferCandidates = prefilterSweptObstacles(vehicle, bufferPath.start, bufferPath.segments, [bufferObstacle], 60);
const reducedBuffer = checkSweptPath({ ...bufferPath, obstacles: bufferCandidates });
assert(signature(fullBuffer).refused, "fixture must exercise a 60 mm game-rule refusal");
assert.deepEqual(signature(reducedBuffer), signature(fullBuffer), "60 mm refusal changed");

const bounds = sweptPathBounds(vehicle, start, [{ kind: "straight", length: 1_000 }, { kind: "arc", radius: 700, side: "right", deg: 30 }], 60);
assert(bounds, "known straight and arc path should have finite bounds");
const selected = filterObstaclesByBounds([box("inside", start.x, start.y), box("outside", start.x + 1_000_000, start.y)], bounds);
assert.deepEqual(selected.map((obstacle) => obstacle.id), ["inside"]);

const failOpen: PathSegment[] = [{ kind: "clothoid", length: 500, k0: 0, k1: 0, axle: "front" }];
const failOpenInput: PathObstacle[] = [box("one", start.x, start.y), box("two", start.x + 1_000_000, start.y)];
assert.equal(prefilterSweptObstacles(vehicle, start, failOpen, failOpenInput, 60), failOpenInput, "unsupported front-axle clothoid must fail open");

console.log(JSON.stringify({ cases: rows, buffer: { state: fullBuffer.state, refused: signature(fullBuffer).refused, retained: bufferCandidates.length }, bounds }, null, 2));
