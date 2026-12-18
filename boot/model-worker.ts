import { DEFAULT_SETTINGS, spatialOcclusionOf, type ModelState, type Revision } from "../../../moves-answer/packages/bim-kernel/src/index";
import { bindModelPacks, PackSet } from "../../../moves-answer/packages/bim-kernel/src/packs";
import { CIVIL_PACK } from "../../../moves-answer/packages/bim-pack-civil/src/pack";
import { installFirstPartyAddOns } from "../../../moves-answer/packages/bim-first-party/src/index";
import { exportIfc, importIfc } from "../../../moves-answer/packages/bim-ifc/src/index";
import type { Basis } from "../spine/contract";
import { transmittance } from "../world";

export type ModelBootLabel = "IFC export" | "IFC round trip" | "Sight lines";
export interface ModelBootLine {
  readonly label: ModelBootLabel;
  readonly basis: Basis;
  readonly ms: number;
  readonly ok: boolean;
  readonly value: string;
  readonly ref?: string;
}
export interface ModelBootRequest {
  readonly model: ModelState;
}
export type ModelBootReply =
  | { readonly line: ModelBootLine }
  | { readonly done: true }
  | { readonly failure: string };

type Point = Readonly<{ x: number; y: number; z: number }>;
const fixedShots: readonly (readonly [Point, Point])[] = [
  [{ x: -3600, y: 20000, z: 2600 }, { x: -3600, y: 32000, z: 2600 }],
  [{ x: -2700, y: 20000, z: 2600 }, { x: -2700, y: 32000, z: 2600 }],
  [{ x: -2700, y: 20000, z: 600 }, { x: -2700, y: 32000, z: 600 }],
  [{ x: -2700, y: 20000, z: 2900 }, { x: -2700, y: 32000, z: 2900 }],
  [{ x: 17000, y: 5000, z: 2600 }, { x: 17000, y: 20000, z: 2600 }],
  [{ x: -17000, y: -5000, z: 2600 }, { x: -17000, y: -20000, z: 2600 }],
  [{ x: -20000, y: 0, z: 2600 }, { x: 20000, y: 0, z: 2600 }],
  [{ x: 0, y: 30000, z: 2600 }, { x: 0, y: 36000, z: 2600 }],
  [{ x: 0, y: 30000, z: 1000 }, { x: 0, y: 36000, z: 1000 }],
  [{ x: -44000, y: 0, z: 1000 }, { x: -47000, y: 0, z: 1000 }],
];
// Yard-level probes in each Works district include the crossing, long
// bridge approach, both lift landings and the actual Batch loading stop.
const worksShots:typeof fixedShots=[
 [-260,10,-186,10,1.5],[-186,10,190,10,2],[-28,-90,-28,80,1.6],
 [-204,-180,-204,-148,1.4],[-284,165,-284,176,1.28],[-284,165,-284,176,4.5],
 [190,10,245,10,1.5],[243,8,243,31,2.52],[222,-155,222,-105,2.4],[215,150,215,192,1.5],
].map(([x,y,u,v,z])=>[{x:x*1000,y:y*1000,z:z*1000},{x:u*1000,y:v*1000,z:z*1000}] as const);
const round = (value: number) => Math.round(value);

function occlusionCandidates(model: ModelState, a: Point, b: Point): string {
  const index = spatialOcclusionOf(model);
  const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
  const minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
  const overlaps = (box: { minX: number; maxX: number; minY: number; maxY: number; zMin: number; zMax: number }) =>
    box.maxX >= minX && box.minX <= maxX && box.maxY >= minY && box.minY <= maxY &&
    box.zMax >= minZ && box.zMin <= maxZ;
  return JSON.stringify({
    walls: index.walls.filter(overlaps).map(wall => ({
      id: wall.id,
      ends: [round(wall.x0), round(wall.y0), round(wall.x1), round(wall.y1)],
      z: [round(wall.zMin), round(wall.zMax)],
      transmission: wall.transmittance,
      openings: wall.openings.map(opening => [
        round(opening.s0), round(opening.s1), round(opening.z0), round(opening.z1), opening.transmittance,
      ]),
    })),
    columns: index.columns.filter(overlaps).map(column => column.id),
    slabs: index.slabs.filter(slab => slab.maxX >= minX && slab.minX <= maxX && slab.maxY >= minY &&
      slab.minY <= maxY && slab.zTop >= minZ && slab.zBottom <= maxZ).map(slab => ({
        id: slab.id,
        z: [round(slab.zBottom), round(slab.zTop)],
      })),
  });
}

function kindCounts(model: ModelState) {
  const elements = Object.values(model.elements);
  const openings = elements.filter(e => e.kind === "opening");
  return {
    level: elements.filter(e => e.kind === "level").length,
    wall: elements.filter(e => e.kind === "wall").length,
    opening: openings.length,
    window: openings.filter(e => e.kind === "opening" && e.openingType === "window").length,
  };
}

function levelLabels(model: ModelState): string[] {
  return Object.values(model.elements)
    .filter(element => element.kind === "level")
    .map(element => element.name + "@" + String(round(element.elevationMm)))
    .sort();
}

function wallSignatures(model: ModelState): string[] {
  const elevations = new Map<string, number>(
    Object.values(model.elements)
      .filter(e => e.kind === "level")
      .map(e => [String(e.id), e.elevationMm] as const),
  );
  return Object.values(model.elements).flatMap(element => {
    if (element.kind !== "wall") return [];
    const ends = [
      [round(element.start.x), round(element.start.y)],
      [round(element.end.x), round(element.end.y)],
    ].sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
    const elevation = elevations.get(String(element.partition?.level ?? "")) ?? 0;
    return [JSON.stringify([
      ends,
      round(element.thickness),
      round(element.height),
      round(elevation),
    ])];
  }).sort();
}

function openingSignatures(model: ModelState): string[] {
  return Object.values(model.elements).flatMap(element => element.kind === "opening"
    ? [JSON.stringify([
      element.openingType,
      round(element.width),
      round(element.height),
      round(element.position.x),
      round(element.position.y),
    ])]
    : []).sort();
}

function matchingMultiplicity(left: readonly string[], right: readonly string[]): number {
  let i = 0, j = 0, same = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      same++;
      i++;
      j++;
    } else if (left[i]! < right[j]!) i++;
    else j++;
  }
  return same;
}

/** Compare the parts of the IFC model this boot diagnostic promises to preserve.
 * This is a focused yard parity check, not a general IFC equivalence proof.
 */
export function checkIfcRoundTrip(model: ModelState, back: ModelState): { ok: boolean; value: string } {
  const before = kindCounts(model), after = kindCounts(back);
  const levelsBefore = levelLabels(model), levelsAfter = levelLabels(back);
  const wallsBefore = wallSignatures(model), wallsAfter = wallSignatures(back);
  const openingsBefore = openingSignatures(model), openingsAfter = openingSignatures(back);
  const countsMatch = JSON.stringify(before) === JSON.stringify(after);
  const levelsMatch = JSON.stringify(levelsBefore) === JSON.stringify(levelsAfter);
  const wallsMatch = JSON.stringify(wallsBefore) === JSON.stringify(wallsAfter);
  const openingsMatch = JSON.stringify(openingsBefore) === JSON.stringify(openingsAfter);
  return {
    ok: countsMatch && levelsMatch && wallsMatch && openingsMatch,
    value: String(matchingMultiplicity(wallsBefore, wallsAfter)) + "/" + String(wallsBefore.length) +
      " matching wall geometries; " + String(after.wall) + " returned walls; levels " +
      (levelsMatch ? "match" : "differ") + "; openings " +
      (openingsMatch ? "match" : "differ") + "; native " + JSON.stringify(before) +
      "; returned " + JSON.stringify(after) + "; native levels " + JSON.stringify(levelLabels(model)) +
      "; returned levels " + JSON.stringify(levelLabels(back)),
  };
}

const now = () => typeof performance !== "undefined" ? performance.now() : Date.now();

/** Run export, import and sight checks against the exact model snapshot sent by the page. */
export function runModelIfcDiagnostics(
  model: ModelState,
  emit: (line: ModelBootLine) => void,
): void {
  installFirstPartyAddOns();
  const packs = PackSet.create([CIVIL_PACK]);
  bindModelPacks(model.modelId, packs);

  let ifcText: string | undefined;
  let roundTripped: ModelState | undefined;
  const stage = (
    label: ModelBootLabel,
    basis: Basis,
    job: () => { ok: boolean; value: string },
    ref?: string,
  ) => {
    const started = now();
    let line: ModelBootLine;
    try {
      const result = job();
      line = { label, basis, ms: now() - started, ...result, ...(ref ? { ref } : {}) };
    } catch (error) {
      line = {
        label,
        basis: "game-rule",
        ms: now() - started,
        ok: false,
        value: error instanceof Error ? error.message : String(error),
      };
    }
    emit(line);
  };

  stage("IFC export", "game-rule", () => {
    const result = exportIfc({
      model,
      project: { id: model.modelId, name: "Right of Way yard" },
      timeStamp: "2026-12-18T00:00:00Z",
    });
    ifcText = result.text;
    const warnings = result.report.warnings.length;
    return {
      ok: result.report.counts.elements > 0 && warnings === 0,
      value: String(result.report.counts.elements) + " exported elements; " + String(warnings) +
        " warnings; " + JSON.stringify(result.report.byEntity),
    };
  });

  stage("IFC round trip", "game-rule", () => {
    if (!ifcText) throw new Error("IFC export unavailable");
    const host: ModelState = {
      modelId: "row-boot-roundtrip",
      revision: 0 as Revision,
      elements: {},
      connections: [],
      settings: DEFAULT_SETTINGS,
    };
    bindModelPacks(host.modelId, packs);
    const plan = importIfc(ifcText, {
      model: host,
      referenceId: "row-boot",
      sourceKey: "right-of-way-v4",
      sourceId: "right-of-way-v4",
      label: "Boot yard round trip",
      disciplines: ["architecture"],
    });
    roundTripped = { ...host, elements: Object.fromEntries(plan.records.map(record => [record.id, record])) } as ModelState;
    return checkIfcRoundTrip(model, roundTripped);
  });

  stage("Sight lines", "sampled", () => {
    if (!roundTripped) throw new Error("IFC round trip unavailable");
    const probes=model.elements["works-yard"]?worksShots:fixedShots;
    const comparisons = probes.map(([a, b], index) => {
      const sample=(world:ModelState)=>probes===worksShots
        ? spatialOcclusionOf(world).rayTransmittance(a.x,a.y,a.z,b.x,b.y,b.z)
        : transmittance(world,a,b);
      const native=sample(model),imported=sample(roundTripped!);
      return { index: index + 1, a, b, native, imported, matches: Math.abs(native - imported) <= 0.001 };
    });
    const matching = comparisons.filter(row => row.matches).length;
    const mismatches = comparisons.filter(row => !row.matches).map(row =>
      "ray " + row.index + " " + row.native.toFixed(3) + " -> " + row.imported.toFixed(3) +
      "; source " + occlusionCandidates(model, row.a, row.b) +
      "; IFC " + occlusionCandidates(roundTripped!, row.a, row.b),
    );
    return {
      ok: matching === probes.length,
      value: String(matching) + "/" + String(probes.length) + " match within 0.001 transmittance" +
        (mismatches.length ? "; mismatches " + mismatches.join(", ") : ""),
    };
  }, "bim-kernel/src/spatial-occlusion.ts");
}

const scope = globalThis as unknown as {
  onmessage?: (message: MessageEvent<ModelBootRequest>) => void;
  postMessage?: (reply: ModelBootReply) => void;
};

// In the page's dedicated worker this is available; the Node check supplies the
// same two functions around a real worker_threads Worker.
if (typeof scope.postMessage === "function" && typeof document === "undefined") {
  scope.onmessage = ({ data }) => {
    try {
      runModelIfcDiagnostics(data.model, line => scope.postMessage?.({ line }));
      scope.postMessage?.({ done: true });
    } catch (error) {
      scope.postMessage?.({ failure: error instanceof Error ? error.message : String(error) });
    }
  };
}
