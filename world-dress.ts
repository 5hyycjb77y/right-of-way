import {
  canonicalJson, executeCommand, flatSlabTopOffsetMm, levelOf, siteOf, withUpgradePolicy,
  type Command, type ModelState, type Slab, type SurfaceDecal, type Wall,
} from "../../moves-answer/packages/bim-kernel/src/index";
import { BLOCKS, YARD } from "./world";

export const YARD_PAVING_ID = "yard-release-paving";
const GROUND_NORMAL = { x: 0, y: 0, z: 1 };
const PREFIX = "row-release:";
type XY = { x: number; y: number };
type SurfaceRect = { id: string; minX: number; maxX: number; minY: number; maxY: number; z: number };

/** Optional real-model anchors from the integration; do not infer bays from artwork. */
export interface YardDressingAnchors {
  /** Physical paving is opt-in. With it the stock terrain proof refuses. */
  paving?: boolean;
  bays?: readonly { number: 1 | 2; openingId: string; floorId: string; at: XY; rotationDeg?: 0 | 90 | 180 | 270 }[];
  lowBridge?: { slabId: string; floorId: string; at: XY; rotationDeg?: 0 | 90 | 180 | 270 };
}

function apply(model: ModelState, command: Command): ModelState {
  const result = withUpgradePolicy(() => true, () => executeCommand(model, command));
  if (!result.ok) throw new Error(`${command.type}: ${result.error.code}: ${result.error.message}`);
  return result.model;
}

// Only rectangular, unpierced, flat slabs qualify as the receiving surface here.
function surfaceRect(model: ModelState, id: string): SurfaceRect | null {
  const slab = model.elements[id] as Slab | undefined;
  if (slab?.kind !== "slab" || slab.outline.length !== 4 || (slab.placement?.kind === "area" && (slab.placement.slope || slab.placement.holes?.length))) return null;
  const minX = Math.min(...slab.outline.map(p => p.x)), maxX = Math.max(...slab.outline.map(p => p.x));
  const minY = Math.min(...slab.outline.map(p => p.y)), maxY = Math.max(...slab.outline.map(p => p.y));
  const expected = new Set([`${minX},${minY}`, `${minX},${maxY}`, `${maxX},${minY}`, `${maxX},${maxY}`]);
  for (let i = 0; i < slab.outline.length; i++) {
    const p = slab.outline[i]!, q = slab.outline[(i + 1) % 4]!;
    if (!expected.delete(`${p.x},${p.y}`) || ((p.x === q.x) === (p.y === q.y))) return null;
  }
  const level = levelOf(model.elements, slab);
  return expected.size || !level ? null : { id, minX, maxX, minY, maxY, z: level.elevationMm + flatSlabTopOffsetMm(slab) };
}

function groundRect(model: ModelState, id: string): SurfaceRect | null {
  if (id !== "yard") return surfaceRect(model, id);
  const level = model.elements[id];
  if (level?.kind !== "level") return null;
  return { id, minX: -YARD.w / 2, maxX: YARD.w / 2, minY: -YARD.h / 2, maxY: YARD.h / 2, z: level.elevationMm };
}

function floorDecal(surface: SurfaceRect, id: string, label: string, art: keyof typeof PNG, p: XY, widthMm: number, heightMm: number, rotationDeg: 0 | 90 | 180 | 270 = 0, kind: SurfaceDecal["kind"] = "marking"): SurfaceDecal {
  const rx = (rotationDeg % 180 ? heightMm : widthMm) / 2;
  const ry = (rotationDeg % 180 ? widthMm : heightMm) / 2;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) ||
    p.x - rx < surface.minX || p.x + rx > surface.maxX || p.y - ry < surface.minY || p.y + ry > surface.maxY) {
    throw new Error(`Mark ${id} would overhang floor anchor ${surface.id}`);
  }
  return { id: PREFIX + id + ":on:" + encodeURIComponent(surface.id), label, kind, imageUri: image(art), positionMm: { ...p, z: surface.z }, normal: GROUND_NORMAL,
    widthMm, heightMm, rotationDeg, roughness: 0.93 };
}

/** Saved decal IDs carry their receiving model element; SurfaceDecal has no anchor field. */
export function yardFloorAnchor(d: SurfaceDecal): string | undefined {
  if (!d.id.startsWith(PREFIX) || d.normal.z !== 1) return undefined;
  const m = /:on:([^:]+)$/.exec(d.id);
  if (!m) return undefined;
  try { return decodeURIComponent(m[1]!); } catch { return undefined; }
}

type FloorBox = { x0: number; x1: number; y0: number; y1: number };
const halfExtents = (d: SurfaceDecal) => (d.rotationDeg ?? 0) % 180 === 0
  ? [d.widthMm / 2, d.heightMm / 2] as const : [d.heightMm / 2, d.widthMm / 2] as const;

/** Check the stored RF3 mark against its own anchor and the model's wall bodies.
 * The yard level is a placement/extent datum for art, not wheel-support evidence.
 */
export function checkYardFloorDecal(model: ModelState, d: SurfaceDecal): FloorBox {
  const anchor = yardFloorAnchor(d), surface = anchor ? groundRect(model, anchor) : null;
  const { x, y, z } = d.positionMm;
  const [hx, hy] = halfExtents(d);
  const box = { x0: x - hx, x1: x + hx, y0: y - hy, y1: y + hy };
  if (!surface || ![x, y, z, hx, hy].every(Number.isFinite) || hx <= 0 || hy <= 0 ||
    d.normal.x !== 0 || d.normal.y !== 0 || d.normal.z !== 1 ||
    ![0, 90, 180, 270].includes(d.rotationDeg ?? 0) || z !== surface.z ||
    box.x0 < surface.minX || box.x1 > surface.maxX || box.y0 < surface.minY || box.y1 > surface.maxY) {
    throw new Error(`Mark ${d.id} does not fit its floor anchor ${anchor ?? "(missing)"}`);
  }
  for (const el of Object.values(model.elements)) {
    if (el.kind !== "wall") continue;
    const w = el as Wall;
    const h = levelOf(model.elements, w)?.elevationMm ?? 0;
    // Endpoint offsets can slope the wall base. Use their enclosing interval
    // rather than ruling out a genuine wall/paint overlap by the datum alone.
    const offsets = w.placement?.kind === "line"
      ? [w.placement.startOffsetMm ?? 0, w.placement.endOffsetMm ?? 0] : [0];
    if (z < h + Math.min(...offsets) || z > h + Math.max(...offsets) + w.height) continue;
    const dx = w.end.x - w.start.x, dy = w.end.y - w.start.y, len = Math.hypot(dx, dy);
    if (!(len > 0) || !(w.thickness > 0)) continue;
    const ux = dx / len, uy = dy / len, vx = -uy, vy = ux;
    const wx = (w.start.x + w.end.x) / 2, wy = (w.start.y + w.end.y) / 2;
    const overlaps = [[1, 0], [0, 1], [ux, uy], [vx, vy]].every(([a, b]) =>
      Math.abs((x - wx) * a! + (y - wy) * b!) <
        Math.abs(a!) * hx + Math.abs(b!) * hy + Math.abs(ux * a! + uy * b!) * len / 2 + Math.abs(vx * a! + vy * b!) * w.thickness / 2);
    if (overlaps) throw new Error(`Mark ${d.id} intersects wall ${w.id}`);
  }
  return box;
}

function facingApproach(opening: XY, at: XY): 0 | 90 | 180 | 270 {
  // In the viewer's unrotated floor tangent image-up is kernel south (-Y).
  const dx = opening.x - at.x, dy = opening.y - at.y;
  if (dx === 0 && dy === 0) throw new Error("Bay label needs a distinct approach point");
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 90 : 270) : (dy > 0 ? 180 : 0);
}

const wallArt = [
  { id: "stack-ne1-s", label: "SLOW", art: "slow", x: 0, y: -1 },
  { id: "stack-nw1-s", label: "ONE WAY", art: "oneway", x: 0, y: -1 },
  { id: "stack-se1-n", label: "NO PEDESTRIANS", art: "noped", x: 0, y: 1 },
  { id: "stack-sw1-n", label: "SLOW", art: "slow", x: 0, y: 1 },
  { id: "gatehouse-e", label: "CHECK IN", art: "checkin", x: 1, y: 0 },
  { id: "site-office-w", label: "OFFICE", art: "office", x: -1, y: 0 },
] as const;

function wallDecal(model: ModelState, w: Wall, intent: (typeof wallArt)[number]): SurfaceDecal | null {
  const level = levelOf(model.elements, w), len = Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
  const normal = { x: intent.x, y: intent.y, z: 0 };
  // No wall-face signs over windows or on an unrecognised wall profile.
  if (!level || len < 1900 || w.height < 2100 || !Number.isFinite(w.thickness) || w.thickness <= 0 ||
    (w.end.x - w.start.x) * normal.x + (w.end.y - w.start.y) * normal.y !== 0 ||
    Object.values(model.elements).some(el => el.kind === "opening" && el.hostId === w.id)) return null;
  const off = w.thickness / 2 + 1;
  return { id: PREFIX + "sign:" + w.id, label: intent.label, kind: "signage", imageUri: image(intent.art),
    positionMm: { x: (w.start.x + w.end.x) / 2 + off * normal.x, y: (w.start.y + w.end.y) / 2 + off * normal.y, z: level.elevationMm + 1720 },
    normal, widthMm: 1700, heightMm: 560, roughness: 0.8 };
}

/** Store visual artwork without adding physical geometry unless explicitly requested. */
export function dressYard(model: ModelState, anchors: YardDressingAnchors = {}): ModelState {
  let m = model;
  if (anchors.paving && !m.elements[YARD_PAVING_ID]) {
    const level = m.elements.yard;
    if (level?.kind !== "level") throw new Error("Yard level missing; cannot author paving or lane paint");
    const x = YARD.w / 2, y = YARD.h / 2;
    m = apply(m, { type: "create_element", kind: "slab", elementId: YARD_PAVING_ID, levelId: level.id,
      placement: { kind: "area", outline: [{ x: -x, y: -y }, { x, y: -y }, { x, y }, { x: -x, y }] },
      baseOffsetMm: 0,
      size: { thicknessMm: 150 } });
  }
  const ground = groundRect(m, anchors.paving ? YARD_PAVING_ID : "yard");
  if (!ground) throw new Error("The requested yard floor anchor is not a supported datum or flat, rectangular slab");
  const decals: SurfaceDecal[] = [];
  for (const north of [false, true]) {
    const row = BLOCKS.filter(b => b.kind === "stack" && (b.y[0] > 0) === north).sort((a, b) => a.x[0] - b.x[0]);
    for (let i = 0; i + 1 < row.length; i++) {
      const a = row[i]!, b = row[i + 1]!;
      const y0 = Math.max(a.y[0], b.y[0]) + 420, y1 = Math.min(a.y[1], b.y[1]) - 420;
      if (y1 - y0 < 1300 || b.x[0] - a.x[1] < 900) continue;
      const ym = (y0 + y1) / 2, halfGap = 260; // Style dash, not a certified crossing.
      for (const [side, x] of [["west", a.x[1] + 360], ["east", b.x[0] - 360]] as const) {
        for (const [segment, from, to] of [[1, y0, ym - halfGap], [2, ym + halfGap, y1]] as const) {
          decals.push(floorDecal(ground, `lane:${north ? "N" : "S"}${i + 1}:${side}:${segment}`,
            "Broken drive-lane edge paint", "stripe", { x, y: (from + to) / 2 }, to - from, 120, 90));
        }
      }
    }
  }
  const [west, east, north] = ["gatehouse-w", "gatehouse-e", "gatehouse-n"].map(id => m.elements[id]);
  if (west?.kind === "wall" && east?.kind === "wall" && north?.kind === "wall" &&
    west.start.x === west.end.x && east.start.x === east.end.x && north.start.y === north.end.y) {
    const y = north.start.y + north.thickness / 2 + 850;
    for (const [name, x, angle] of [
      ["west", west.start.x - west.thickness / 2 - 900, 90],
      ["east", east.start.x + east.thickness / 2 + 900, 270],
    ] as const) {
      decals.push(floorDecal(ground, `gatehouse-chevron:${name}`, "Gatehouse approach chevrons",
        "chevrons", { x, y }, 1300, 650, angle, "pavement"));
    }
  }
  for (const intent of wallArt) {
    const w = m.elements[intent.id];
    if (w?.kind === "wall") {
      const decal = wallDecal(m, w, intent);
      if (decal) decals.push(decal);
    }
  }
  for (const b of anchors.bays ?? []) {
    const floor = groundRect(m, b.floorId), opening = m.elements[b.openingId];
    const host = opening?.kind === "opening" ? m.elements[opening.hostId] : undefined;
    if (!floor || !opening || opening.kind !== "opening" || host?.kind !== "wall" ||
      Math.hypot(opening.position.x - b.at.x, opening.position.y - b.at.y) > 5000) {
      throw new Error(`Bay ${b.number} needs a real nearby opening and a supported floor anchor`);
    }
    decals.push(floorDecal(floor, `bay:${b.number}`, `BAY ${b.number}`, b.number === 1 ? "bay1" : "bay2", b.at, 2400, 880, b.rotationDeg ?? facingApproach(opening.position, b.at)));
  }
  if (anchors.lowBridge) {
    const b = anchors.lowBridge, floor = groundRect(m, b.floorId), overhead = surfaceRect(m, b.slabId);
    const slab = m.elements[b.slabId] as Slab | undefined;
    if (!floor || !overhead || !slab || overhead.z - slab.thickness <= floor.z ||
      b.at.x < overhead.minX - 2500 || b.at.x > overhead.maxX + 2500 ||
      b.at.y < overhead.minY - 2500 || b.at.y > overhead.maxY + 2500) {
      throw new Error("Low-bridge paint needs real overhead slab and adjacent floor anchor");
    }
    decals.push(floorDecal(floor, "low-bridge", "Low bridge approach chevrons", "chevrons", b.at, 2200, 950, b.rotationDeg, "pavement"));
  }
  if (new Set(decals.map(d => d.id)).size !== decals.length) throw new Error("Duplicate Right of Way marking ID");
  // Normalize the fields we generate before validating/comparing with saved state.
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const normalized = decals.map(d => ({ ...d, positionMm: { x: round(d.positionMm.x), y: round(d.positionMm.y), z: round(d.positionMm.z) }, widthMm: round(d.widthMm), heightMm: round(d.heightMm) }));
  for (const d of normalized) if (d.normal.z === 1) checkYardFloorDecal(m, d);
  const old = siteOf(m).visualContext?.decals ?? [];
  const next = [...old.filter(d => !d.id.startsWith(PREFIX)), ...normalized];
  return canonicalJson(old) === canonicalJson(next) ? m : apply(m, { type: "set_site_visual_context", decals: next });
}

const image = (name: keyof typeof PNG): string => "data:image/png;base64," + PNG[name];

// Small original, offline transparent PNGs. Text is in the pixels, not just the decal label.
const PNG = {
  stripe: "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR42mP8/6D1IwMDAwMTAxQAADQeA1mbRORyAAAAAElFTkSuQmCC",
  chevrons: "iVBORw0KGgoAAAANSUhEUgAAAHgAAAA4CAYAAAA2PDy+AAABE0lEQVR42u3cwU3DUBREUTN7OqEISqcIOqEAaCE2+fl+o3PXVjSaq5fMwspxAAAAADjH2yMP/X59/Jz+4M/v92eHleM8WRXuSglybBKs3LmSc6CauJ7uK45yuyVHud2So9xuyVFut2Qr2op2PZOvOMrtlhzldueIcrtzGFlGluuZnGPJBSv3PjmWfUUr9x45lv4Gk7w/x/KRRfLeHFa0Fe16Jud42QWTvCfHywR75XVPjpDbncPIMrJczeQcIbc7R8jtzhFyu3NEqd05rGgr2tVMzhGldueIUrv/ASBK7ZVrZBlZrmby9f5LsFLvL/eyYKXOkHtJsFLnyD0tWKmz5FrRVrSrmXy9DwtW6ky5AAAAWMQf+vu8aZ5pQbQAAAAASUVORK5CYII=",
  slow: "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",
  oneway: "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",
  noped: "iVBORw0KGgoAAAANSUhEUgAAAKAAAAA4CAYAAAB6+vMDAAAH+0lEQVR42u2de1DU1xXHP8tjYd0uDxMVUMQEQS2KkOKDgq+iUcBoohjxUcWoEVtjHbU1aaZp05rUmOrUWBM11aBWJZg2hPqYGI3vqIiCRAWLIMoKJMo7vF/9A3eF7AK7sNR05nxmdubu3nPv3nPP93fPvb8dfihoRvk3nzciCF2MutdEha6sEOEJj1OINs0/8ApaJbMidDkZ5zboywrd6ifiEx6HCK1kKoTHiQhQEAEKIkBBEAEKIkBBEAEKIkBBEAEKIkBBEAEKIkBBEAEKIkBBEAEKIkBBEAEKIkBB6BQ2bVX+9Y1wZoQPASDleh7hL+3S161aHMzKRcEAhMzeQXrm/UeqtlIQETaYF8OH8GOvnqhVSgqLK7h8LZcdHydx/srddgfW/Lt1lJVXo80rIf7oDXbGXaaisrZVWx31DY30DXzHwK6xEWpr6ykuq+J2TiFHT99ib3wKZeXVbY7BWL8AY0Y8xbL5I/F+ugfOjiqqq+soLq0k95sypi7eA8C1o7/C2VHVru9jZn7IrewCo99fXllDRlYBez5NJvbfqUbHGhYVw9W0/BbtujupSD70CjY2TWvOwePpLPltvEXibYrvHRJgc/x8XAkd682Rk/9pu0MbK3aun05IkCe3c4qIXBbLzawHTBjVn02/n0zoWG/e+eAU78WcN/kqCYuKITU9n6CAfuzZOIPXfjGWcYGeRCzdS2Ojoe33J98Y4QtiSMu8z9BBrvxhRQi/Wz6O+RH+zF0RR+adQqNjaK3f58YPZOtbz1NQVMG8VQdIy7iPa08Nw/368PMX/PV2g5/dpC+PD+7Prg0RAGzZfYG3t5xsdw5uZj1gxcIgXpkfiJ+PKwqFgv0JV02awxcm+ujFB/DsKC8cNPaUllV1Kt6m+m6RFPyb6NFYWSnatFm5MJiQIE8Afv32EVLT86muqePg8XS27U0EYM3SMQQP62fWUt3YCGcvZfPF2QwARvq7E+Dbp1PLf01NPZeuaolcFkv+/TL6ujnx0bsRLQJlCktmDwcg8aqWlOt5VNfUka0tIu7g1zy3cLfF0lVVdR1b/3FR/35G+GCT20aEDdZnEQCl0pop4wd2Ot6d9d3kmS4qqcT7qSeZNsmnVRtrKwULZjwDQN63ZVxIbplqDxz+Wl9eNDOgQ0HI/bZMX+7j4mCRwJaVV7M/oSmdeXp0J2zcALPau/VqGkfwMA+mThiEyt62y/ZMxaVVNDQ0LftODiqT2nj1ewLfgS4A/D02iXv5pU0CDhvSqXhbwneTBbh5V1PKXP3yKGxtrY3aeHo8gYPGHoBsbZFBerx7r1g/ec8MdutQANx6avRl7cOJtASpzdLrCD93s9revVcMgEZtx/trp5J2bAX/2jaH5VGBdHdSWVSAzo4q/aqUeafApDbN95GfHb3BwePpAAT49qZfH+cOx9sSvpsswP0JqWRri3B3dWTu835GbRwd7FtcQcY27roU0NzWFBQKCArwYEKwFwAXknNIStUa2B2OieLexVf1r90bZ5i8CupwMjK2tvr92+4L1Dc8utpsba0Z4efOmqVjOBG7GJceGouIz97OhiVzmlJeRWUtm03YR1tZKfSrWHrmfTKyC0g4nmaQmjsSb0v4bvIhpL6ugfVbT/P+2qksX/BT/nnkmoFNSWlViyvVWIrWqO0MbNvjcEwUAN9V1JCVU0j85zfYEZdksMKacwj5Prpx6dKcOf0eO3uLqYv2sGT2cEKCPOmmepSGnnTuxuJZAfzpvROdEp9uDqDp9L76rcOkprfvZ3CAB64Ps8ZnX6TpT7h3c4vp6+bE9FAfNnx4xmAuTYm3JXy3MWcSEo6l8ct5I/Hx7sXMyb4G9Zl3Cigtq8JBY49HbyeD+r69nfTp48q1XLNOwR0RlTkMHeSiLyem5JjdPvl6LtGvx6NUWhPo35fFs4YxLvBpANzdnDo9vrCoGLT5pWx4PYwJo/qz+Y9TqKtr4NCJm+0cPh6l3zXRo1kTPbplTNycGOHnzoXkHLPjbQnfzTruNTbCug9O6+8rGUuxMZ9c0W9OR/q33EtND3203O+IS/rB3AzVqO2InNI0wVl3C9sNansn61MXb7PsjQT9Z3nNDk6doaCogpVrD1FWXo21lYJ1r05CrVK2aq9WKQkd6w3Au9vP0HvEuhavnLySNtNwe/G2hO9m/xLy5VeZJF7Vtlq/ccc5TpzPAmD9a6EMGeCCUmlN+LgBRD/cv/xl+xnOJGY/duHZ2loT4Nub2M2RuPTQcOdeMVGrP6GursGsfnZtiGD1y6Pw83HF2VGFWqVk1pSh+lsn++JTLDbmwuJKdn58WS+KhZGt300I+9kAfUpMTDGM2aWHcZwcMhB7O5sOxbuzvtt0ZBL+vOUkn26fa7SutraeeSsPMHOyL9NDfYjbEkm3bkqKSio5dfE2O+Mucy7pTpeJqvleSUfQ9G1ka4sM7Gpr6ykqbfol5M1NX7IvPoXvKmrM7vd2ThHjgz2ZN80fdTcltrbWFJdUcvRMBpt2fsXNrAcW9XHrvkReevEnaH5kR/Sc4Xx04LLx0+/Dla2uvoHk64ZbnkupWqZN8kGjtmPiaK8OxbuzvsvTsYTHgjwdS/hBIAIURICCCFAQRICCCFAQRICCCFAQRICCCFAQRICCCFAQRICCCFAQRICCCFAQRICCCFAQRIDC/7EA1b0mKqDlv1EXhK5EpzV1r4kKG2MVgvC/osWzt3R/IScIXYku6wL8F3dkdFAd/ei+AAAAAElFTkSuQmCC",
  checkin: "iVBORw0KGgoAAAANSUhEUgAAAKAAAAA4CAYAAAB6+vMDAAAFjklEQVR42u2dbVAUdRzHvwsXB+0tXCdwIJBgJRQQ4APjaGjqOCDaGEJqBxo4EyM6QpY8OOMLXvQAlGPhDETGWKE8iRqKAhnygocyIeRpgilNEhRlJOE4AR+iF3jgeqBMsXu3zu/z6va/3C7f/37u99//7nIweAjd9fIREITAsOpARv+aIfEIY4ooe7jhpcUfUK8QgvN7zd6x14y++pF8hDEkNKOuIIwJCUiQgAQJSBAkIEECEgQJSJCABEECEiQgQZCABAlIECQgQQISBAlIPD3IhN4Ba2WBdas8EeDvCm93NVTKZ2Epl6FfO4xLf/Xi3IUrOPljG5rbu3nvqy/ZDgc7bmw5eV8FDuSfN9i+5xw1fsiJ4rUtDs3C5c6/J93W42hovYo1W74zSh6OlePwF+sxz9tprE03eAcRcYX4pbFzSr//k/bz6PqRESA48hs0tXUbbOvPqnhYWJhP2q8mL6BmrQ/27FgGG87SYJ1KaQWV0gnzX3XC9s0LEZdcgqLSFpP+tAqZh2PlyE3fgLleM3nyhccV4vwU5fsvMAyQGLMU4XEFT1cF/HDXSkS9NW/KP29l9YxJyydkHo6VI2//Bvh5jss3cPsOIt4TVj49ry90w0I/F/zccOXpEDAybK7Bweru0WJfdg3O1l5CT68OSs4S/j7O2LTODwH+rqKGnmw4N0YeTiFHXrqhfOFxBahr6hKtTxJjliIk+pD0BeQUciRsXcJr6+i8hTejc3Djpm6sradXh1OV7ThV2Y7Vyz0gM2dMsvIJmYdTyJGfvhG+no48+TSxBahv7hI1p7+PM5YvegFnay9KW8A3VngYnCMlpJTxDtajnDrbZrJDr1B5rDk58vdvhO8r4/JpdcMIjysUVb5rN7RwtB+dlCRuXYLKny5iZETCAr62gD/8dHb3ofr85f8/bO5cgeSdK6ZnCH7MtrbtKUbxmd8EzxMbuQgymRlPPk1sAX5tuSrqB+zz7BqkJAWBYQAvdzVWL/dASYV4BWHarwO6ONrwlpvbrkv6OpVQeR6V7+0d4ssHAM3t3ThdOS5cfHQAzM0Y6QporZDzlgd0w5IWUIw8g0P30D8wZLSMaVlVuP/P6Lj7ousMhAV7S3cI7h/gHyAFKxd05jrRhejpnAULledh7GewKMrQIGxbLi529Iou4B+Xb+Lo6RasXzMq3vvvLsax8lZpVsDOa328ZW8PtaQroFB56pq6eCf79rYKHMnQYPbzKqPk3HugGnfv3gcAODvYYFOIrzQFrK7r4C07O9gYnMhLCaHylFS0YddHp3kSqm0VKMrUwM3lOfE/aN19yDl+YXySFLUIZiKcC067gCcr2tCn5Z/PpCUFwX4GO+l7Vi9zx9qVL5ukgELmyT/ZhPiPSyeU0NVZfAnTD9bi9uBdAICdiuVNlCQjYL92CJ9mVfHaZjkrUfptJCJCfOFoz0EmM4OdikXwMnfk7d+Ir1JCYD3B/VVTQOg8eScakfAJX0IHOw5HvxRfwp5eHbIL60TdpyC34g4eqcccN1tsDvXjdWpqUpBJSPWka4qzAz7D8J17ouXJLW4cray7V4FhxrdflKlBaMxhdHTeEq1vMnLO4Z11fqIVBMFq7O60ciSllqNfO7XLC4MPSr+pInSe3OJGJKaU8Sqhoz2HogwNZjkpRa34mYfOSbsC6sk51oDjZa0IDfZCwAJXeLmroVJaQW4hg3Zg/Pm5E2cMn58zRYTOc/j70UlA6oM7EwAwU22NokwNwmJy0dElTiX8uqAOWzbMh52KFXxf9AWVhFGgL6gkTAISkCABCRKQIEhAggQkCBKQIAEJggQkSECCIAEJEpAgSECCBCQIEpAgAQliegRk1YEMwP836gQhJHrXWHUgI5toBUGIBe8vj/WP5xOEkOhHXQD4FzQtWncpew96AAAAAElFTkSuQmCC",
  office: "iVBORw0KGgoAAAANSUhEUgAAAKAAAAA4CAYAAAB6+vMDAAAFXElEQVR42u2da1BUZRjH/8suu6yHhWUNFmUVVG7eUENJLUgkAi/kvdBRR5sujmaOlQ45NjhTH0QzZ2rKqbxkzpiXrCFgFAFtEpwaZdQIWQwdTRSQxLisCAL1oWH1ZS844gpH/r9P+z7nwjvn/M7znPfdswcF7sNSlf0vCHExkjFB0f5ZQfFId4qouj8Q8uy7PCrE5fxZsMX6WdGe/Sgf6Q4J3XgoSHdCAQkFJBSQEApIKCAhFJBQQEIoIKGAhFBAQgEJoYCEAhJCAcmTg6ond25gfz2SkyIwIXIggkw+8PHywJ3mFty8dRtnz1cgN78MGblmtLS2OdxHYeYK+PvqHujvnSm+jumvfvtItrW3/Yatefh63ymH+5C0asyeMhzRUUEYGWaEQd8HHhoV6uqbcOmvGvx29ioycs0oKq18ZH2kgPY6pXLD+rdisfTlSKiUYpJ2d1dCJ2kQZPLBzBeHYc2bMViZmoHComuyzgQLZozC+pWx8NZ52Cwz6LUw6AMwNiIAKxaPx6oNmfj+8B8swS6RT+mG3Vvm4fX542zks0dggB6Hti3A5IlDZHsSPnovHpvXTbErnz20WneWYFexdlkMJo0fJMTyCi7ik+35KCmrhqekRkJMCNatmAQfb601K37x4UuYvGAHrlfVOd1/Z2XQVds6Ysncp7F0XqQQq6yux9YdBTh28hKqayzQ6zwQNcqERbPHIDoq6LH3sdcI6NdXwmvJY4VYbn4Zlq45hLa2/3+419Tcgr3p53CupBJZOxfD3V0JANB5avD2kglIScuWzcHXeWqwdlmMELtS/g9mvrEHN25arLHqGguyjpci63gppk0Oh0qp4CjYFSS9MBQatXhNpG7Ns8p3P8UXqrA/s0iIzUwYBqWbfE5OUly4Tdldu/GIIF9Hso6ZkZ5TwhLsCp4ZM0Bomy9W43L5LYfrH/65FAtnjb6XUSQNhoca8bu50nGJWh2HDavj7C5bvj7d6cntyrb2eG6cWE7LK2uRf+pyl47ho+5jr8qAAX5eQrvs8k2n61+8UmMT62/0ks3VP6Cft9AuMleht9GjBPSU1EL7duNdp+tbGpvt3lfJBa8OfW2wNPU6AXtUCW6wiEL16WS6QdKqbWL1DU2yGQXXdeirp9T1i0duo+AelQGv3xCnUIKD+jpdf0igwXYfnUzD9CTKK2qF9shwI0twd/LrmatCO2ywLwJNeofrJz4fKmY/SxOKL8jnPir/9BWhbfL3thmYUMDHSEaeGU3NLda2QgGkroqDws7MytBgP7wyPUKIpR8tQWubfF70lZFnRm39HSG2KSURfn0lh9tMiw3DjPihFNAV3Pi7ATv2nxZiCTEh2LV5LiLC/aFWK2HQa5GcFIEDn8+HWq0Ust+n35yU1cGvq7+DzV+eEGKBJj0O716ChbNGo5+fDiqVG3wNEqbGhuG7z5Lx1cZZ8HrAr+w4CHkI0rb9gpFh/sJXTvHRwYiPDna4TUtLG1amZuBaZZ3sTsCug4UIHfQUFs8ZY435++qQlpL4cIMQJ/OAADA4+mOhyjADdpSptQ2L3jmInQcKH6icXq2oxbzle5Fzoky2WeD9TdlISctGXYdy7IjGTqanmAG7yN27rfhgSw627zuF5KQITIwMRKBJDx8vrfV5wHPnK5BbUIb0oyVOnweUC3t+OIMfjxRjztQRiB4XhBFhRhj0WmjUKtQ33Hse8Kcc8XlAucMXVJJugS+oJLwHJIQCEgpIKCAhFJBQQEIoIKGAhFBAQgEJoYCEAhJCAQkFJIQCkidIQMmYoADEf6NOiCtpd00yJihU9hYQ8rgQfnHb/ng+Ia6kveoCwH+/18So3Jw4mAAAAABJRU5ErkJggg==",
  bay1: "iVBORw0KGgoAAAANSUhEUgAAAKAAAAA4CAYAAAB6+vMDAAADgUlEQVR42u3aXYiUVRzH8e8x21R6gT3CgnphoNalXWy1KBJ6VazYRSjZKWK3haw0AwMRkYq8ENFBEl9bI3jUYEmslghaVi9KCgSXgmClLoRdL3KfUpEUUR4vemY5/n3mrYtYZ34fWJZzzjNn5mF/c875zyyIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiMh/4O7HF52lyRgwt8LwDeAv4HdgGDjsfLhY57zngYWme8D5sDofnwn8AiyIxkeATufDrYL5FgNngQei7l3Oh011vp4HgaeB5flPF/BQdEm/8+GN+zmA05rwTTUDmAMsAz4ARrM0WV7HH7urIHwAK7M0eQzA+XAd6AOyaHwxsLFgvmnAIRO+P4BtDdxLL/AD8BHwnAlfU2jGAFoPA5/ngajm1SqBXj25ZfhwGjhsrvkwS5P5pu8doDPOJNDnfPhHG2/zBfA954NzPjigA9hvxucBT1RZ/dqANQ2E831gPGrPAvZF880DPjaP+dT5cKrB+7oJnAG2Ayvy3wrglD7U+vAnUCoYaqvysG6gPWr/DPwdtZdmafJ49BxXgTfNHM9naVIO8V7gkWhsPA9to/dyxPmwxPmw1fkwnJ9vFcApXqDMBt413RPAaAMr3DHgK1OsBROOQeC4edyeLE16gFWm/y3nwxVtuM0bwFKWJlmWJhlwCXjbVMV9zocbFQLbDrxgzmpfAgN1nBE35OEu6wD6zTVfOB++VtRatwjZDXxbZfxlsz2fcT6MA0PA5ah/YZYmz5pVcKJgtbUr7wbFrLUDuAU4mX+mVs/2O5CH66bZhgtXQefDMWCwwtwbnQ+XFLPWqoJnAz15BTlZIACvFWy/i4BnCrbfu8IYWZNXzNY64Jrp+875cFQRa70qOHU+fAYcKdhqLRvKn5wPY1H7eyAuHrw5L5afcwy4YLp/VLxqm97E93betOeb1c8Br5hruvJChhoV80lFRytgLU+atv2udpkNZZ2688pZtALeKw/HKuB1M/Rrje23Xm38+9XcAcVHASwrZWlSqnHNwSikM4CXzPha58PxCqHeCWwy4T3wP7yZuoFvqlzSm6VJb9Re73zYqy14arkNbHY+DEV9LwKPRu1r3PuRS+xowVlxgdYvBbBS4K4A54BPgKecDzsKConYiWr/peJ8GAF+qzGHiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiISEu4A6Tk7k/dhH0xAAAAAElFTkSuQmCC",
  bay2: "iVBORw0KGgoAAAANSUhEUgAAAKAAAAA4CAYAAAB6+vMDAAAEE0lEQVR42u3abYhVRRzH8e+4tahUhmMoJKSw2wNl9MBWQkS9LIQtMKWaJAyjMsxIK3qV0JuwWqJIy0qCowZboSERaNaLFIMgqQgyLYLdXqSn2lpUzDq92Lkx/Tv3YZddu/fu7wP74sycO+fMnt/OmZm7ICIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiY+Ba8aaLPBsAzq9SfQL4GTgE7AE2OR9+bLDdg0C3Ke53PiyJ9dOAL4CupP4A0ON8OFXS3hXAZ0BHUvyc82FNg/dzCXBT/Lks9nk6MAwcBj4ENjgfvlcAmyeA1jDQ63zYU6fNhcC+KoGe43wYiufdGIOd/u7WOh+eNe1NAfYDPUnxYeBy58OxBvrYBXzbQP+OAyucD1ta8VlOmQSj/FnAmzEQtdxdpXwqsOSfv1gfPgY2mXPWFXk2z5Q9ZMJXxKAcG+f+TYv9u1oB/P884nxwzgcHzAY2mPq5wEU1RptOYOkowrkWGEyOpwMvJ+3NBZ42n3nN+fDRGPqWA08BC+J1uoHN5pwOYLUC2AxzCh9+AvpKqjprfGwRMDM5/hT4JTm+vsiz+ck1fgPuN23cXORZJcQvAWcndYMxtKPxVwz1fOfDOufDV86H486HQ8C9wCfm/KsUwOaYH84CHjbFR4FvRjHCbQV2mLlyMEHfCWwzn3uhyLPlQK8pf7AyhxzFH9J3zoeVzoffS+qKOA9t+fl8uwSwr8izosizAjgCrDSLiBXOhxNVAjsTuMXM1d4B+huYI66K4a6YDbxuznnL+fDeBPT5PHP8pQLYnJ4H3q9Rf4d5Pe9zPgwCu4Ffk/LuIs+uMyPR0ZLR1o68qyZglJ8T7zu1UQFsTk8C24s8O7PB129/DNdJ8xouHQWdD1uBnVXaXu18ODLO4ZsR7+vcpPjVMS5wFMAJWAXPApYDJ9MFArCs5GFeCFxb8vr9VxgTS+OK2XqAkf3G1AfjvTdX5NkFwF7gmqR4R9zyQQFsjlVw7nzYDLxR8qq1bCj3Ox8GkuNdQLp48Ga+WLnmAPCDKd47zuHriavzS9P5JXC78+GPVn1eZ7Txq/egOZ5nHqgD7jLnLIwLGeqsmLef5pX9bUDGyD5gxXrg8bgiblntPAe82Bzb72pvsKFs0KK4cj5d4XsUeDsJ3yngPufDY60evrYcAWM4eoF76mxTLBvjJToZ+Wpu4wT3o4ORDe10w3sIWOx82N0uz6tdAthX5FlfnXNeSR7uVGCxqb/T+bCtShjWA2tMeCd622MB//22ZQawq8izavPfltuMngzbMH8CT5hR41bgnOR4uGTLJbWlZK7YhSiAVQI3BHwOvAhc6Xx4pmQhkXq31n+pOB8OAF/XaUNERERERERERERERERERERERERERERERERkUvgbwmYqP5xLMmEAAAAASUVORK5CYII=",
} as const;
