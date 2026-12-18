import assert from "node:assert/strict";
import { fourLeafBay } from "../mech/bay";
import { staticEnvelope, type DoorRig } from "../mech/door";
import { newMatch } from "../spine/match";
import { roster } from "../spine/bots";
import { BAY_EYE_X_MM, BAY_LEAF_MM, BAY_SWITCH_X_MM, BAY_TRIM_HALF_MM } from "../mech/safety";
import { MACHINE_SPECS, toVehicle } from "../machines/spec";
import { checkSweptPath, type PathObstacle, type Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

const bay = "bay-e-south", origin = [16000, -6000] as const;
const route = { x: origin[0], y: -20000, headingDeg: 90 };
const routeLength = 17000;
const narrowBroom = toVehicle(MACHINE_SPECS.broom!);
const wideBroom = toVehicle(MACHINE_SPECS.broom!, { brush: "wide" });
const rad = Math.PI / 180;

function poseAt(rig: DoorRig, angle: number): Record<string, { x: number; y: number; deg: number }> {
  if (rig.startAt) return { ...rig.startAt(angle) };
  const [a, b] = rig.leaves.map(leaf => leaf.local.max.x - leaf.local.min.x);
  const track = rig.spec.chain.joints.find(joint => joint.id === "track");
  const e = track?.kind === "P" ? track.line.at[1] : 0;
  const t = angle * rad, fx = a! * Math.cos(t), fy = a! * Math.sin(t);
  const dx = b! * b! - (e - fy) ** 2;
  assert(dx >= 0, `${rig.id} has no four-fold pose at ${angle}°`);
  const carriage = fx + Math.sqrt(dx);
  return {
    jambLeaf: { x: 0, y: 0, deg: angle },
    farLeaf: { x: fx, y: fy, deg: Math.atan2(e - fy, carriage - fx) / rad },
    carriage: { x: carriage, y: e, deg: 0 },
  };
}

function candidateLeaves(leafMm: number): PathObstacle[] {
  const { rigs } = fourLeafBay({ id: bay, levelId: "yard", originMm: origin, leafMm });
  return rigs.flatMap(rig => {
    rig.angle = 88;
    rig.pose = Object.fromEntries(Object.entries(poseAt(rig, 88)).map(([id, pose]) => [id,
      { x: [pose.x, pose.x] as const, y: [pose.y, pose.y] as const, deg: [pose.deg, pose.deg] as const }]));
    return staticEnvelope(rig);
  });
}

/** The surveyed door keeps its jamb trim, photo-eyes and switch outside each
 * candidate opening. These are the same dimensions used by world.ts/mech/safety.ts. */
function candidateHardware(leafMm: number): PathObstacle[] {
  const trimHalfMm = 2 * leafMm + 77;
  const portalHalfMm = trimHalfMm + 30;
  const jambs: PathObstacle[] = [-1, 1].map(side => {
    const a = origin[0] + side * portalHalfMm, b = origin[0] + side * 4000;
    return { kind: "box", id: `bay-fit:jamb:${side}`, x: [Math.min(a, b), Math.max(a, b)],
      y: [origin[1] - 60, origin[1] + 60], z: [0, 4500], grade: "exact" };
  });
  const trims: PathObstacle[] = [-1, 1].map(side => {
    const x = origin[0] + side * trimHalfMm;
    return { kind: "box", id: `bay-fit:trim:${side}`, x: [x - 31, x + 31], y: [origin[1] - 60, origin[1] + 60],
      z: [0, 4500], grade: "exact" };
  });
  const eyes: PathObstacle[] = [-1450, 0, 1450].flatMap(y => [150, 1200].flatMap(z => [-1, 1].map(side => {
    const x = origin[0] + side * trimHalfMm, ey = origin[1] + y;
    return { kind: "box", id: `bay-fit:eye:${y}:${z}:${side}`, x: [x - 12, x + 12], y: [ey - 12, ey + 12],
      z: [z - 12, z + 12], grade: "exact" };
  })));
  const switchX = origin[0] + trimHalfMm + 49, switchY = origin[1] - 80;
  const switches: PathObstacle[] = [{ kind: "box", id: "bay-fit:switch", x: [switchX - 16, switchX + 16],
    y: [switchY - 17.5, switchY + 17.5], z: [1360, 1440], grade: "exact" }];
  return [...jambs, ...trims, ...eyes, ...switches];
}

async function main() {
  assert.equal(BAY_TRIM_HALF_MM, 2 * BAY_LEAF_MM + 77, "as-built jamb trim follows the bay-leaf design");
  assert.equal(BAY_EYE_X_MM, BAY_TRIM_HALF_MM, "as-built photo-eyes stay aligned to the jambs");
  assert.equal(BAY_SWITCH_X_MM, BAY_TRIM_HALF_MM + 49, "as-built switch stays beyond the jamb");
  const rostered = roster();
  const crews = [0, 1].map(team => ({ ...rostered.find(c => c.team === team)!, human: true }));
  const game = await newMatch(8716, crews);
  try {
    const c = game.m.crews[0]!;
    for (const other of game.m.crews) other.pose = { x: other.team ? 35000 : -35000, y: 25000, z: 0, h: 0, level: "yard" };
    c.pose = { x: origin[0], y: route.y, z: 0, h: 90, level: "yard" };
    const trimPrefix = `trim-${origin[0]}-${origin[1]}-`, jambPrefix = `jamb-${origin[0]}-`;
    const isBayJamb = (id: string) => {
      const physicalId = id.split("#")[0]!;
      return physicalId.startsWith(jambPrefix) && physicalId.endsWith(`-${origin[1]}`);
    };
    const fixed = game.obstaclesFor(c).filter(obstacle => !obstacle.id.includes(bay) &&
      !obstacle.id.startsWith(trimPrefix) && !isBayJamb(obstacle.id));
    const measured = (leafMm: number, vehicle: Vehicle) => {
      const leaves = candidateLeaves(leafMm);
      const hardware = candidateHardware(leafMm);
      const obstacles = [...fixed, ...leaves, ...hardware].map(obstacle => ({ ...obstacle, clearance: Math.max(obstacle.clearance ?? 0, 60) }));
      const result = checkSweptPath({ vehicle, start: route, segments: [{ kind: "straight", length: routeLength }], obstacles });
      const relevant = result.clearance.filter(entry => entry.obstacle.includes(bay) || entry.obstacle.startsWith("bay-fit:"));
      const margin = relevant.length ? Math.min(...relevant.map(entry => entry.lower)) : null;
      return { state: result.state, margin, safe: result.state === "clear" && margin !== null && margin >= 60,
        firstContact: result.firstContact?.obstacle ?? null };
    };
    const sweep = (name: string, vehicle: Vehicle, widthMm: number) => {
      const asBuilt = measured(BAY_LEAF_MM, vehicle);
      const lowLeafMm = 1000, highLeafMm = 1800;
      assert.equal(measured(lowLeafMm, vehicle).safe, false, `${name}: 1,000 mm leaves are too narrow`);
      assert.equal(measured(highLeafMm, vehicle).safe, true,
        `${name}: ${highLeafMm} mm leaves provide a clear route; ${JSON.stringify(measured(highLeafMm, vehicle))}`);
      let low = lowLeafMm, high = highLeafMm;
      while (high - low > 1) {
        const middle = Math.floor((low + high) / 2);
        if (measured(middle, vehicle).safe) high = middle;
        else low = middle;
      }
      const scan = Array.from({ length: high - lowLeafMm + 1 }, (_, i) => lowLeafMm + i)
        .map(leafMm => ({ leafMm, ...measured(leafMm, vehicle) }));
      const firstSafe = scan.find(row => row.safe);
      assert.ok(firstSafe, `${name}: no candidate opening supports the sourced ${widthMm} mm working width`);
      assert.equal(firstSafe.leafMm, high, `${name}: integer-millimetre scan agrees with monotone search`);
      assert.equal(measured(high - 1, vehicle).safe, false, `${name}: one millimetre less leaf does not meet 60 mm clearance`);
      return { widthMm, asBuiltLeafMm: BAY_LEAF_MM, asBuilt, minimumLeafMm: firstSafe.leafMm,
        measuredMarginMm: firstSafe.margin, precedingLeafMm: scan.find(row => row.leafMm === firstSafe.leafMm - 1) };
    };

    const narrow = sweep("4,200 mm broom setting", narrowBroom, 4200);
    const wide = sweep("5,800 mm broom setting", wideBroom, 5800);
    assert.equal(narrow.asBuilt.state, "clear", "the as-built bay admits the sourced 4,200 mm brush with its measured margin");
    assert(narrow.asBuilt.margin !== null && narrow.asBuilt.margin >= 60,
      "the as-built 4,200 mm broom route meets the 60 mm game clearance");
    assert.equal(wide.asBuilt.state, "blocked", "the as-built jamb and photo-eyes bar the 5,800 mm brush");
    assert.equal(wide.asBuilt.safe, false, "the current four-fold bay routes the broom with its brush retracted");
    assert(wide.minimumLeafMm > narrow.minimumLeafMm,
      "opening the bay for the widest broom setting is a route change, not a machine-size reduction");
    console.log(JSON.stringify({ route: { bay, start: route, lengthMm: routeLength },
      currentLeafMm: BAY_LEAF_MM, role: "broom enters the apron only with its 4,200 mm brush; 5,800 mm operation needs a widened bay",
      narrow, wide }));
  } finally { game.close(); }
}

main().catch(error => { console.error(error); process.exit(1); });
