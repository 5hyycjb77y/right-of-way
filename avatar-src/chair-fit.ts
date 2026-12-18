// Chair fit check (design call, 18 Dec: one chair size, build capped for chair users). Fails (exit 1) if any allowed chair body's
// seated hips cross the drive tyres' inner faces, or come inside the clearance kept from them.
//
// Every allowed chair body, sampled: stature 1,480-1,930 mm every 15 mm, body form -1..1 every 0.25, muscle -1..1 every
// 0.5, proportions -1, 0, 1, every age band; each at build -1 and +4 (hips widen with build, so the ends bound the rest),
// through the real morphWeights path (which applies the cap). A negative control runs the same bodies uncapped.
// Writes avatar/checks/chair-fit.json and .md.   node out/chair-fit.cjs <crew-measures.json> <checks dir>
import fs from "node:fs";
import path from "node:path";
import { AGE_WEIGHTS, CHAIR_FIT, SAMPLE_SPECS, chairFit, fitSpec, morphWeights, normalizeSpec, seatedHipHalfM, type AgeBand, type AvatarSpec, type CrewMeasures } from "../avatar/spec";

const [measuresPath, checks] = process.argv.slice(2) as [string, string];
const m = JSON.parse(fs.readFileSync(measuresPath, "utf8")) as CrewMeasures;
const sam = SAMPLE_SPECS.find((s) => s.mobility.mode === "manual-wheelchair")!;
const limit = CHAIR_FIT.tyreInnerM - CHAIR_FIT.clearanceM;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const fittedHip = (s: AvatarSpec) => (morphWeights(s, m).measure("hipMaxBreadth") / 2) * CHAIR_FIT.seatedSpread + CHAIR_FIT.suitM;
const chairBody = (b: Partial<AvatarSpec["body"]>): AvatarSpec => normalizeSpec({ ...sam, body: { ...sam.body, ...b } });

let bodies = 0, crossTyre = 0, inClearance = 0, uncappedCross = 0, noBuildFits = 0;
let maxHip = 0, worst: unknown = null;
const caps: number[] = [];
const fails: unknown[] = [];
for (let st = 1480; st <= 1930; st += 15)
  for (let f = -1; f <= 1.0001; f += 0.25)
    for (const mu of [-1, -0.5, 0, 0.5, 1])
      for (const pr of [-1, 0, 1])
        for (const ag of Object.keys(AGE_WEIGHTS) as AgeBand[]) {
          const body = { statureMm: st, form: Math.round(f * 100) / 100, muscle: mu, proportions: pr, ageBand: ag };
          bodies++;
          const fit = chairFit(chairBody({ ...body, build: 4 }), m);
          caps.push(fit.buildCap);
          if (seatedHipHalfM(chairBody({ ...body, build: -1 }), m) > limit) noBuildFits++;
          if (seatedHipHalfM(chairBody({ ...body, build: 4 }), m) >= CHAIR_FIT.tyreInnerM) uncappedCross++;   // negative control
          for (const build of [-1, 4]) {
            const h = fittedHip(chairBody({ ...body, build }));
            if (h > maxHip) { maxHip = h; worst = { ...body, build, fittedBuild: fitSpec(chairBody({ ...body, build }), m).body.build, hipHalfM: r4(h) }; }
            if (h >= CHAIR_FIT.tyreInnerM) crossTyre++;
            else if (h > limit) inClearance++;
            if (h > limit && fails.length < 20) fails.push({ ...body, build, hipHalfM: r4(h) });
          }
        }
caps.sort((a, b) => a - b);
const pct = (p: number) => caps[Math.min(caps.length - 1, Math.floor(caps.length * p))]!;

// walkers are untouched; SAM keeps the body as designed
const walkers = SAMPLE_SPECS.filter((s) => s.mobility.mode === "walking").map((s) => ({ name: s.nameTag, build: s.body.build, drawnBuild: fitSpec(s, m).body.build, applies: chairFit(s, m).applies }));
const walkersUntouched = walkers.every((w) => w.build === w.drawnBuild && !w.applies);
const samFit = chairFit(sam, m);
const samRow = { name: sam.nameTag, build: sam.body.build, drawnBuild: fitSpec(sam, m).body.build, buildCap: samFit.buildCap, hipHalfM: samFit.hipHalfM, label: samFit.label };
// a walker at build 4 switching to the chair: the drawn build drops to the cap
const switcher = (() => { const w = normalizeSpec({ ...sam, body: { ...sam.body, build: 4 } }); const f = chairFit(w, m); return { build: 4, drawnBuild: fitSpec(w, m).body.build, label: f.label }; })();

// the cap at default sliders (muscle 0, proportions 0, age 30-44) across stature and body form
const table = [1480, 1600, 1700, 1800, 1930].map((st) => ({ statureMm: st, caps: [-1, -0.5, 0, 0.5, 1].map((form) => ({ form, cap: chairFit(chairBody({ statureMm: st, form, muscle: 0, proportions: 0, ageBand: "30-44", build: 4 }), m).buildCap })) }));

const pass = crossTyre === 0 && inClearance === 0 && noBuildFits === 0 && walkersUntouched && uncappedCross > 0;
const out = {
  pass,
  rule: { ...CHAIR_FIT, limitM: r4(limit), note: "seated hip half-breadth = hipMaxBreadth/2 x seatedSpread + suitM must stay <= tyreInnerM - clearanceM" },
  sampled: { bodies, evaluations: bodies * 2, crossTyre, inClearance, noBuildFits, maxFittedHipHalfM: r4(maxHip), worst },
  negativeControl: { uncappedBodiesCrossingAtBuild4: uncappedCross, note: "the same bodies with no cap: the check would fail without it" },
  caps: { min: caps[0], p10: pct(0.1), median: pct(0.5), p90: pct(0.9), max: caps[caps.length - 1], uncappedShare: r4(caps.filter((c) => c >= 4).length / caps.length) },
  capTable: table,
  sam: samRow,
  walkerAtBuild4SwitchesToChair: switcher,
  walkers,
};
fs.writeFileSync(path.join(checks, "chair-fit.json"), JSON.stringify(out, null, 1) + "\n");

const md: string[] = [];
md.push("# Chair fit: one chair size, build capped for chair users (design call, 18 Dec)", "", `Generated by \`zsh avatar-src/a5.sh\` (avatar-src/chair-fit.ts). **${pass ? "PASS" : "FAIL"}** (ran).`, "");
md.push("## The rule (avatar/spec.ts CHAIR_FIT)", "");
md.push(`Seated hip half-breadth = half the rig's widest hip-and-upper-thigh breadth (\`hipMaxBreadth\`, ran) × ${CHAIR_FIT.seatedSpread} + ${CHAIR_FIT.suitM * 1000} mm suit, and it must stay at or under ${r4(limit)} m: the drive tyre's inner face at ${CHAIR_FIT.tyreInnerM} m less a ${CHAIR_FIT.clearanceM * 1000} mm gap.`, "");
md.push(`- ${CHAIR_FIT.seatedSpread}: ANSUR II hip breadth sitting ÷ standing, women's median (men's 1.096); read from the vendored CSVs.`);
md.push(`- ${CHAIR_FIT.suitM * 1000} mm: the work suit stands off the body at hip height (ran: crew-raw.glb, neutral body).`);
md.push(`- ${CHAIR_FIT.tyreInnerM} m: driveWheelY 265 mm − half the 30 mm tyre (wheelchair.json; the earlier 0.255 m was approximate).`);
md.push(`- ${CHAIR_FIT.clearanceM * 1000} mm gap: game rule, ROUGH. At 10 mm, 21 of 10,044 sampled bodies fit at no build (ran), so build alone could not do it.`, "");
md.push("## Every allowed chair body (ran)", "");
md.push(`- ${bodies.toLocaleString("en")} bodies × build −1 and +4: **${crossTyre} cross the tyres, ${inClearance} come inside the gap, ${noBuildFits} fit at no build.** Widest fitted hips: ${r4(maxHip)} m half-breadth.`);
md.push(`- Negative control: with no cap, ${uncappedCross.toLocaleString("en")} of those bodies cross the tyres at build +4.`);
md.push(`- The cap across them: min ${caps[0]}, p10 ${pct(0.1)}, median ${pct(0.5)}, p90 ${pct(0.9)}, max ${caps[caps.length - 1]} (uncapped for ${Math.round(out.caps.uncappedShare * 100)} %).`, "");
md.push("## The cap at default sliders (muscle 0, proportions 0, age 30–44)", "");
md.push("| stature mm | form −1 | −0.5 | 0 | 0.5 | +1 |", "|---|---|---|---|---|---|");
for (const r of table) md.push(`| ${r.statureMm} | ${r.caps.map((c) => c.cap).join(" | ")} |`);
md.push("", "Form −1 is the female body form, +1 the male. 4 means not capped.", "");
md.push("## Samples (ran)", "");
md.push(`- SAM (chair, build ${samRow.build}): cap ${samRow.buildCap}, drawn at build ${samRow.drawnBuild}, hip half-breadth ${samRow.hipHalfM} m; lobby label: "${samRow.label ?? "none"}".`);
md.push(`- A walker at build 4 who switches to the chair is drawn at build ${switcher.drawnBuild}; label "${switcher.label}".`);
md.push(`- The five walkers keep their build untouched: ${walkersUntouched}.`, "");
if (fails.length) { md.push("## Failures (first 20)", ""); for (const f of fails) md.push(`- ${JSON.stringify(f)}`); md.push(""); }
fs.writeFileSync(path.join(checks, "chair-fit.md"), md.join("\n"));
console.log(`chair fit: ${pass ? "PASS" : "FAIL"} · ${bodies} bodies · cross ${crossTyre} · in gap ${inClearance} · no build fits ${noBuildFits} · uncapped control ${uncappedCross} · caps ${caps[0]}..${caps[caps.length - 1]} (median ${pct(0.5)}) · SAM cap ${samRow.buildCap}`);
if (!pass) process.exit(1);
