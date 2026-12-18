import { partDefinition, type Command, type ModelState } from "../../../../moves-answer/packages/bim-kernel/src/index";
import { rayIntersectsAabb } from "../../../../moves-answer/packages/bim-kernel/src/spatial-occlusion";
import { checkChainMoveCached, recheckObstacles, type ChainMove, type ChainMoveCache, type ChainMoveRun, type HeldBody } from "../../../../moves-answer/packages/bim-lint/src/move-chain";
import { fourFold } from "../../../../moves-answer/packages/bim-lint/src/geometry/chain-templates";
import { certifyChain, type ChainProof, type ChainSegment, type Pose as LinkPose } from "../../../../moves-answer/packages/bim-lint/src/geometry/chain";
import { aabbOfPoints, prismConvex, type Convex, type P3 } from "../../../../moves-answer/packages/bim-lint/src/geometry/convex";
import { chainMoveScene, type MoveLink } from "../../../../moves-answer/packages/bim-lint/src/moves";
import type { PathObstacle, PathResult } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type { Call, CrewState, LogEntry, Match, Mechanic } from "../spine/contract";
import { transmittance } from "../world";
import { posedVehicle } from "./bodies";
import { isGroundSupport, surfaceDisjoint } from "./toys/parts";

const RAD = Math.PI / 180;
const STOP_MARGIN = 60;
const CHECK_REF = "bim-lint/src/move-chain.ts:325";
const RAY_REF = "bim-kernel/src/spatial-occlusion.ts:235";
type I = readonly [number, number];
export interface Aabb3 { readonly min: P3; readonly max: P3 }
export interface LeafGeometry {
  readonly elementId: string;
  readonly linkId: "jambLeaf" | "farLeaf";
  local: Aabb3;
  /** Model placement base, in world mm. */
  base: { readonly x: number; readonly y: number; readonly z: number };
}
export interface DoorRig {
  readonly id: string;
  spec: ChainMove;
  readonly startAt?: (angle: number) => Readonly<Record<string, LinkPose>>;
  readonly links: readonly MoveLink[];
  readonly leaves: LeafGeometry[];
  sweepBound: Aabb3;
  angle: number;
  target: number;
  cache?: ChainMoveCache;
  lastRun?: ChainMoveRun;
  /** Last exact-angle pose enclosure returned by the checker, keyed by chain link. */
  pose: Readonly<Record<string, { readonly x: I; readonly y: I; readonly deg: I }>>;
  lastEnvelope: readonly PathObstacle[];
  stoppedBy?: { readonly name: string; readonly tick: number; readonly elementId: string };
  problem?: string;
  unresolved?: Call;
}

export interface FourFoldConfig {
  readonly id: string;
  readonly levelId: string;
  readonly originMm: readonly [number, number];
  readonly leafMm?: number;
  readonly thicknessMm?: number;
  readonly heightMm?: number;
  readonly trackOffsetMm?: number;
  readonly levelElevationMm?: number;
}

/** Author actual model parts at the chain template's closed pose. Caller applies commands through Spine.apply. */
export function fourFoldDoor(config: FourFoldConfig): { readonly commands: readonly Command[]; readonly rig: DoorRig } {
  const leaf = config.leafMm ?? 1066.8, thick = config.thicknessMm ?? 50, height = config.heightMm ?? 4267.2, track = config.trackOffsetMm ?? 40;
  if (!(leaf > 0 && thick > 0 && height > 0 && Math.abs(track) < leaf)) throw new RangeError("Invalid four-fold door dimensions");
  const template = fourFold({ a: leaf, b: leaf, e: track });
  const prefix = config.id.replace(/[^a-zA-Z0-9_-]/g, "-");
  const jambId = prefix + "-jamb-leaf", farId = prefix + "-far-leaf";
  const typeFor = (id: string) => partDefinition("Synthetic four-fold door", {
    typeName: id, category: "generic", typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
    geometry: [{ kind: "box", center: [leaf / 2, 0, height / 2], size: [leaf, thick, height] }],
    symbol: [{ kind: "rect", center: [leaf / 2, 0], size: [leaf, thick] }],
    tagFields: ["mark"], source: { kind: "builtin", libraryVersion: "right-of-way-fold-door-1" },
  });
  const pose = template.start;
  const placement = (link: "jambLeaf" | "farLeaf", partId: string, typeId: string): Command[] => {
    const p = pose[link]!;
    const [ox, oy] = config.originMm;
    return [
      { type: "place_part", partId, typeId, partType: typeFor(partId), levelId: config.levelId,
        position: { x: ox + p.x, y: oy + p.y }, rotationDeg: p.deg, mark: partId },
    ];
  };
  const commands = [
    ...placement("jambLeaf", jambId, jambId + "-type"),
    ...placement("farLeaf", farId, farId + "-type"),
  ];
  const floor = config.levelElevationMm ?? 0;
  const bounds: Aabb3 = {
    min: { x: config.originMm[0] - 2 * leaf - Math.abs(track) - thick, y: config.originMm[1] - 2 * leaf - Math.abs(track) - thick, z: floor },
    max: { x: config.originMm[0] + 2 * leaf + Math.abs(track) + thick, y: config.originMm[1] + 2 * leaf + Math.abs(track) + thick, z: floor + height },
  };
  const spec: ChainMove = {
    kind: "chain", chain: template.chain,
    frame: { originMm: [config.originMm[0], config.originMm[1], floor], plane: "xy" },
    links: { jambLeaf: jambId, farLeaf: farId }, from: 0, to: 0, start: template.start, drawn: template.start,
  };
  const leaves: LeafGeometry[] = [
    { elementId: jambId, linkId: "jambLeaf", local: { min: { x: 0, y: -thick / 2, z: 0 }, max: { x: leaf, y: thick / 2, z: height } }, base: { x: config.originMm[0], y: config.originMm[1], z: floor } },
    { elementId: farId, linkId: "farLeaf", local: { min: { x: 0, y: -thick / 2, z: 0 }, max: { x: leaf, y: thick / 2, z: height } }, base: { x: config.originMm[0], y: config.originMm[1], z: floor } },
  ];
  return { commands, rig: { id: config.id, spec, links: [], leaves, sweepBound: bounds, angle: 0, target: 0, pose: intervalPose(template.start), lastEnvelope: [] } };
}

function intervalPose(p: Readonly<Record<string, LinkPose>>): Record<string, { x: I; y: I; deg: I }> {
  return Object.fromEntries(Object.entries(p).map(([id, q]) => [id, { x: [q.x, q.x] as I, y: [q.y, q.y] as I, deg: [q.deg, q.deg] as I }]));
}

function overlaps(a: Aabb3, b: Aabb3): boolean {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
}
function grow(a: Aabb3, pad: number): Aabb3 {
  return { min: { x: a.min.x - pad, y: a.min.y - pad, z: a.min.z - pad }, max: { x: a.max.x + pad, y: a.max.y + pad, z: a.max.z + pad } };
}

/** Project the Moves reader's own bounds once per immutable model, keeping all unknowns.
 * Only a simple hosted window can follow its disjoint host out of this yard scene.
 * The motion checker derives the leaf solids from the actual parts. The template needs
 * only its joint arms. Optional link.corners are for diagnostic boxes, never collision. */
export function doorLocalScene(model: ModelState, rig: DoorRig, padMm = 3000): ModelState {
  const bounds = grow(rig.sweepBound, padMm);
  const ids = rig.leaves.map(l => l.elementId);
  const { obstacleBodies } = chainMoveScene(model, { partId: ids[0]! }, rig.links, ids);
  const excluded = new Set<string>();
  for (const [id, body] of obstacleBodies) {
    const element = model.elements[id];
    if(String(element?.kind)==="civil.grading_surface"){
      if(surfaceDisjoint(model,id,[bounds.min.x,bounds.min.y,bounds.min.z],[bounds.max.x,bounds.max.y,bounds.max.z]))excluded.add(id);
      continue;
    }
    if(isGroundSupport(model,id)){excluded.add(id);continue;}
    if (element?.kind !== "wall" && element?.kind !== "part") continue;
    if (body.grade !== "exact" && body.grade !== "outer") continue;
    if (body.pieces.length && body.pieces.every(piece => !overlaps(bounds, aabbOfPoints(piece.points)))) excluded.add(id);
  }
  for (const el of Object.values(model.elements)) {
    if (el.kind === "opening" && el.openingType === "window" && excluded.has(el.hostId) &&
        model.elements[el.hostId]?.kind === "wall") excluded.add(el.id);
  }
  const elements = Object.fromEntries(Object.entries(model.elements).filter(([id]) => !excluded.has(id)));
  const connections = model.connections.filter(c => !excluded.has(c.a.elementId) && !excluded.has(c.b.elementId));
  return { ...model, elements, connections };
}

/** Exact world prisms for every machine, including its whole layer set and current pose. */
export function heldMachines(crews: readonly CrewState[]): HeldBody[] {
  return crews.map(c => {
    const rad = c.pose.h * RAD, cs = Math.cos(rad), sn = Math.sin(rad);
    const pieces: { convex: Convex; pad: number }[] = posedVehicle(c).layers.map(l => {
      const outline = [
        [l.x[0], l.y[0]], [l.x[1], l.y[0]], [l.x[1], l.y[1]], [l.x[0], l.y[1]],
      ].map(([x, y]) => ({ x: c.pose.x + x! * cs - y! * sn, y: c.pose.y + x! * sn + y! * cs }));
      return { convex: prismConvex(outline, l.z[0], l.z[1]), pad: 0 };
    });
    return { id: c.id, grade: c.obstacleGrade ?? "exact", pieces };
  });
}

/** A cheap fail-closed broad-phase test for crews against the complete door sweep. */
function crewMayEnterSweep(c: CrewState, rig: DoorRig): boolean {
  try {
    const vehicle = posedVehicle(c), rad = c.pose.h * RAD, cs = Math.cos(rad), sn = Math.sin(rad);
    if (![c.pose.x, c.pose.y, rad, cs, sn].every(Number.isFinite)) return true;
    const bounds = rig.sweepBound;
    for (const layer of vehicle.layers) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const x of layer.x) for (const y of layer.y) {
        const px = c.pose.x + x * cs - y * sn, py = c.pose.y + x * sn + y * cs;
        if (!Number.isFinite(px) || !Number.isFinite(py)) return true;
        minX = Math.min(minX, px); maxX = Math.max(maxX, px);
        minY = Math.min(minY, py); maxY = Math.max(maxY, py);
      }
      if (minX <= bounds.max.x + STOP_MARGIN && maxX >= bounds.min.x - STOP_MARGIN &&
          minY <= bounds.max.y + STOP_MARGIN && maxY >= bounds.min.y - STOP_MARGIN) return true;
    }
    return false;
  } catch {
    // Preserve the exact checker path for malformed or unavailable machine geometry.
    return true;
  }
}

function mid(x: I): number { return (x[0] + x[1]) / 2; }
function endpointPose(rig: DoorRig, proof: ChainProof): Record<string, { x: I; y: I; deg: I }> | null {
  const seg = proof.segments.at(-1);
  if (!seg) return null;
  const result: Record<string, { x: I; y: I; deg: I }> = {};
  const moving = rig.spec.chain.links.map(l => l.id).filter(id => id !== rig.spec.chain.ground);
  moving.forEach((id, i) => {
    const x = seg.end[3 * i], y = seg.end[3 * i + 1], phi = seg.end[3 * i + 2];
    if (x && y && phi) result[id] = { x, y, deg: [phi[0] / RAD, phi[1] / RAD] };
  });
  return Object.keys(result).length ? result : null;
}

/** Convert each checked leaf endpoint pose into a conservative turned rectangle for swept-path. */
function envelopes(rig: DoorRig, segs: readonly ChainSegment[]): PathObstacle[] {
  const out: PathObstacle[] = [];
  for (const [si, seg] of segs.entries()) for (const leaf of rig.leaves) {
    const p = seg.poses[leaf.linkId];
    if (!p) continue;
    const x = leaf.local, lx = x.max.x - x.min.x, ly = x.max.y - x.min.y;
    const cxLocal = (x.min.x + x.max.x) / 2, cyLocal = (x.min.y + x.max.y) / 2;
    const angle = mid(p.deg) * RAD;
    const px = mid(p.x), py = mid(p.y);
    const cx = rig.spec.frame.originMm[0] + px + cxLocal * Math.cos(angle) - cyLocal * Math.sin(angle);
    const cy = rig.spec.frame.originMm[1] + py + cxLocal * Math.sin(angle) + cyLocal * Math.cos(angle);
    const reach = Math.hypot(Math.max(Math.abs(x.min.x), Math.abs(x.max.x)), Math.max(Math.abs(x.min.y), Math.abs(x.max.y)));
    const stray = Math.hypot((p.x[1] - p.x[0]) / 2, (p.y[1] - p.y[0]) / 2) + reach * Math.abs(p.deg[1] - p.deg[0]) * RAD / 2 + 1e-6;
    out.push({
      id: `door:${rig.id}:${leaf.elementId}:${si}`, kind: "box",
      x: [cx - lx / 2 - stray, cx + lx / 2 + stray], y: [cy - ly / 2 - stray, cy + ly / 2 + stray],
      z: [leaf.base.z + x.min.z, leaf.base.z + x.max.z], rotDeg: mid(p.deg), grade: "outer",
    });
  }
  return out;
}

function numberDimension(x: unknown): number | null {
  return typeof x === "number" && Number.isFinite(x) ? x : null;
}

function geometryFor(m: ModelState, partId: string): Aabb3 | null {
  const part = m.elements[partId], type = part?.kind === "part" ? m.elements[part.typeId] : undefined;
  if (part?.kind !== "part" || type?.kind !== "part_type" || part.mount || type.definition.geometry.length !== 1) return null;
  const g = type.definition.geometry[0];
  if (g?.kind !== "box") return null;
  const center = g.center.map(numberDimension), size = g.size.map(numberDimension);
  if (center.some(v => v === null) || size.some(v => v === null)) return null;
  const [cx, cy, cz] = center as [number, number, number], [sx, sy, sz] = size as [number, number, number];
  return { min: { x: cx - sx / 2, y: cy - sy / 2, z: cz - sz / 2 }, max: { x: cx + sx / 2, y: cy + sy / 2, z: cz + sz / 2 } };
}

/** Re-read geometry and level from the current model so rendering and proof inputs stay model-backed. */
function refreshLeafGeometry(m: ModelState, rig: DoorRig): boolean {
  let floor: number | null = null;
  for (const leaf of rig.leaves) {
    const part = m.elements[leaf.elementId];
    if (part?.kind !== "part") return false;
    const local = geometryFor(m, leaf.elementId), level = m.elements[part.levelId];
    if (!local || level?.kind !== "level") return false;
    // A resize needs new joint arms and a new separation proof for the other half.
    for (const axis of ["x", "y", "z"] as const)
      if (local.min[axis] !== leaf.local.min[axis] || local.max[axis] !== leaf.local.max[axis]) return false;
    const drawn = rig.spec.drawn?.[leaf.linkId] ?? rig.spec.start[leaf.linkId];
    if (!drawn || Math.hypot(part.position.x - rig.spec.frame.originMm[0] - drawn.x,
      part.position.y - rig.spec.frame.originMm[1] - drawn.y) > 0.01 || Math.abs(part.rotationDeg - drawn.deg) > 0.01) return false;
    if (floor !== null && floor !== level.elevationMm + part.offsetMm) return false;
    floor = level.elevationMm + part.offsetMm;
    leaf.local = local;
    leaf.base = { x: rig.spec.frame.originMm[0], y: rig.spec.frame.originMm[1], z: floor };
  }
  if (floor === null) return false;
  rig.spec = { ...rig.spec, frame: { ...rig.spec.frame,
    originMm: [rig.spec.frame.originMm[0], rig.spec.frame.originMm[1], floor] } };
  const a = rig.leaves[0]!.local, b = rig.leaves[1]!.local, track = rig.spec.chain.joints.find(j => j.id === "track");
  const extent = (a.max.x - a.min.x) + (b.max.x - b.min.x) + (track?.kind === "P" ? Math.abs(track.line.at[1]) : 0) +
    Math.max(a.max.y - a.min.y, b.max.y - b.min.y);
  rig.sweepBound = { min: { x: rig.spec.frame.originMm[0] - extent, y: rig.spec.frame.originMm[1] - extent, z: floor },
    max: { x: rig.spec.frame.originMm[0] + extent, y: rig.spec.frame.originMm[1] + extent, z: floor + Math.max(a.max.z - a.min.z, b.max.z - b.min.z) } };
  return true;
}

function worldPose(rig: DoorRig, leaf: LeafGeometry) {
  const p = rig.pose[leaf.linkId];
  if (!p) return null;
  const x = mid(p.x);
  const y = mid(p.y);
  const uncertainty = Math.hypot((p.x[1] - p.x[0]) / 2, (p.y[1] - p.y[0]) / 2) +
    Math.hypot(Math.max(Math.abs(leaf.local.min.x), Math.abs(leaf.local.max.x)),
      Math.max(Math.abs(leaf.local.min.y), Math.abs(leaf.local.max.y))) * (p.deg[1] - p.deg[0]) * RAD / 2 + 1e-6;
  return { x: rig.spec.frame.originMm[0] + x, y: rig.spec.frame.originMm[1] + y, z: leaf.base.z, deg: mid(p.deg), uncertainty };
}

export interface PosedDoorLeaf extends LeafGeometry {
  readonly pose: { readonly x: number; readonly y: number; readonly z: number; readonly deg: number; readonly uncertaintyMm: number };
  readonly basis: "certified";
}
/** Renderer consumes the endpoint enclosure that the movement checker certified. */
export function posedDoorLeaves(rig: DoorRig): PosedDoorLeaf[] {
  if (rig.problem) return [];
  return rig.leaves.flatMap(leaf => {
    const p = worldPose(rig, leaf);
    return p ? [{ ...leaf, pose: { ...p, uncertaintyMm: p.uncertainty }, basis: "certified" as const }] : [];
  });
}

/** The ray uses the same endpoint midpoint as the renderer. Only driving uses widened bounds. */
export interface BeamPoint { readonly x: number; readonly y: number; readonly z: number }
export function doorBlocksBeam(a: BeamPoint, b: BeamPoint, leaves: readonly PosedDoorLeaf[]): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  return leaves.some(leaf => {
    const p = leaf.pose, r = -p.deg * RAD, c = Math.cos(r), s = Math.sin(r);
    const ax = (a.x - p.x) * c - (a.y - p.y) * s, ay = (a.x - p.x) * s + (a.y - p.y) * c;
    const rx = dx * c - dy * s, ry = dx * s + dy * c;
    const x = leaf.local, z0 = leaf.base.z;
    return rayIntersectsAabb(x.min.x, x.max.x, x.min.y, x.max.y,
      z0 + x.min.z, z0 + x.max.z, ax, ay, a.z, rx, ry, dz);
  });
}

/** Keep glazing/walls from the model reader, and add the door leaves that occlusion does not read. */
export function doorTransmittance(m: Match, rig: DoorRig, a: BeamPoint, b: BeamPoint): number {
  return doorSight(m, rig, a, b).transmittance;
}
export function doorSight(m: Match, rig: DoorRig, a: BeamPoint, b: BeamPoint): { readonly transmittance: number; readonly call?: Call } {
  if (rig.problem) return { transmittance: 0, call: { basis: "game-rule", text: "Beam withheld · door pose not proven", detail: rig.problem } };
  const leaf = posedDoorLeaves(rig).find(part => doorBlocksBeam(a, b, [part]));
  if (leaf) return { transmittance: 0, call: { basis: "certified", text: "survey beam stopped by a door leaf", ref: RAY_REF, detail: { door: rig.id, elementId: leaf.elementId, pose: leaf.pose } } };
  return { transmittance: transmittance(m.model, a, b) };
}

/** Feed only refused machine steps here. No survey tag, score or certified contact follows from an outer bound. */
export function heldAtDoor(result: PathResult): Call | undefined {
  const witness = result.state === "clear"
    ? result.clearance.filter(r => r.lower < STOP_MARGIN).sort((a, b) => a.lower - b.lower)[0]
    : result.firstContact ?? result.touchPossible.slice().sort((a, b) => a.from - b.from)[0];
  if (!witness?.obstacle.startsWith("door:")) return;
  return { basis: "game-rule", text: result.state === "not-proven" ? "Held at the door · passage not proven" : "Held at the door",
    detail: { state: result.state, witness } };
}

export interface DoorMechanicOptions {
  readonly rigs: readonly DoorRig[];
  readonly stepDegrees?: number;
  readonly localPadMm?: number;
  readonly holdTicks?: number;
  /** Warm every legal step on immutable geometry when a model snapshot is installed. */
  readonly prewarmSteps?: boolean;
}

export interface DoorWarmupStats {
  readonly modelInvalidations: number;
  readonly warmups: number;
  readonly warmedSteps: number;
  readonly staticCacheHits: number;
  readonly liveRechecks: number;
  readonly uncachedChecks: number;
}
interface MutableDoorWarmupStats { modelInvalidations: number; warmups: number; warmedSteps: number; staticCacheHits: number; liveRechecks: number; uncachedChecks: number }
interface WarmStepSet { readonly source: ModelState; readonly scene: ModelState; readonly steps: ReadonlyMap<string, ChainMoveRun> }
const warmedByRig = new WeakMap<DoorRig, WarmStepSet>();
const warmupStats = new WeakMap<DoorRig, MutableDoorWarmupStats>();
const MOVE_EPS = 1e-10, MAX_WARM_STEPS = 512;
const angleKey = (x: number) => Object.is(x, -0) ? "-0" : x.toString();
const moveKey = (from: number, to: number) => `${angleKey(from)}>${angleKey(to)}`;

/** Read-only counters used by the focused bay cache check and the live timing report. */
export function doorWarmupStats(rig: DoorRig): DoorWarmupStats {
  const stats = warmupStats.get(rig) ?? { modelInvalidations: 0, warmups: 0, warmedSteps: 0, staticCacheHits: 0, liveRechecks: 0, uncachedChecks: 0 };
  return { ...stats };
}

/** Doors move against the machines' start poses first; machine moves then see the full certified leaf sweep.
 * This tick ordering is the soundness argument for the two individually checked moves. */
export function bayDoor(options: DoorMechanicOptions): Mechanic {
  const step = options.stepDegrees ?? 0.5, localPad = options.localPadMm ?? 3000, holdTicks = options.holdTicks ?? 30;
  if (!(step > 0 && Number.isFinite(step) && localPad >= 0)) throw new RangeError("Invalid door step or margin");
  const scenes = new WeakMap<DoorRig, { source: ModelState; local: ModelState }>();
  // Reuse an actual refusal only for identical stationary inputs. A change to the world,
  // any machine layer/pose, the driver or its target requires a new checker answer.
  const stops = new WeakMap<DoorRig, { scene: ModelState; key: string; angle: number; target: number }>();
  for (const rig of options.rigs) warmupStats.set(rig, { modelInvalidations: 0, warmups: 0, warmedSteps: 0,
    staticCacheHits: 0, liveRechecks: 0, uncachedChecks: 0 });
  function warmSteps(source: ModelState, scene: ModelState, rig: DoorRig) {
    const prior = warmedByRig.get(rig), stats = warmupStats.get(rig)!;
    if (prior && prior.source !== source) stats.modelInvalidations++;
    const runs = new Map<string, ChainMoveRun>();
    if (options.prewarmSteps) {
      const edges: { from: number; to: number }[] = [];
      const estimatedEdges = Math.ceil(88 / step);
      if (Number.isFinite(estimatedEdges) && estimatedEdges * 2 + 2 <= MAX_WARM_STEPS) {
        let withinLimit = true;
        for (const target of [88, 0]) {
          let from = target === 88 ? 0 : 88;
          while (Math.abs(target - from) > MOVE_EPS) {
            if (edges.length === MAX_WARM_STEPS) { withinLimit = false; break; }
            const to = from + Math.sign(target - from) * Math.min(step, Math.abs(target - from));
            edges.push({ from, to });
            from = to;
          }
          if (!withinLimit) break;
        }
        // Tiny custom increments stay on the exact, cold path rather than consuming unbounded setup work.
        if (withinLimit) for (const edge of edges) {
          const spec: ChainMove = { ...rig.spec, from: edge.from, to: edge.to, start: poseGuessForAngle(rig, edge.from) };
          try { runs.set(moveKey(edge.from, edge.to), checkChainMoveCached(scene, spec, rig.links)); }
          catch { /* The equivalent runtime query remains available as the fail-closed fallback. */ }
        }
      }
    }
    stats.warmups++;
    stats.warmedSteps = runs.size;
    warmedByRig.set(rig, { source, scene, steps: runs });
  }
  function refresh(source: ModelState, rig: DoorRig) {
    const old = scenes.get(rig);
    if (old?.source === source) return old.local;
    if (old) warmupStats.get(rig)!.modelInvalidations++;
    warmedByRig.delete(rig);
    warmupStats.get(rig)!.warmedSteps = 0;
    rig.cache = undefined;
    rig.lastRun = undefined;
    stops.delete(rig);
    if (!refreshLeafGeometry(source, rig)) {
      rig.problem = "leaf geometry or its model pose could not be read";
      scenes.delete(rig);
      return;
    }
    rig.problem = undefined;
    const local = doorLocalScene(source, rig, localPad);
    scenes.set(rig, { source, local });
    warmSteps(source, local, rig);
    return local;
  }
  return {
    id: "#11 bay-door",
    onModelChange(m) { for (const rig of options.rigs) refresh(m.model, rig); },
    preStep(m) {
      const logs: LogEntry[] = [];
      for (const rig of options.rigs) {
        const scene = refresh(m.model, rig);
        if (!scene) {
          rig.lastEnvelope = [{
            id: `door:${rig.id}:unresolved-model-bound`, kind: "box",
            x: [rig.sweepBound.min.x, rig.sweepBound.max.x], y: [rig.sweepBound.min.y, rig.sweepBound.max.y],
            z: [rig.sweepBound.min.z, rig.sweepBound.max.z], grade: "outer",
          }];
          rig.stoppedBy = undefined;
          continue;
        }
        rig.unresolved = undefined;
        const jamb = rig.leaves.find(l => l.linkId === "jambLeaf");
        const commanded = jamb && m.mech.get(jamb.elementId);
        if (commanded?.kind === "fold-door") rig.target = commanded.target;
        if (!(rig.target >= 0 && rig.target <= 88)) {
          rig.target = rig.angle;
          logs.push({ tick: m.tick, call: { basis: "game-rule", text: "Door command outside its travel" } });
        }
        const delta = Math.sign(rig.target - rig.angle) * Math.min(step, Math.abs(rig.target - rig.angle));
        const next = rig.angle + delta;
        rig.lastEnvelope = staticEnvelope(rig);
        if (!delta) {
          stops.delete(rig);
          updateDoorMechState(m, rig, logs);
          continue;
        }
        const oldStop = stops.get(rig);
        const key = () => JSON.stringify(m.crews.map(c => [c.id, c.pose, posedVehicle(c).layers]));
        if (rig.stoppedBy && oldStop?.scene === scene && oldStop.angle === rig.angle &&
            oldStop.target === rig.target && oldStop.key === key()) {
          rig.stoppedBy = { ...rig.stoppedBy, tick: m.tick };
          continue;
        }
        stops.delete(rig);
        const spec: ChainMove = { ...rig.spec, from: rig.angle, to: next, start: poseGuessForAngle(rig, rig.angle) };
        const relevantCrews = m.crews.filter(c => crewMayEnterSweep(c, rig));
        const held = relevantCrews.length ? heldMachines(relevantCrews) : [];
        const warm = warmedByRig.get(rig);
        const staticStep = warm?.source === m.model && warm.scene === scene ? warm.steps.get(moveKey(spec.from, spec.to)) : undefined;
        const stats = warmupStats.get(rig)!;
        const result = staticStep
          ? relevantCrews.length
            ? (stats.liveRechecks++, recheckObstacles(staticStep.cache, scene, spec, rig.links, { held }))
            : (stats.staticCacheHits++, staticStep)
          : (stats.uncachedChecks++, checkChainMoveCached(scene, spec, rig.links, { held }));
        rig.lastRun = result;
        rig.cache = result.cache;
        const verdict = result.answer;
        let stopAt = next, poseProof = result.cache.proof;
        let stopped: { name: string; elementId: string } | undefined;
        let call: Call | undefined;
        if (verdict.state === "blocked" && verdict.firstContact) {
          stopAt = rig.angle + Math.sign(delta) * verdict.prefix.travel;
          const contact = verdict.firstContact;
          const blocker = m.crews.find(c => c.id === contact.obstacleId);
          stopped = { name: blocker?.def.name ?? contact.obstacleId, elementId: contact.obstacleId };
          call = { basis: "certified", text: `door stopped by ${stopped.name}`, ref: CHECK_REF, detail: { door: rig.id, contact, from: rig.angle, target: next, stoppedAt: stopAt } };
        } else if (verdict.state !== "clear") {
          stopAt = rig.angle + Math.sign(delta) * verdict.prefix.travel;
          call = { basis: "certified", text: "door stopped because the next pose is not proven", ref: CHECK_REF,
            detail: { door: rig.id, from: rig.angle, target: next, stoppedAt: stopAt, unresolved: verdict.unresolvedEvidence } };
          rig.unresolved = call;
        }
        if (Math.abs(stopAt - rig.angle) > 1e-10 && Math.abs(stopAt - next) > 1e-10) {
          // The original scan certifies the open prefix. Its limit is excluded. Cover that
          // limit with an overlapping short, closed tail on the same fourFold branch, then
          // enclose the accepted travel for the drive lane. Re-scanning the entire prefix
          // against the same bodies repeats the expensive contact subdivision.
          const from = stopAt - Math.sign(delta) * Math.min(Math.abs(stopAt - rig.angle), 1 / 8192);
          const tail: ChainMove = { ...rig.spec, from, to: stopAt, start: poseGuessForAngle(rig, from) };
          const safe = checkChainMoveCached(scene, tail, rig.links, { held });
          const prefix = certifyChain(spec.chain, { from: spec.from, to: stopAt, start: spec.start });
          if (safe.answer.state === "clear" && prefix.state === "certified") poseProof = prefix;
          else stopAt = rig.angle;
        }
        if (Math.abs(stopAt - rig.angle) < 1e-10) {
          rig.lastEnvelope = staticEnvelope(rig);
        } else {
          rig.angle = stopAt;
          const endpoint = endpointPose(rig, poseProof);
          if (!endpoint) {
            // No endpoint enclosure means no movement is published as a referee result.
            rig.angle = spec.from;
            rig.lastEnvelope = staticEnvelope(rig);
          } else {
            rig.pose = endpoint;
            rig.lastEnvelope = envelopes(rig, poseProof.segments);
            if (!rig.lastEnvelope.length) rig.lastEnvelope = staticEnvelope(rig);
          }
        }
        if (stopped) {
          rig.stoppedBy = { ...stopped, tick: m.tick };
          stops.set(rig, { scene, key: key(), angle: rig.angle, target: rig.target });
        } else rig.stoppedBy = undefined;
        if (call) logs.push({ tick: m.tick, call });
        updateDoorMechState(m, rig, logs);
      }
      return logs;
    },
    obstaclesFor(_m, _crew) {
      return options.rigs.flatMap(r => r.lastEnvelope);
    },
    hud(m, _crew) {
      return options.rigs.flatMap(r => r.problem
        ? [{ basis: "game-rule" as const, text: `Door stopped: ${r.problem}`, detail: { door: r.id } }]
        : r.unresolved ? [r.unresolved] : r.stoppedBy && m.tick - r.stoppedBy.tick < holdTicks
          ? [{ basis: "certified" as const, text: `Door stopped by ${r.stoppedBy.name}`, ref: CHECK_REF, detail: { door: r.id, crew: r.stoppedBy.elementId, angle: r.angle } }]
          : []);
    },
  };
}

function updateDoorMechState(m: Match, rig: DoorRig, logs: LogEntry[]): void {
  const targetPose = poseGuessForAngle(rig, rig.target);
  for (const leaf of rig.leaves) {
    const value = mid(rig.pose[leaf.linkId]?.deg ?? [rig.angle, rig.angle]);
    const target = targetPose[leaf.linkId]?.deg ?? rig.target;
    const old = m.mech.get(leaf.elementId);
    m.mech.set(leaf.elementId, { elementId: leaf.elementId, kind: "fold-door", value, target });
    if (old && old.value !== value) logs.push({ tick: m.tick, mech: { elementId: leaf.elementId, value } });
  }
}

function poseGuessForAngle(rig: DoorRig, angle: number): Record<string, LinkPose> {
  if (rig.startAt) return { ...rig.startAt(angle) };
  const [a, b] = rig.leaves.map(l => l.local.max.x - l.local.min.x);
  const trackY = rig.spec.chain.joints.find(j => j.id === "track");
  const e = trackY?.kind === "P" ? trackY.line.at[1] : 0;
  const t = angle * RAD, fx = a! * Math.cos(t), fy = a! * Math.sin(t);
  const dx = b! * b! - (e - fy) ** 2;
  if (dx < 0) return Object.fromEntries(Object.entries(rig.pose).map(([id, p]) => [id, { x: mid(p.x), y: mid(p.y), deg: mid(p.deg) }]));
  const s = fx + Math.sqrt(dx), phi = Math.atan2(e - fy, s - fx) / RAD;
  return {
    jambLeaf: { x: 0, y: 0, deg: angle },
    farLeaf: { x: fx, y: fy, deg: phi },
    carriage: { x: s, y: e, deg: 0 },
  };
}

function staticEnvelope(rig: DoorRig): PathObstacle[] {
  const out: PathObstacle[] = [];
  for (const leaf of posedDoorLeaves(rig)) {
    const angle = leaf.pose.deg, c = Math.cos(angle * RAD), s = Math.sin(angle * RAD), x = leaf.local;
    const cx = leaf.pose.x + ((x.min.x + x.max.x) / 2) * c - ((x.min.y + x.max.y) / 2) * s;
    const cy = leaf.pose.y + ((x.min.x + x.max.x) / 2) * s + ((x.min.y + x.max.y) / 2) * c;
    const radius = leaf.pose.uncertaintyMm;
    out.push({ id: `door:${rig.id}:${leaf.elementId}:held`, kind: "box",
      x: [cx - (x.max.x - x.min.x) / 2 - radius, cx + (x.max.x - x.min.x) / 2 + radius],
      y: [cy - (x.max.y - x.min.y) / 2 - radius, cy + (x.max.y - x.min.y) / 2 + radius],
      z: [leaf.base.z + x.min.z, leaf.base.z + x.max.z], rotDeg: angle, grade: "outer" });
  }
  return out;
}
