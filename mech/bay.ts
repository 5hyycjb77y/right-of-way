import { fourFold } from "../../../moves-answer/packages/bim-lint/src/geometry/chain-templates";
import type { Command } from "../../../moves-answer/packages/bim-kernel/src/index";
import { fourFoldDoor, posedDoorLeaves, doorBlocksBeam, doorSight, type BeamPoint, type DoorRig, type FourFoldConfig } from "./door";
import { transmittance } from "../world";
import type { Match } from "../spine/contract";

/** A pair of offset tracks. Origin is the centre of the opening. Both q's run 0 (shut) to 88.
 * Exchange sides by a half-turn of both world and link coordinates. Angles are unchanged,
 * all XY positions and joint arms change sign. Thus both halves use the same fourFold solver.
 * Each half folds away from the other. Their entire y bands stay on opposite sides of the
 * centreline even with half a leaf thickness on each side. The closed sight lines overlap. */
export function fourLeafBay(config: FourFoldConfig) {
  const leaf = config.leafMm ?? 1066.8, thick = config.thicknessMm ?? 50, e = config.trackOffsetMm ?? 40;
  if (!(e >= 0 && e < leaf)) throw new RangeError("Expected an outward offset track");
  const [x, y] = config.originMm, span = leaf + Math.sqrt(leaf * leaf - e * e);
  const setback = thick / 2 + 5, halfOpening = span - thick / 4;
  const left = fourFoldDoor({ ...config, id: config.id + "-left", originMm: [x - halfOpening, y + setback] });
  const right = fourFoldDoor({ ...config, id: config.id + "-right", originMm: [x + halfOpening, y - setback] });
  const rig = right.rig, template = fourFold({ a: -leaf, b: -leaf, e: -e });
  const [ox, oy] = rig.spec.frame.originMm;
  const commands = right.commands.map((c): Command => {
    if (c.type !== "place_part" || !c.partType) throw new Error("Expected a box leaf");
    return { ...c, position: { x: 2 * ox - c.position.x, y: 2 * oy - c.position.y },
      partType: { ...c.partType,
        geometry: [{ kind: "box", center: [-leaf / 2, 0, (config.heightMm ?? 4267.2) / 2],
          size: [leaf, thick, config.heightMm ?? 4267.2] }],
        symbol: [{ kind: "rect", center: [-leaf / 2, 0], size: [leaf, thick] }] } };
  });
  for (const l of rig.leaves) {
    l.local = { min: { ...l.local.min, x: -leaf }, max: { ...l.local.max, x: 0 } };
  }
  const startAt: NonNullable<DoorRig["startAt"]> = angle => {
    const q = angle * Math.PI / 180, fx = -leaf * Math.cos(q), fy = -leaf * Math.sin(q);
    const slide = Math.sqrt(leaf * leaf - (e + fy) ** 2);
    return { jambLeaf: { x: 0, y: 0, deg: angle }, farLeaf: { x: fx, y: fy,
      deg: Math.atan2(e + fy, slide) * 180 / Math.PI }, carriage: { x: fx - slide, y: -e, deg: 0 } };
  };
  const start = template.start;
  rig.spec = { ...rig.spec, start, drawn: start, chain: template.chain };
  rig.pose = Object.fromEntries(Object.entries(start).map(([id, p]) => [id, {
    x: [p.x, p.x] as const, y: [p.y, p.y] as const, deg: [p.deg, p.deg] as const
  }]));
  return { commands: [...left.commands, ...commands], rigs: [left.rig, { ...rig, startAt }] };
}

/** Clip a resolved beam against the current pose, never against a whole-tick driving envelope. */
export function baySight(m: Match, rigs: readonly DoorRig[], a: BeamPoint, b: BeamPoint): ReturnType<typeof doorSight> {
  const stop = rigs.find(r => r.problem || doorBlocksBeam(a, b, posedDoorLeaves(r)));
  return stop ? doorSight(m, stop, a, b) : { transmittance: transmittance(m.model, a, b) };
}
export function bayTransmission(m: Match, rigs: readonly DoorRig[], a: BeamPoint, b: BeamPoint) {
  return baySight(m, rigs, a, b).transmittance;
}

/** Mesh centre in model mm. One persistent mesh per part, keyed by its actual element id. */
export function bayMeshes(rigs: readonly DoorRig[]) {
  return rigs.flatMap(r => posedDoorLeaves(r).map(({ elementId, local: { min, max }, pose }) => {
    const angle = pose.deg * Math.PI / 180, dx = (min.x + max.x) / 2, dy = (min.y + max.y) / 2;
    return { elementId, angle, length: max.x - min.x, depth: max.y - min.y, height: max.z - min.z,
      x: pose.x + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: pose.y + dx * Math.sin(angle) + dy * Math.cos(angle), z: pose.z + (min.z + max.z) / 2 };
  }));
}
