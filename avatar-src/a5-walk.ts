// Rung A5 check: the walk binding for the six sample crews, then the game's own walk helpers (resolveGroundHeight,
// resolveHorizontalSlide from moves-answer game-walk.ts, unchanged) driven down six little test lanes, for a walker, a chair
// user on the plain controller, and a chair user with the kerb probe (avatar/walk.ts chairSlide).
// Writes avatar/checks/a5-walk.json and .md. Run: zsh avatar-src/a5.sh
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { resolveGroundHeight, resolveHorizontalSlide } from "../../../moves-answer/packages/bim-viewer-3d/src/game-walk";
import { SAMPLE_SPECS, type CrewMeasures } from "../avatar/spec";
import { chairSlide, walkBindingFor, type WalkBinding } from "../avatar/walk";
import CHAIR from "../avatar/wheelchair.json";

const outDir = process.argv[2] ?? "../avatar/checks";
const glbPath = process.argv[3] ?? "../avatar/assets/crew-lod0.glb";

// ---- measures from the GLB's rig extras (the same JSON the runtime reads)
function glbMeta(path: string): { measures: CrewMeasures } {
  const b = readFileSync(path);
  const len = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + len).toString("utf8")) as { nodes: { extras?: { avatar?: string } }[] };
  for (const n of j.nodes) if (typeof n.extras?.avatar === "string") return JSON.parse(n.extras.avatar);
  throw new Error("no avatar extras");
}
const meta = glbMeta(glbPath);

// ---- seated eye, rig vs formula. The rig number ran in the lab (18 Dec, lab.html?mode=look, SAM): head bone 1.547 m
// standing, 1.244 m in the sit clip (drop 0.303 m), head tilt 7.9°. Rig seated eye ≈ standing eye − drop.
const SAM_HEAD_DROP_M = 0.303;

const bindings = SAMPLE_SPECS.map((s) => {
  const b = walkBindingFor(s, meta.measures);
  const standing = walkBindingFor({ ...s, mobility: { mode: "walking" } }, meta.measures);
  return { name: s.nameTag, statureMm: s.body.statureMm, mode: b.mode, config: b.config, stairs: b.stairs, standingEyeM: standing.config.eyeHeightM };
});
const ranked = SAMPLE_SPECS.map((s) => { const b = walkBindingFor(s, meta.measures, { match: "ranked" }); return { name: s.nameTag, mode: b.mode, config: b.config, stairs: b.stairs, standardised: b.standardised }; });
const sam = bindings.find((b) => b.mode === "manual-wheelchair")!;
// ranked vs casual across bodies in the chair: SAM's spec at the stature and body-form ends (ranked should not move)
const samSpec = SAMPLE_SPECS.find((s) => s.mobility.mode === "manual-wheelchair")!;
const chairSpread = ([[1480, -1], [1480, 1], [1700, 0.2], [1930, -1], [1930, 1]] as const).map(([statureMm, form]) => {
  const s = { ...samSpec, body: { ...samSpec.body, statureMm, form } };
  const c = walkBindingFor(s, meta.measures).config, r = walkBindingFor(s, meta.measures, { match: "ranked" }).config;
  return { statureMm, form, casualEyeM: c.eyeHeightM, rankedEyeM: r.eyeHeightM, casualRadiusM: c.collisionRadiusM, rankedRadiusM: r.collisionRadiusM, rankedStepUpM: r.maxStepUpM };
});
// the chair's own hull (read: wheelchair.json): width from the hands on the push rims, length from the back of the drive
// wheels to the front of the knees and feet
const chairHullMm = { width: 2 * CHAIR.occupant.handsHalfWidth, length: CHAIR.chair.driveWheelDiameter / 2 + CHAIR.occupant.kneesFeetX[1] };
const seatedCheck = { formulaM: sam.config.eyeHeightM, rigM: Math.round((sam.standingEyeM - SAM_HEAD_DROP_M) * 1000) / 1000 };

// ---- test lanes: x forward, z across, y up; floor top at y 0; the player starts at x 0 heading +x
type Lane = { id: string; what: string; boxes: [number, number, number, number, number, number][] }; // x0 x1 y0 y1 z0 z1
const STEP_RISE = 3.0 / 17, STEP_GO = 0.28;
const stair: Lane["boxes"] = [];
for (let k = 1; k <= 17; k++) stair.push([2 + (k - 1) * STEP_GO, 2 + k * STEP_GO, 0, k * STEP_RISE, -0.6, 0.6]);
stair.push([2 + 17 * STEP_GO, 12, 0, 3.0, -0.6, 0.6]); // mezzanine floor, solid below
const wallWithGap = (gap: number): Lane["boxes"] => [[2, 2.15, 0, 2.1, -4, -gap / 2], [2, 2.15, 0, 2.1, gap / 2, 4]];
const LANES: Lane[] = [
  { id: "stair", what: "stair, 17 risers × 176 mm, 280 mm goings, solid below (A3 ST1's rise)", boxes: stair },
  { id: "bench", what: "crew bench 450 mm high, 400 mm deep", boxes: [[2, 2.4, 0, 0.45, -1.5, 1.5]] },
  { id: "table", what: "table top 720-760 mm, no legs in the lane", boxes: [[2, 2.8, 0.72, 0.76, -1, 1]] },
  { id: "thr10", what: "threshold 10 mm", boxes: [[2, 2.1, 0, 0.01, -1, 1]] },
  { id: "thr15", what: "threshold 15 mm (over ADA 404.2.5's 13 mm)", boxes: [[2, 2.1, 0, 0.015, -1, 1]] },
  { id: "door750", what: "wall with a 750 mm gap (D2's clear width, A3)", boxes: wallWithGap(0.75) },
  { id: "door600", what: "wall with a 600 mm gap (narrower than the 680 mm chair)", boxes: wallWithGap(0.6) },
];

function build(lane: Lane): THREE.Object3D[] {
  const mat = new THREE.MeshBasicMaterial();
  const mk = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.updateMatrixWorld(true);
    return m;
  };
  return [mk(-5, 15, -0.2, 0, -6, 6), ...lane.boxes.map((b) => mk(...b))];
}

/** The highest box top under (x, z) — what the body is standing in, for the "inside an obstacle" flag. */
function topUnder(lane: Lane, x: number, z: number): number {
  let t = 0;
  for (const [x0, x1, , y1, z0, z1] of lane.boxes) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) t = Math.max(t, y1);
  return t;
}

type Who = "walker" | "chair, plain controller" | "chair + kerb probe";
interface Run { lane: string; who: Who; endX: number; endFootY: number; maxFootY: number; insideM: number; insideRiseM: number; kerb?: { part: string; surfaceM: number }; verdict: string }

// the controller's loop (game-walk.ts update, read): slide, then snap the foot to the ground; 60 Hz, forward at walk speed
function drive(lane: Lane, who: Who, b: WalkBinding): Run {
  const colliders = build(lane);
  const cfg = b.config, dt = 1 / 60;
  let footY = 0;
  const eye = new THREE.Vector3(0, cfg.eyeHeightM, 0);
  let maxFootY = 0, insideM = 0, insideRiseM = 0, kerb: Run["kerb"];
  for (let i = 0; i < 60 * 6 && eye.x < 9; i++) {
    const want = new THREE.Vector3(cfg.walkSpeedMps * dt, 0, 0);
    let d: THREE.Vector3;
    if (who === "chair + kerb probe") { const r = chairSlide(eye, footY, want, colliders, b); d = r.delta; if (r.kerb) kerb = r.kerb; }
    else d = resolveHorizontalSlide(eye, want, colliders, cfg.collisionRadiusM);
    if (d.lengthSq() < 1e-12) break;
    eye.add(d);
    const g = resolveGroundHeight(eye, footY, colliders, cfg.maxStepUpM);
    if (g !== null) footY = g; // the controller eases toward g; the end state is the same
    eye.y = footY + cfg.eyeHeightM;
    maxFootY = Math.max(maxFootY, footY);
    const under = topUnder(lane, eye.x, eye.z);
    if (under - footY > cfg.maxStepUpM + 1e-4 && under < cfg.eyeHeightM + footY) { insideM += Math.hypot(d.x, d.z); insideRiseM = Math.max(insideRiseM, under - footY); }
  }
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const end = { endX: r3(eye.x), endFootY: r3(footY), maxFootY: r3(maxFootY), insideM: r3(insideM), insideRiseM: r3(insideRiseM) };
  let verdict: string;
  if (kerb) verdict = `kerb probe stops it: ${kerb.part} meet a surface at ${kerb.surfaceM} m; eye ${r3(2 - eye.x)} m short of the obstacle`;
  else if (insideM > 0.01) verdict = `**rolls into it at floor level**: ${end.insideM} m inside, under a ${end.insideRiseM} m top`;
  else if (maxFootY > 0.3) verdict = `climbs it (foot to ${end.maxFootY} m)`;
  else if (eye.x < 1.9) verdict = `stopped by the wall rays at x ${end.endX}`;
  else if (maxFootY > 0.001) verdict = `rolls over it (foot to ${end.maxFootY} m)`;
  else verdict = "passes (nothing stops it)";
  return { lane: lane.id, who, ...end, kerb, verdict };
}

const dev = walkBindingFor(SAMPLE_SPECS[0]!, meta.measures);
const samB = walkBindingFor(SAMPLE_SPECS.find((s) => s.mobility.mode !== "walking")!, meta.measures);
const runs: Run[] = [];
for (const lane of LANES) {
  runs.push(drive(lane, "walker", dev));
  runs.push(drive(lane, "chair, plain controller", samB));
  runs.push(drive(lane, "chair + kerb probe", samB));
}

const probeHeights = (eyeM: number) => (eyeM >= 1.0 ? [eyeM, eyeM - 0.45] : [eyeM, eyeM + 0.35]).map((x) => Math.round(x * 1000) / 1000);
const out = {
  kerbBands: samB.kerbBands,
  generated: new Date().toISOString(),
  labels: "binding numbers: see basis in avatar/walk.ts · lane runs: ran (game-walk.ts helpers, unchanged, in Node) · kerb probe: game rule",
  bindings,
  rankedBindings: ranked,
  rankedChairSpread: chairSpread,
  chairHullMm,
  seatedEye: { ...seatedCheck, note: "rig: lab sit clip, head-bone drop, ran 18 Dec; formula: walk.ts" },
  wallProbeHeights: { walker: probeHeights(dev.config.eyeHeightM), chair: probeHeights(samB.config.eyeHeightM), chairRanked: probeHeights(walkBindingFor(samSpec, meta.measures, { match: "ranked" }).config.eyeHeightM), source: "game-walk.ts:277 (read)" },
  lanes: LANES.map((l) => ({ id: l.id, what: l.what })),
  runs,
};
writeFileSync(join(outDir, "a5-walk.json"), JSON.stringify(out, null, 2) + "\n");

const md: string[] = [];
md.push("# A5 · walk binding", "", `Generated ${out.generated} by \`zsh avatar-src/a5.sh\`.`, "");
md.push("## Bindings for the six sample crews (avatar/walk.ts walkBindingFor)", "");
md.push("| crew | stature mm | mode | eye m | crouch m | radius m | step-up m | walk / sprint m/s | stairs |", "|---|---|---|---|---|---|---|---|---|");
for (const b of bindings) md.push(`| ${b.name} | ${b.statureMm} | ${b.mode} | ${b.config.eyeHeightM} | ${b.config.crouchEyeHeightM} | ${b.config.collisionRadiusM} | ${b.config.maxStepUpM} | ${b.config.walkSpeedMps} / ${b.config.sprintSpeedMps} | ${b.stairs ? "yes" : "no"} |`);
md.push("", `Game defaults (read): eye 1.65, crouch 1.15, radius 0.32, step-up 0.45, walk 3.2 / sprint 6.5. The table above is casual / free-roam (body-true).`, "");
md.push("### Ranked (match flag: one standard hull per mobility; game rule, design call 18 Dec)", "");
md.push("Walkers: eye 1.65, crouch 1.15, radius 0.32 (the game defaults). Chair users, the seated standard: eye 1.28 (SAM's), no crouch, on the chair's own hull.", "");
md.push("| crew | mode | eye m | crouch m | radius m | step-up m | stairs |", "|---|---|---|---|---|---|---|");
for (const b of ranked) md.push(`| ${b.name} | ${b.mode} | ${b.config.eyeHeightM} | ${b.config.crouchEyeHeightM} | ${b.config.collisionRadiusM} | ${b.config.maxStepUpM} | ${b.stairs ? "yes" : "no"} |`);
md.push("", "Mobility rules stay in ranked: the chair's 13 mm step-up and no stairs come from the chair, not the body.", "");
md.push(`The chair's own hull (read: wheelchair.json): ${chairHullMm.width} × ${chairHullMm.length} mm (hands on the push rims; back of the drive wheels to the front of the knees and feet). The walk controller sees it as a ${chairSpread[0]!.rankedRadiusM} m radius plus the kerb probe's side profile below.`, "");
md.push("Chair users across bodies (SAM's spec at the stature and body-form ends):", "", "| stature mm | form | casual eye m | ranked eye m | casual radius m | ranked radius m | ranked step-up m |", "|---|---|---|---|---|---|---|");
for (const c of chairSpread) md.push(`| ${c.statureMm} | ${c.form} | ${c.casualEyeM} | ${c.rankedEyeM} | ${c.casualRadiusM} | ${c.rankedRadiusM} | ${c.rankedStepUpM} |`);
md.push("");
md.push(`Seated eye for SAM: formula ${seatedCheck.formulaM} m vs the posed rig ${seatedCheck.rigM} m (ran: lab sit clip, head-bone drop 0.303 m, head tilt 7.9°).`, "");
md.push("## The chair's side profile (walk.ts chairBands, from wheelchair.json, ROUGH)", "", "| part | front, ahead of the eye m | band above the floor m | half-width m |", "|---|---|---|---|");
for (const b of samB.kerbBands) md.push(`| ${b.part} | ${b.aheadM} | ${b.loM} – ${b.hiM} | ${b.halfWidthM} |`);
md.push("");
md.push("## The walk controller's wall rays", "", `game-walk.ts:277 (read) casts wall rays at the eye and 0.45 m below it. Walker DEV: ${out.wallProbeHeights.walker.join(" and ")} m. Chair SAM: ${out.wallProbeHeights.chair.join(" and ")} m. Anything wholly below the lower ray and above the step-up limit is not a wall to the controller.`, "");
md.push("## Lanes (ran: the game's own resolveHorizontalSlide + resolveGroundHeight, 60 Hz, straight ahead at walk speed)", "");
md.push("| lane | who | result | end x m | foot max m |", "|---|---|---|---|---|");
for (const r of runs) md.push(`| ${LANES.find((l) => l.id === r.lane)!.what} | ${r.who} | ${r.verdict} | ${r.endX} | ${r.maxFootY} |`);
md.push("", "The obstacle starts at x 2.0 in every lane. The kerb probe is a game rule (walk.ts chairSlide); the A3 swept-path referee (wheelchair.ts chairStep) stays the authority for door fit and turning.", "");
writeFileSync(join(outDir, "a5-walk.md"), md.join("\n"));
console.log(`wrote ${outDir}/a5-walk.json and a5-walk.md · ${runs.length} lane runs`);
