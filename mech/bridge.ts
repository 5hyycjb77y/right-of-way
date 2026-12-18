import {northOfSweep} from "./terrain-bounds";
import {
  executeCommand, partDefinition, sha256HexOf, withUpgradePolicy,
  type Command, type ModelState,
} from "../../../moves-answer/packages/bim-kernel/src/index";
import {
  checkStraightMove, chainMoveScene, type MoveBody,
} from "../../../moves-answer/packages/bim-lint/src/moves";
import { aabbOfPoints } from "../../../moves-answer/packages/bim-lint/src/geometry/convex";
import type {
  PathObstacle, Vehicle, VehicleLayer,
} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { turnedBox, checkVehicleMove } from "../../../moves-answer/packages/bim-lint/src/move-vehicle";
import type { Call, CrewState, MachineDef, Match, Mechanic } from "../spine/contract";
import { Button } from "../spine/contract";
import { crewBoxes, posedVehicle } from "./bodies";
import { withoutRemoteAnnex } from "../annex-local";

export const BRIDGE_RACK_ID = "row-low-bridge-pipe-rack";
export const BRIDGE_PAD_ID = "row-low-bridge-flat-pad";
const LEVEL_ID = "yard";
const STEP_HZ = 60;
const PARKED_MM_S = 0;
const LOW_BRIDGE_LOCAL_MAX_X_MM = 25_000;
const axisName = (crew: CrewState) => crew.def.mast?.layer === "boom" ? "Boom" : "Mast";

function cuboidType(typeName: string, size: readonly [number, number, number], centerZ: number) {
  return partDefinition("Right of Way synthetic site", {
    typeName,
    category: "generic",
    typeParams: [],
    typeValues: {},
    instanceParams: [],
    connectors: [],
    geometry: [{ kind: "box", center: [0, 0, centerZ], size: [size[0], size[1], size[2]] }],
    symbol: [{ kind: "rect", center: [0, 0], size: [size[0], size[1]] }],
    tagFields: ["mark"],
    source: { kind: "builtin", libraryVersion: "right-of-way-sweet8" },
  });
}

const RACK_TYPE = cuboidType("Pipe rack", [1200, 8000, 600], 3900);
const PAD_TYPE = cuboidType("Low Bridge flat pad", [44000, 16000, 100], -55);

/** Add these kernel `place_part` commands while authoring the match model. */
export function lowBridgeCommands(levelId = LEVEL_ID, origin: { readonly x: number; readonly y: number } = { x: 0, y: 0 }): readonly Command[] {
  return [
    {
      type: "place_part", partId: BRIDGE_PAD_ID, typeId: "row-low-bridge-pad-type",
      partType: PAD_TYPE, levelId, position: origin, offsetMm: 0,
      mark: "LOW BRIDGE PAD",
    } as Command,
    {
      type: "place_part", partId: BRIDGE_RACK_ID, typeId: "row-low-bridge-rack-type",
      partType: RACK_TYPE, levelId, position: {x:-8000,y:-18000}, offsetMm: 0,
      mark: "PIPE RACK WEST",
    } as Command,
    {
      type: "place_part", partId: "row-low-bridge-pipe-rack-east", typeId: "row-low-bridge-rack-east-type",
      partType: RACK_TYPE, levelId, position: {x:8000,y:-18000}, offsetMm: 0,
      mark: "PIPE RACK EAST",
    } as Command,
  ];
}

/** Preserve exactness only for an exact Mutiny body that resolves to one true box. */
export function obstacleFromBody(id: string, body: MoveBody): PathObstacle[] {
  if (body.grade === "reference") return [];
  if (body.grade === "unknown" || !body.pieces.length) {
    throw new Error(`${id}: Mutiny could not resolve a model body for the Low Bridge check`);
  }
  return body.pieces.map((piece, index) => {
    const points = piece.points;
    const bounds = aabbOfPoints(points);
    const cornerKeys = new Set(points.map(p => `${p.x}|${p.y}|${p.z}`));
    const box = points.length === 8 && cornerKeys.size === 8 && points.every(p =>
      (p.x === bounds.min.x || p.x === bounds.max.x) &&
      (p.y === bounds.min.y || p.y === bounds.max.y) &&
      (p.z === bounds.min.z || p.z === bounds.max.z));
    const rotatedBox = body.grade === "exact" && !box ? turnedBox(points) : null;
    if (rotatedBox) return { id: `${id}#${index}`, kind: "box", ...rotatedBox, grade: "exact" };
    return {
      id: `${id}#${index}`, kind: "box",
      x: [bounds.min.x, bounds.max.x], y: [bounds.min.y, bounds.max.y], z: [bounds.min.z, bounds.max.z],
      grade: body.grade === "exact" && box ? "exact" : "outer",
    };
  });
}

interface SceneParts {
  readonly rack: readonly PathObstacle[];
  readonly pad: readonly PathObstacle[];
  readonly rackGrade: string;
}
// Discardable projection only. All mutable mast state is in Match.
let lastProjection:{elements:ModelState["elements"];parts:SceneParts}|undefined;

/** Read model-authored rack and pad solids through Mutiny's geometry reader. */
function sceneParts(model: ModelState): SceneParts {
  const cached = lastProjection?.elements===model.elements?lastProjection.parts:undefined;
  if (cached) return cached;
  // The pad and both racks are inside x=±22 m. Project the annex only after its
  // complete solids prove east of that 3 m-padded local check envelope.
  const localModel = withoutRemoteAnnex(model, LOW_BRIDGE_LOCAL_MAX_X_MM);
  const { obstacleBodies } = chainMoveScene(localModel, { partId: "" }, [], []);
  const rackBodies = obstacleBodies.filter(([id]) => id === BRIDGE_RACK_ID || id === "row-low-bridge-pipe-rack-east");
  const rackBody = rackBodies[0]?.[1];
  const padBody = obstacleBodies.find(([id]) => id === BRIDGE_PAD_ID)?.[1];
  const result: SceneParts = {
    rack: rackBodies.flatMap(([id, body]) => obstacleFromBody(id, body)),
    pad: padBody ? obstacleFromBody(BRIDGE_PAD_ID, padBody) : [],
    rackGrade: rackBody?.grade ?? "missing",
  };
  lastProjection={elements:model.elements,parts:result};
  return result;
}

function worldXYBounds(obstacle: PathObstacle): { x: [number, number]; y: [number, number] } | null {
  if (obstacle.kind !== "box") return null;
  const cx = (obstacle.x[0] + obstacle.x[1]) / 2;
  const cy = (obstacle.y[0] + obstacle.y[1]) / 2;
  const a = (obstacle.rotDeg ?? 0) * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a);
  const pts = [
    [obstacle.x[0], obstacle.y[0]], [obstacle.x[0], obstacle.y[1]],
    [obstacle.x[1], obstacle.y[0]], [obstacle.x[1], obstacle.y[1]],
  ].map(([x, y]) => [cx + (x! - cx) * c - (y! - cy) * s, cy + (x! - cx) * s + (y! - cy) * c]);
  return {
    x: [Math.min(...pts.map(p => p[0]!)), Math.max(...pts.map(p => p[0]!))],
    y: [Math.min(...pts.map(p => p[1]!)), Math.max(...pts.map(p => p[1]!))],
  };
}

function isOnPad(model: ModelState, crew: CrewState): boolean {
  const pad = sceneParts(model).pad;
  if (pad.length !== 1 || pad[0]!.grade !== "exact") return false;
  const p = worldXYBounds(pad[0]!);
  if (!p) return false;
  return crewBoxes(crew).every(box => {
    const b = worldXYBounds(box);
    return !!b && b.x[0] >= p.x[0] && b.x[1] <= p.x[1] && b.y[0] >= p.y[0] && b.y[1] <= p.y[1];
  });
}

function padStatus(model: ModelState, crew: CrewState): boolean | null {
  try { return isOnPad(model, crew); }
  catch { return null; }
}

function reachRadius(vehicle: Vehicle): number {
  return Math.max(...vehicle.layers.flatMap(layer => [
    Math.hypot(layer.x[0], layer.y[0]), Math.hypot(layer.x[0], layer.y[1]),
    Math.hypot(layer.x[1], layer.y[0]), Math.hypot(layer.x[1], layer.y[1]),
  ]));
}

function stableToken(value: string): string {
  return `${value.replace(/[^a-z0-9-]+/gi, "-").toLowerCase().slice(0, 24)}-${sha256HexOf(value)}`;
}

function syntheticLayerType(type: string, layer: VehicleLayer) {
  const dims = [layer.x[1] - layer.x[0], layer.y[1] - layer.y[0], layer.z[1] - layer.z[0]] as const;
  const center = [(layer.x[0] + layer.x[1]) / 2, (layer.y[0] + layer.y[1]) / 2, (layer.z[0] + layer.z[1]) / 2] as const;
  const typeId = `row-held-${sha256HexOf(JSON.stringify([type, layer.id, layer.x, layer.y, layer.z]))}`;
  return {
    typeId,
    partType: partDefinition("Right of Way held machine", {
      typeName: `${type} ${layer.id}`,
      category: "generic", typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
      geometry: [{ kind: "box", center: [center[0], center[1], center[2]], size: [dims[0], dims[1], dims[2]] }],
      symbol: [{ kind: "rect", center: [center[0], center[1]], size: [dims[0], dims[1]] }],
      tagFields: ["mark"], source: { kind: "builtin", libraryVersion: "right-of-way-sweet8" },
    }),
  };
}

function addToSnapshot(model: ModelState, command: Command): ModelState {
  const result = executeCommand(model, command);
  if (!result.ok) throw new Error(`${command.type}: ${result.error.code} ${result.error.message}`);
  return result.model;
}

function modelLevelFor(model: ModelState): string {
  const rack = model.elements[BRIDGE_RACK_ID];
  if (rack?.kind === "part") return rack.levelId;
  const levels = Object.values(model.elements).filter(element => element.kind === "level");
  if (levels.length === 1) return levels[0]!.id;
  throw new Error("Low Bridge model must contain one identified yard level");
}

function modelForMastStep(m: Match, moving: CrewState, fromTop: number): ModelState {
  return withUpgradePolicy(f => f==="documents:sheet_markups", () => {
    const vehicle = posedVehicle(moving, fromTop);
    const h = moving.pose.h * Math.PI / 180, cos = Math.cos(h), sin = Math.sin(h);
    const maxX = Math.max(...vehicle.layers.flatMap(l => l.x.flatMap(x => l.y.map(y => moving.pose.x + x*cos - y*sin)))) + 3000;
    let model = withoutRemoteAnnex(m.model, maxX);
    for (const other of m.crews) {
      if (other.id === moving.id) continue;
      const otherVehicle = posedVehicle(other);
      if (Math.hypot(other.pose.x - moving.pose.x, other.pose.y - moving.pose.y) > reachRadius(vehicle) + reachRadius(otherVehicle)) continue;
      for (const layer of otherVehicle.layers) {
        const { typeId, partType } = syntheticLayerType(other.def.type, layer);
        const partId = `row-held-${stableToken(other.id)}-${stableToken(layer.id)}`;
        model = addToSnapshot(model, {
          type: "place_part", partId, typeId, partType, levelId: modelLevelFor(model),
          position: { x: other.pose.x, y: other.pose.y }, offsetMm: 0,
          rotationDeg: other.pose.h, mark: `${other.id} ${layer.id}`,
        } as Command);
      }
    }
    const mast = moving.def.mast;
    if (!mast) throw new Error("Machine has no declared mast");
    const layer = vehicle.layers.find(item => item.id === mast.layer);
    if (!layer) throw new Error(`Mast layer ${mast.layer} is missing`);
    const layerBox = (item: VehicleLayer, zOrigin: number) => ({ kind: "box" as const,
      center: [(item.x[0] + item.x[1]) / 2, (item.y[0] + item.y[1]) / 2,
        (item.z[0] + item.z[1]) / 2 - zOrigin] as [number, number, number],
      size: [item.x[1] - item.x[0], item.y[1] - item.y[0], item.z[1] - item.z[0]] as [number, number, number] });
    const movingLayers = mast.layer === "boom"
      ? vehicle.layers.filter(item => item.id === "boom" || item.id === "bucket")
      : [layer, ...vehicle.layers.filter(item => item.id === "spreader")];
    if (mast.layer === "boom" && !movingLayers.some(item => item.id === "bucket"))
      throw new Error("Telehandler boom has no carried bucket layer");
    const movingGeometry = mast.layer === "boom"
      ? movingLayers.map(item => layerBox(item, fromTop))
      : [
          { kind: "box" as const, center: [(layer.x[0] + layer.x[1]) / 2, (layer.y[0] + layer.y[1]) / 2, -50] as [number, number, number],
            size: [layer.x[1] - layer.x[0], layer.y[1] - layer.y[0], 100] as [number, number, number] },
          ...movingLayers.filter(item => item.id === "spreader").map(item => layerBox(item, fromTop)),
        ];
    const definition = partDefinition("Right of Way mast tip", {
      typeName: `${moving.def.type} moving mast tip`, category: "generic",
      typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
      geometry: movingGeometry,
      symbol: [{ kind: "rect", center: [(layer.x[0] + layer.x[1]) / 2, (layer.y[0] + layer.y[1]) / 2], size: [layer.x[1] - layer.x[0], layer.y[1] - layer.y[0]] }],
      tagFields: ["mark"], source: { kind: "builtin", libraryVersion: "right-of-way-sweet8" },
    });
    return addToSnapshot(model, {
      type: "place_part", partId: `row-moving-mast-${stableToken(moving.id)}`,
      typeId: `row-moving-mast-type-${sha256HexOf(JSON.stringify([moving.def.type, mast, movingGeometry]))}`,
      partType: definition, levelId: modelLevelFor(model), position: { x: moving.pose.x, y: moving.pose.y },
      offsetMm: fromTop, rotationDeg: moving.pose.h, mark: `${moving.id} mast tip`,
    } as Command);
  });
}

interface SpatialBounds { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }

function bodyBounds(body: MoveBody): SpatialBounds | null {
  const points = body.pieces.flatMap(piece => piece.points);
  if (!points.length) return null;
  return {
    minX: Math.min(...points.map(p => p.x)), maxX: Math.max(...points.map(p => p.x)),
    minY: Math.min(...points.map(p => p.y)), maxY: Math.max(...points.map(p => p.y)),
    minZ: Math.min(...points.map(p => p.z)), maxZ: Math.max(...points.map(p => p.z)),
  };
}

function overlapsBounds(a: SpatialBounds, b: SpatialBounds): boolean {
  const e = 3000;
  return a.minX <= b.maxX + e && a.maxX + e >= b.minX &&
    a.minY <= b.maxY + e && a.maxY + e >= b.minY &&
    a.minZ <= b.maxZ + e && a.maxZ + e >= b.minZ;
}

/** Swept AABB for a straight, fixed-heading vehicle path from the exact layer corners. */
function straightSweep(vehicle: Vehicle, start: { x: number; y: number; headingDeg: number }, length: number, clearanceMm = 0): SpatialBounds {
  const h = start.headingDeg * Math.PI / 180, c = Math.cos(h), s = Math.sin(h);
  const endX = start.x + length * c, endY = start.y + length * s;
  const xy: [number, number][] = [];
  let minZ = Infinity, maxZ = -Infinity;
  for (const layer of vehicle.layers) {
    minZ = Math.min(minZ, layer.z[0]);
    maxZ = Math.max(maxZ, layer.z[1]);
    for (const x of layer.x) for (const y of layer.y) {
      const dx = x * c - y * s, dy = x * s + y * c;
      xy.push([start.x + dx, start.y + dy], [endX + dx, endY + dy]);
    }
  }
  return {
    minX: Math.min(...xy.map(p => p[0])) - clearanceMm - 1, maxX: Math.max(...xy.map(p => p[0])) + clearanceMm + 1,
    minY: Math.min(...xy.map(p => p[1])) - clearanceMm - 1, maxY: Math.max(...xy.map(p => p[1])) + clearanceMm + 1,
    minZ: minZ - 1, maxZ: maxZ + 1,
  };
}

/**
 * The yard has window records which the vehicle reader currently lists as unsupported even though
 * their complete host-wall bodies are already in the scene. Omit only an opening whose known host
 * body is disjoint from this straight sweep. The wall remains in the model and in the check, and an
 * opening with a missing/unknown/near host remains untouched so the reader cannot say a false Clear.
 */
function projectDistantWallOpenings(model: ModelState, sweep: SpatialBounds,
  obstacleBodies?: ReturnType<typeof chainMoveScene>["obstacleBodies"]): { model: ModelState; excluded: string[] } {
  const projected = withoutRemoteAnnex(model, sweep.maxX + 3000);
  if (projected !== model) {
    model = projected;
    obstacleBodies = undefined;
  }
  const bodies = new Map(obstacleBodies ?? chainMoveScene(model,{partId:""},[],[]).obstacleBodies);
  const elements = { ...model.elements };
  const excluded: string[] = [];
  for (const element of Object.values(model.elements)) {
    if (northOfSweep(element,sweep.maxY+3000)){delete elements[element.id];excluded.push(element.id);continue}
    if (element.kind !== "opening" || element.openingType !== "window") continue;
    if (model.elements[element.hostId]?.kind !== "wall") continue;
    const host = bodies.get(element.hostId);
    if (!host || host.grade === "unknown") continue;
    const bounds = bodyBounds(host);
    if (bounds && !overlapsBounds(sweep, bounds)) {
      delete elements[element.id];
      excluded.push(element.id);
    }
  }
  return { model: excluded.length ? { ...model, elements } : model, excluded };
}

export class LowBridge implements Mechanic {
  readonly id = "#23 low-bridge";
  private data(m:Match): {targets:Record<string,number>; paused:string[]} {
    return m.state.bridge ?? (m.state.bridge = {targets:{}, paused:[]});
  }

  /** Current or whole-stroke envelope for the normal horizontal vehicle check. */
  vehicleFor(m:Match, crew: CrewState): MachineDef {
    return posedVehicle(crew);
  }

  obstaclesFor(m: Match, crew: CrewState): readonly PathObstacle[] {
    return sceneParts(m.model).rack.filter(o => o.id !== BRIDGE_PAD_ID && o.id !== crew.id);
  }

  onAction(m: Match, crew: CrewState, button: Button, input:any): { readonly calls?: readonly Call[] } {
    if (button !== Button.Mast) return {};
    const mast = crew.def.mast;
    const axis = axisName(crew), axisLower = axis.toLowerCase();
    if (!mast || !crew.def.layers.some(layer => layer.id === mast.layer)) {
      const call: Call = { basis: "game-rule", text: "This machine has no moving mast or boom" };
      return { calls: [call] };
    }
    if (crew.v !== PARKED_MM_S) {
      const call: Call = { basis: "game-rule", text: `Park before moving the ${axisLower}` };
      return { calls: [call] };
    }
    const onPad = padStatus(m.model, crew);
    if (onPad === null) {
      return { calls: [{ basis: "game-rule", text: `${axis} movement is unavailable because the flat pad geometry could not be read` }] };
    }
    if (!onPad) {
      const call: Call = { basis: "game-rule", text: `${axis} movement is available on the flat Low Bridge pad` };
      return { calls: [call] };
    }
    const {targets,paused} = this.data(m);
    const pending = targets[crew.id];
    const target = pending !== undefined
      ? (pending > crew.mast ? mast.loweredTop : mast.raisedTop)
      : (crew.mast <= mast.loweredTop ? mast.raisedTop : mast.loweredTop);
    targets[crew.id] = input.action?.raise === false ? mast.loweredTop : input.action?.raise === true ? mast.raisedTop : target;
    paused.splice(paused.indexOf(crew.id), paused.includes(crew.id)?1:0);
    return { calls: [{ basis: "game-rule", text: target > crew.mast ? `${axis} raising` : `${axis} lowering` }] };
  }

  preStep(m: Match) {
    const {targets,paused} = this.data(m);
    const logs = [];
    for (const crew of m.crews) {
      const target = targets[crew.id];
      if (target === undefined) continue;
      const mast = crew.def.mast;
      const axis = axisName(crew);
      if (!mast) { delete targets[crew.id]; continue; }
      const onPad = padStatus(m.model, crew);
      if (onPad === null) {
        delete targets[crew.id];
        paused.splice(paused.indexOf(crew.id), paused.includes(crew.id)?1:0);
        logs.push({ tick: m.tick, crew: crew.id, call: { basis: "game-rule" as const, text: `${axis} movement stopped because the flat pad geometry could not be read` } });
        continue;
      }
      if (!onPad) {
        delete targets[crew.id];
        paused.splice(paused.indexOf(crew.id), paused.includes(crew.id)?1:0);
        logs.push({ tick: m.tick, crew: crew.id, call: { basis: "game-rule" as const, text: `${axis} movement stopped outside the flat pad` } });
        continue;
      }
      if (crew.v !== PARKED_MM_S) {
        if (!paused.includes(crew.id)) logs.push({ tick: m.tick, crew: crew.id, call: { basis: "game-rule" as const, text: `${axis} held while the vehicle is moving` } });
        if (!paused.includes(crew.id)) paused.push(crew.id);
        continue;
      }
      paused.splice(paused.indexOf(crew.id), paused.includes(crew.id)?1:0);
      const step = Math.max(1, mast.speed / STEP_HZ);
      const next = crew.mast + Math.sign(target - crew.mast) * Math.min(step, Math.abs(target - crew.mast));
      if (next === crew.mast) { delete targets[crew.id]; continue; }
      let answer;
      try {
        const partId = `row-moving-mast-${stableToken(crew.id)}`;
        const model = modelForMastStep(m, crew, crew.mast);
        const scene = chainMoveScene(model, { partId: "" }, [], []);
        const mover = scene.obstacleBodies.find(([id]) => id === partId)?.[1];
        const current = mover && bodyBounds(mover);
        if (!current) throw new Error("Mutiny could not read the placed mast tip body");
        const sweep: SpatialBounds = {
          ...current,
          minZ: Math.min(current.minZ, current.minZ + next - crew.mast),
          maxZ: Math.max(current.maxZ, current.maxZ + next - crew.mast),
        };
        const projected = projectDistantWallOpenings(model, sweep,scene.obstacleBodies);
        answer = checkStraightMove(projected.model, {
          partId, kind: "slide", localAxis: [0, 0, 1],
          fromMm: 0, toMm: next - crew.mast,
        }, []);
      } catch (error) {
        delete targets[crew.id];
        logs.push({ tick: m.tick, crew: crew.id, call: { basis: "game-rule" as const, text: `${axis} stopped because its model geometry could not be checked`, detail: String(error) } });
        continue;
      }
      if (answer.state === "clear") {
        crew.mast = next;
        if (next === target) {
          delete targets[crew.id];
          logs.push({ tick: m.tick, crew: crew.id, call: { basis: "certified" as const, text: target > mast.loweredTop ? `${axis} raised` : `${axis} lowered`, ref: "bim-lint/src/moves.ts:291", detail: {answer,assumption:"game-rule · simple windows within host + 3 m, apron north of sweep"} } });
        }
      } else {
        delete targets[crew.id];
        const contact = answer.contacts[0]?.obstacleId ?? answer.unresolved[0] ?? BRIDGE_RACK_ID;
        const text = answer.state === "blocked"
          ? contact === BRIDGE_RACK_ID ? `${axis} stopped: it would meet the pipe rack`
            : contact.startsWith("row-held-") ? `${axis} stopped: it would meet another machine`
              : `${axis} stopped: it would meet a model obstruction`
          : `${axis} stopped: Mutiny could not prove the lift clear`;
        logs.push({ tick: m.tick, crew: crew.id, call: { basis: answer.state==="blocked"?"certified" as const:"game-rule" as const, text, ref: "bim-lint/src/moves.ts:291", detail: {answer,assumption:"game-rule · simple windows within host + 3 m, apron north of sweep"} } });
      }
    }
    return logs;
  }

  hud(m: Match, crew: CrewState): readonly Call[] {
    const target = this.data(m).targets[crew.id];
    if (target === undefined) return [];
    const axis = axisName(crew);
    return [{ basis: "game-rule", text: target > crew.mast ? `${axis} raising` : `${axis} lowering` }];
  }

  /** Grounded direct drive check for test and diagnostics; it reads the whole model through Mutiny. */
  checkDrive(m: Match, crew: CrewState, lengthMm: number, clearanceMm = 0) {
    const vehicle = this.vehicleFor(m,crew);
    const start = { x: crew.pose.x, y: crew.pose.y, headingDeg: crew.pose.h };
    const projected = projectDistantWallOpenings(m.model, straightSweep(vehicle, start, lengthMm, clearanceMm));
    const answer = checkVehicleMove(projected.model, {
      kind: "vehicle", vehicle, start, segments: [{ kind: "straight", length: lengthMm }], clearance: clearanceMm,
    }, []);
    for (const id of projected.excluded) answer.coverage.push({
      id, grade: "unknown", reason: "game-rule: window assumed within host plus 3 m",
    });
    return answer;
  }
}

export const lowBridge = () => new LowBridge();
