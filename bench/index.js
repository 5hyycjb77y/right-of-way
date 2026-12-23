// Tideglass · game dimensions in millimetres, native Z up, Y across the bench.
// This adapter accepts only the puzzle dimensions. No scene meshes or renderer
// state can vote on the answer.
import {
  checkStraightMove, linkedMoveBounds, isMoveAnswerCurrent, partDefinition,
  partBaseMm, partPrimitives, partPieces, penetration, beamOf, prove,
  trestle, convert, railTemplate, canonicalJson, sha256HexOf
} from "./mutiny.js";

export { isMoveAnswerCurrent };

// The native template was made by MutinyBIM planCommit(create_level,
// place_part) with two synthetic box parts. Produce a new isolated snapshot
// per check. An unknown link is modelled explicitly, never dropped silently.
function bodyPair(modelId, moving, obstacle) {
  const base = railTemplate.elements;
  const elements = { L1: base.L1, L2: base.L2 };
  for (const [i, [id, [x, y, z], size]] of [moving, obstacle].entries()) {
    const typeId = id + "-type", key = i === 0 ? "tray" : "post";
    const source = base[key + "-type"];
    const definition = partDefinition("Tideglass", {
      ...source.definition, typeName: id,
      geometry: [{ kind: "box", center: [0, 0, 0], size }],
      symbol: [{ kind: "rect", center: [0, 0], size: size.slice(0, 2) }]
    });
    elements[typeId] = { ...source, id: typeId, definition };
    elements[id] = { ...base[key], id, typeId, mark: id, position: { x, y }, offsetMm: z };
  }
  return { ...railTemplate, modelId, elements };
}

function rail({ width = 140, offset = 0, post = 160, edge = 58,
                depth = 100, postDepth = 40 } = {}) {
  const values = [width, depth, postDepth, offset, post, edge];
  if (!values.every(n => Number.isFinite(n) && Math.abs(n) <= 1e6)
    || Math.min(width, depth, postDepth) <= 0) throw new RangeError("Invalid rail dimensions");
  return bodyPair("tideglass-rail",
    ["tray", [0, offset, 300], [depth, width, 60]],
    ["post", [post, edge + 20, 300], [postDepth, 40, 180]]);
}

// A standalone snapshot for the editor. The explicit path check belongs in
// the separate receipt. Do not export an incomplete inventory as complete.
export function shuttleModel(options = {}) {
  if (options.missing) throw new Error("Restore the missing post body before exporting");
  return JSON.parse(JSON.stringify(rail(options)));
}

function diagnostic(reason) {
  return { verdict: "Not proven", start: null, end: null, witness: null,
    penetration: null, basis: null, coverage: [], reason };
}

function straight(model, partId, obstacleId, axis, travel, missing, pin) {
  if (!(Number.isFinite(travel) && travel >= 0 && travel <= 1e6)) return diagnostic("Invalid stroke");
  let links = [];
  if (missing) {
    delete model.elements[obstacleId];
    delete model.elements[obstacleId + "-type"];
    links = linkedMoveBounds([{ modelId: obstacleId, elements: [], revision: "unloaded" }], true);
  }
  const spec = { partId, kind: "slide", localAxis: axis, fromMm: 0, toMm: travel };
  const answer = checkStraightMove(model, spec, links);
  const contact = answer.contacts[0];
  const start = contact?.enterMm ?? null;
  const end = contact?.exitMm ?? null;
  const witness = !contact ? null : (pin != null && pin >= start && pin <= end ? pin : (start + end) / 2);

  // Measure the actual convex overlap at the witness with Mutiny's independent
  // static SAT routine. Closed contact with zero penetration still blocks.
  function piece(id, d) {
    const p = model.elements[id];
    const at = { ...p, position: { x: p.position.x + axis[0] * d, y: p.position.y + axis[1] * d } };
    const draw = partPrimitives(model.elements[p.typeId], p);
    return partPieces(at, draw.prims, partBaseMm(model, p) + axis[2] * d)[0];
  }
  const overlap = contact ? penetration(piece(partId, witness), piece(obstacleId, 0)) : null;
  const verdict = { clear: "Clear", blocked: "Blocked", "not-proven": "Not proven" }[answer.state];
  return { verdict, start, end, witness, penetration: overlap, basis: answer.basis,
    coverage: answer.coverage, reason: answer.unresolvedEvidence[0]?.reason ?? null, spec, answer };
}

export function sweep(options = {}) {
  const { travel = 320, missing = false } = options;
  let model;
  try { model = rail(options); } catch (err) { return diagnostic(err.message); }
  return straight(model, "tray", "post", [1, 0, 0], travel, missing);
}

// Only the rectangular lifting lug and its bracket belong to this proof.
// The curved pipe body and rigging are deliberately outside that scope.
export function lift({ shift = 0, missing = false } = {}) {
  if (!Number.isFinite(shift) || Math.abs(shift) > 1e6) return diagnostic("Invalid bracket shift");
  const model = bodyPair("tideglass-lift",
    ["lug", [1600, 1500, 1000], [100, 220, 120]],
    ["BR-01", [1600, 1500 + shift, 1270], [200, 140, 40]]);
  return straight(model, "lug", "BR-01", [0, 0, 1], 500, missing, 220);
}

// The new beam is a new body, even when the visible dimensions match.
// This is a synthetic native replacement. It does not parse or certify IFC.
export function withdrawal({ west = false, beam = "A", missing = false } = {}) {
  const obstacle = "beam-" + beam;
  const model = bodyPair("tideglass-pump",
    ["pump", [0, 0, 450], [400, 400, 900]],
    [obstacle, [600, 0, 905], [120, 400, 200]]);
  return straight(model, "pump", obstacle, west ? [0, 1, 0] : [1, 0, 0], 1200, missing);
}

// The rational prover reads shortest decimal spellings. Dividing by the
// library's scale keeps e.g. 87 mm at 0.087 m instead of 0.08700000000000001.
const mmPerMetre = convert(1, "m", "mm");
const metres = mm => mm / mmPerMetre;

// The four adjustable dimensions define 16 corners. The kit removes variables
// that cancel in each affine inequality, so most claims need fewer evaluations.
// This proof concerns bolt edge allowance only. The beam check uses separate,
// fixed span/load cases, never the entire geometric adjustment range.
export function table({ material = "clay", thickness = 40, nudge = 100 } = {}) {
  if (!["clay", "oak", "glass"].includes(material) ||
      !Number.isFinite(thickness) || thickness <= 0 || thickness > 200 ||
      !Number.isFinite(nudge) || nudge < -100 || nudge > 100) {
    throw new RangeError("Invalid table dimensions or material");
  }
  const ranges = { length: [1, 7.4], width: [0.4, 1.2], inset: [0.1, 0.6], b_nudge: [-0.1, metres(nudge)] };
  const checks = prove(trestle, ranges);
  const binding = checks.find(c => c.claim === "x_B + r_B <= xmax - r_B");
  const edge = binding?.worst?.marginMm ?? null;
  const claims = checks.filter(c => /^[xy]_/.test(c.claim)).length;
  const proved = claims === 16 && edge !== null && checks.every(c => c.proved);
  const name = material === "clay" ? "fired clay" : material;
  const test = (length, inset) => beamOf({ length, width: 0.7, inset, thick: metres(thickness) }, name);
  const long = test(3, 0.15);
  const demo = test(2.6, 0.25);
  return {
    edge, stress: long.stressMPa, sag: long.sagMm, allow: long.allowMPa, limit: long.limitMm,
    safe: proved && long.ok, holds: long.ok, proved, span: long.spanMm,
    corners: 2 ** Object.keys(ranges).length, claims, demoStress: demo.stressMPa,
    demoSpan: demo.spanMm, binding: binding?.form ?? null,
    receipt: sha256HexOf(canonicalJson({ ranges, thickness, material, long, checks }))
  };
}
