// Right of Way · crew avatar spec (rung A1).
//
// An avatar is a parameter set, not a file. Every client turns the same spec into the same mesh: normalizeSpec() clamps
// and quantises it, specHash() names it, and morphWeights() / paletteFor() are pure arithmetic on the normalised spec
// (only + - * / min max: IEEE-exact on every engine), so two clients that agree on the hash draw the same crew member.
//
// Labels, as everywhere in Right of Way: ran (executed, how), read (file:line), target (unmeasured goal), and ROUGH
// (a range picked to cover real people, not sourced). Stature comes from ANSUR II (avatar/vendor/ansur2, a military sample).
//
// Chair fit (design call, 18 Dec: one chair size): a wheelchair user's build is capped per body so the seated hips clear the
// drive tyres. morphWeights() applies it (chairFit, fitSpec below), so every client draws and walks the same fitted body.
//
// Synthetic people only: no likenesses, no photos, no scans. Skin tones are numbered swatches, not ethnic labels.
// Generic PPE: no makes, logos, firms, unions, flags. Crew patches are drawn from simple shapes.

import CHAIR from "./wheelchair.json";

export const SPEC_VERSION = 1 as const;

export type AgeBand = "18-29" | "30-44" | "45-59" | "60-70";
export type HairStyle = "shaved" | "cropped" | "short";
export type Beard = "none" | "stubble" | "short";
export type EyeColour = "brown" | "hazel" | "green" | "blue" | "grey";
export type HiVisColour = "yellow" | "orange";
export type HatColour = "white" | "yellow" | "orange" | "blue" | "green" | "red" | "grey";
export type GarmentColour = "navy" | "charcoal" | "khaki" | "black" | "olive" | "royal" | "maroon";
export type BootColour = "black" | "brown" | "tan";
export type PatchShape = "circle" | "shield" | "hexagon" | "diamond" | "square";
export type PatchEmblem = "chevron" | "star" | "bolt" | "wheel" | "bar" | "ring" | "triangle" | "wave";
export type PatchColour = "red" | "blue" | "green" | "black" | "white" | "yellow" | "orange" | "purple" | "teal";

export interface AvatarSpec {
  readonly v: typeof SPEC_VERSION;
  readonly body: {
    /** Standing height, mm (for a wheelchair user too: it sizes the body). ANSUR II 1st-99th percentile range, see RANGES. */
    readonly statureMm: number;
    /** Girth: -1 lean ... +1 MPFB max weight ... +4 heavier (extrapolated, game rule; see RANGES.build). */
    readonly build: number;
    /** -1 slight ... +1 very muscular (MPFB muscle macro). */
    readonly muscle: number;
    /** -1 ... +1 (MPFB proportions macro: limb and torso proportions). */
    readonly proportions: number;
    /** -1 ... +1, a continuous body-form slider (MPFB gender macro 0 ... 1). Not a label on the person. */
    readonly form: number;
    readonly ageBand: AgeBand;
  };
  /** Index into SKIN_TONES (0-9, light to deep). */
  readonly skin: number;
  readonly eyes: EyeColour;
  /** Hair is under the hard hat: short styles only. */
  readonly hair: { readonly style: HairStyle; readonly colour: keyof typeof HAIR_COLOURS };
  readonly beard: Beard;
  readonly ppe: {
    readonly garment: "vest" | "coverall";
    readonly hiVis: HiVisColour;
    /** 1, 2 or 3: how much retroreflective banding (generic: bands, braces, then sleeves and legs). A game rule, not a standard. */
    readonly hiVisClass: 1 | 2 | 3;
    readonly shirt: GarmentColour;
    readonly trousers: GarmentColour;
    readonly hat: HatColour;
    readonly glasses: boolean;
    readonly earDefenders: boolean;
    readonly gloves: boolean;
    readonly boots: BootColour;
  };
  /** Name-tag text: A-Z 0-9 space . - ' only, at most 12 characters. */
  readonly nameTag: string;
  readonly patch: { readonly shape: PatchShape; readonly field: PatchColour; readonly emblem: PatchEmblem; readonly emblemColour: PatchColour };
  readonly mobility: { readonly mode: "walking" } | { readonly mode: "manual-wheelchair"; readonly frame: "graphite" | "blue" | "red" | "green" };
}

/** ROUGH ranges: chosen to cover most working adults; not sourced. Replace with ANSUR II percentiles (download approved 18 Dec). */
export const RANGES = {
  statureMm: { min: 1480, max: 1930, step: 5, basis: "ANSUR II 1st-99th percentile: female p1 1,483 mm to male p99 1,927 mm, rounded out to 5 mm (ran: avatar-src/ansur_ranges.py; a US Army 2012 sample, a military sample). Was 1450-2000 ROUGH." },
  build: { min: -1, max: 4, step: 0.01, basis: "girth: -1..1 is the MPFB weight macro (min..max weight); above 1 extrapolates MPFB's max-weight target. GAME RULE, widened past the macro because MPFB is lean against ANSUR II: at +1 the body is BMI 22.8 (men) / 21.1 (women) (ran: mesh volume x 985 kg/m3), where ANSUR's median is 27.5 / 25.3 and p99 38.2 / 34.8. ANSUR p1 maps to -0.6 / 0.0; p99 would need about 8.6; capped at 4 (BMI about 28.8 / 28.3) where the extrapolated body still reads as human (look check, 18 Dec). A real girth morph is a future rung." },
  muscle: { min: -1, max: 1, step: 0.01, basis: "MPFB muscle macro 0-1; not sourced (ANSUR II has no muscle or body-fat measure)" },
  proportions: { min: -1, max: 1, step: 0.01, basis: "MPFB proportions macro 0-1; not sourced (no ANSUR II equivalent)" },
  form: { min: -1, max: 1, step: 0.01, basis: "MPFB gender macro 0-1, as a continuous body-form slider; not a measurement" },
} as const;

export const AGE_BANDS: readonly AgeBand[] = ["18-29", "30-44", "45-59", "60-70"];
/** Age band -> MPFB age targets (age_22: macro 0.45, age_70: macro 0.846). ROUGH: MakeHuman's year scale, from memory. */
export const AGE_WEIGHTS: Record<AgeBand, { age_22: number; age_70: number }> = {
  "18-29": { age_22: 0.6, age_70: 0 },
  "30-44": { age_22: 0, age_70: 0.27 },
  "45-59": { age_22: 0, age_70: 0.6 },
  "60-70": { age_22: 0, age_70: 0.89 },
};

// Colours (sRGB hex). Skin tones are synthetic swatches spaced from light to deep.
export const SKIN_TONES = ["#f3d7c6", "#e8c1a5", "#dbaa86", "#c99470", "#b57d5a", "#9c6646", "#835237", "#6b412b", "#553222", "#40261a"] as const;
export const HAIR_COLOURS = { black: "#1b1612", darkBrown: "#3a2618", brown: "#5e3c22", auburn: "#7a3a1e", blond: "#b08c52", grey: "#8a8580", white: "#d8d4cc" } as const;
export const EYE_COLOURS: Record<EyeColour, string> = { brown: "#4a2c17", hazel: "#6b5330", green: "#4f6b3a", blue: "#3f6a8f", grey: "#6f7a80" };
/** Fluorescent colours as an sRGB stand-in (a screen can't show fluorescence). */
export const HI_VIS_COLOURS: Record<HiVisColour, string> = { yellow: "#d4f000", orange: "#ff5a0a" };
export const HAT_COLOURS: Record<HatColour, string> = { white: "#f2f2ee", yellow: "#f5c400", orange: "#f26b1d", blue: "#2457b8", green: "#2f8a3a", red: "#c52a24", grey: "#8b8f93" };
export const GARMENT_COLOURS: Record<GarmentColour, string> = { navy: "#1f2a44", charcoal: "#33363b", khaki: "#8f8560", black: "#18191b", olive: "#4b5236", royal: "#2346a0", maroon: "#5c1f24" };
export const BOOT_COLOURS: Record<BootColour, string> = { black: "#1a1816", brown: "#4a2e1c", tan: "#8c6238" };
export const PATCH_COLOURS: Record<PatchColour, string> = { red: "#c8322a", blue: "#2456b0", green: "#2e8b46", black: "#141414", white: "#f4f4f0", yellow: "#f2c200", orange: "#ef6a1a", purple: "#6b3fa0", teal: "#1e8c8c" };
export const CHAIR_FRAMES = { graphite: "#2a2d31", blue: "#1f4fa8", red: "#a8241f", green: "#2a7a3c" } as const;
export const RETROREFLECTIVE = "#c9ccd0";

export const DEFAULT_SPEC: AvatarSpec = {
  v: SPEC_VERSION,
  body: { statureMm: 1720, build: 0, muscle: 0, proportions: 0, form: 0, ageBand: "30-44" },
  skin: 4, eyes: "brown",
  hair: { style: "short", colour: "darkBrown" }, beard: "none",
  ppe: { garment: "vest", hiVis: "yellow", hiVisClass: 2, shirt: "navy", trousers: "charcoal", hat: "white", glasses: true, earDefenders: false, gloves: true, boots: "black" },
  nameTag: "CREW",
  patch: { shape: "shield", field: "blue", emblem: "chevron", emblemColour: "white" },
  mobility: { mode: "walking" },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const q = (x: number, step: number) => Math.round(x / step) * step;
const num = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? x : d);
const pick = <T extends string>(x: unknown, allowed: readonly T[], d: T): T => (allowed.includes(x as T) ? (x as T) : d);

/** Clamp, quantise and fill defaults. Idempotent: normalizeSpec(normalizeSpec(s)) deep-equals normalizeSpec(s). */
export function normalizeSpec(s: Partial<AvatarSpec> | unknown): AvatarSpec {
  const i = (s ?? {}) as Partial<AvatarSpec>, d = DEFAULT_SPEC;
  const b = (i.body ?? {}) as Partial<AvatarSpec["body"]>, ppe = (i.ppe ?? {}) as Partial<AvatarSpec["ppe"]>, h = (i.hair ?? {}) as Partial<AvatarSpec["hair"]>, pa = (i.patch ?? {}) as Partial<AvatarSpec["patch"]>;
  const slider = (x: unknown, dd: number, r: { readonly min: number; readonly max: number }) => +q(clamp(num(x, dd), r.min, r.max), 0.01).toFixed(2);
  const mob = i.mobility as AvatarSpec["mobility"] | undefined;
  return {
    v: SPEC_VERSION,
    body: {
      statureMm: Math.round(q(clamp(num(b.statureMm, d.body.statureMm), RANGES.statureMm.min, RANGES.statureMm.max), RANGES.statureMm.step)),
      build: slider(b.build, d.body.build, RANGES.build), muscle: slider(b.muscle, d.body.muscle, RANGES.muscle), proportions: slider(b.proportions, d.body.proportions, RANGES.proportions), form: slider(b.form, d.body.form, RANGES.form),
      ageBand: pick(b.ageBand, AGE_BANDS, d.body.ageBand),
    },
    skin: Math.round(clamp(num(i.skin, d.skin), 0, SKIN_TONES.length - 1)),
    eyes: pick(i.eyes, Object.keys(EYE_COLOURS) as EyeColour[], d.eyes),
    hair: { style: pick(h.style, ["shaved", "cropped", "short"] as const, d.hair.style), colour: pick(h.colour, Object.keys(HAIR_COLOURS) as (keyof typeof HAIR_COLOURS)[], d.hair.colour) },
    beard: pick(i.beard, ["none", "stubble", "short"] as const, d.beard),
    ppe: {
      garment: pick(ppe.garment, ["vest", "coverall"] as const, d.ppe.garment),
      hiVis: pick(ppe.hiVis, ["yellow", "orange"] as const, d.ppe.hiVis),
      hiVisClass: ppe.hiVisClass === 1 || ppe.hiVisClass === 3 ? ppe.hiVisClass : ppe.hiVisClass === 2 ? 2 : d.ppe.hiVisClass,
      shirt: pick(ppe.shirt, Object.keys(GARMENT_COLOURS) as GarmentColour[], d.ppe.shirt),
      trousers: pick(ppe.trousers, Object.keys(GARMENT_COLOURS) as GarmentColour[], d.ppe.trousers),
      hat: pick(ppe.hat, Object.keys(HAT_COLOURS) as HatColour[], d.ppe.hat),
      glasses: typeof ppe.glasses === "boolean" ? ppe.glasses : d.ppe.glasses,
      earDefenders: typeof ppe.earDefenders === "boolean" ? ppe.earDefenders : d.ppe.earDefenders,
      gloves: typeof ppe.gloves === "boolean" ? ppe.gloves : d.ppe.gloves,
      boots: pick(ppe.boots, Object.keys(BOOT_COLOURS) as BootColour[], d.ppe.boots),
    },
    nameTag: sanitizeTag(typeof i.nameTag === "string" ? i.nameTag : d.nameTag),
    patch: {
      shape: pick(pa.shape, ["circle", "shield", "hexagon", "diamond", "square"] as const, d.patch.shape),
      field: pick(pa.field, Object.keys(PATCH_COLOURS) as PatchColour[], d.patch.field),
      emblem: pick(pa.emblem, ["chevron", "star", "bolt", "wheel", "bar", "ring", "triangle", "wave"] as const, d.patch.emblem),
      emblemColour: pick(pa.emblemColour, Object.keys(PATCH_COLOURS) as PatchColour[], d.patch.emblemColour),
    },
    mobility: mob && mob.mode === "manual-wheelchair" ? { mode: "manual-wheelchair", frame: pick((mob as { frame?: string }).frame, Object.keys(CHAIR_FRAMES) as (keyof typeof CHAIR_FRAMES)[], "graphite") } : { mode: "walking" },
  };
}

export function sanitizeTag(t: string): string {
  return t.toUpperCase().replace(/[^A-Z0-9 .'-]/g, "").replace(/\s+/g, " ").trim().slice(0, 12);
}

/** JSON with sorted keys and no whitespace: the bytes the hash is taken over. */
export function canonicalJson(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map(canonicalJson).join(",")}]`;
  if (x && typeof x === "object") return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson((x as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(x);
}

/** FNV-1a, 64-bit, over the UTF-8 of the canonical normalised spec. "rw1-" + 16 hex. Same spec -> same hash -> same mesh. */
export function specHash(spec: Partial<AvatarSpec> | unknown): string {
  const bytes = new TextEncoder().encode(canonicalJson(normalizeSpec(spec)));
  let h = 0xcbf29ce484222325n;
  for (const b of bytes) { h ^= BigInt(b); h = (h * 0x100000001b3n) & 0xffffffffffffffffn; }
  return `rw${SPEC_VERSION}-${h.toString(16).padStart(16, "0")}`;
}

// ------------------------------------------------------------------ spec -> morph weights and scale

/** crew-measures.json, written by avatar-src/build_base.py (ran: measured on the MPFB mesh at each macro extreme). */
export interface CrewMeasures {
  readonly neutral: Record<string, number>;
  readonly deltas: Record<string, Record<string, number>>;
  readonly morphs: readonly string[];
}

export interface MorphResult {
  /** Weight per source morph (the 12 macro extremes: form_fem and form_masc both listed; bone offsets use these). */
  readonly weights: Readonly<Record<string, number>>;
  /** Mesh influences by target name in the GLB (form_fem and form_masc are one signed target, "form"). */
  readonly influences: Readonly<Record<string, number>>;
  /** Uniform scale that lands the stature exactly (1 unless a morph clamped). */
  readonly scale: number;
  /** Linear prediction of each measure (metres), after scale. */
  readonly measure: (key: string) => number;
}

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** How much of a stature change the height morphs may carry before uniform scale takes over (look choice, ROUGH). */
export const HEIGHT_MORPH_CAP = { hi: 0.1, lo: 0.25 } as const;

/** The body's morph weights, scale and measures. A wheelchair user's build is first capped to the chair fit (fitSpec). */
export function morphWeights(spec: AvatarSpec, m: CrewMeasures): MorphResult {
  return rawWeights(fitSpec(spec, m), m);
}

function rawWeights(spec: AvatarSpec, m: CrewMeasures): MorphResult {
  const s = normalizeSpec(spec), b = s.body;
  const w: Record<string, number> = Object.fromEntries(m.morphs.map((k) => [k, 0]));
  const two = (x: number, lo: string, hi: string) => { if (x < 0) w[lo] = r4(-x); else w[hi] = r4(x); };
  two(b.form, "form_fem", "form_masc");
  two(b.build, "build_lo", "build_hi");
  two(b.muscle, "muscle_lo", "muscle_hi");
  two(b.proportions, "prop_lo", "prop_hi");
  const age = AGE_WEIGHTS[b.ageBand]; w.age_22 = age.age_22; w.age_70 = age.age_70;
  const lin = (key: string, ws: Record<string, number>) => m.neutral[key] + m.morphs.reduce((acc, k) => acc + (ws[k] ?? 0) * (m.deltas[k]?.[key] ?? 0), 0);
  // the height morphs take what the others leave, up to a cap; a uniform scale does the rest. MakeHuman's height target
  // also changes proportions (towards its 2.4 m "giant": long forearms and hands), which read as claws on tall crew members
  // in hand poses at height_hi 0.28 (seen 18 Dec, JUNE 1920 mm). Caps are a look choice, not a measurement.
  const target = b.statureMm / 1000, need = target - lin("stature", w);
  if (need > 0) w.height_hi = r4(Math.min(HEIGHT_MORPH_CAP.hi, need / m.deltas.height_hi.stature));
  else w.height_lo = r4(Math.min(HEIGHT_MORPH_CAP.lo, need / m.deltas.height_lo.stature));
  const predicted = lin("stature", w);
  const scale = Math.round((target / predicted) * 1e5) / 1e5;
  const influences: Record<string, number> = {};
  for (const k of m.morphs) if (k !== "form_fem" && k !== "form_masc") influences[k] = w[k];
  influences.form = r4(w.form_masc - w.form_fem);
  return { weights: w, influences, scale, measure: (key) => lin(key, w) * scale };
}

// ------------------------------------------------------------------ chair fit (one chair size; design call, 18 Dec)

/**
 * A wheelchair user's girth is capped so the seated hips clear the drive tyres, across every stature, body form and
 * slider (avatar-src/chair-fit.ts checks every allowed chair body; ran). Seated hip half-breadth =
 * half the rig's widest hip-and-upper-thigh breadth (hipMaxBreadth, ran) x the seated spread + the suit.
 */
export const CHAIR_FIT = {
  /** read + ran: ANSUR II hip breadth sitting / standing, women's median 1.124 (men's 1.096); the larger, for every body form. */
  seatedSpread: 1.124,
  /** ran: the work suit's lower garment stands 5 mm off the body at hip height (crew-raw.glb, neutral body). */
  suitM: 0.005,
  /** Game rule, ROUGH: the gap kept between hip and tyre. At 5 mm every allowed body fits at some build; at 10 mm, 21 of
   *  10,044 sampled bodies (about 1.9 m, female body form, muscle -1, proportions -1) fit at none (ran, 18 Dec). */
  clearanceM: 0.005,
  /** read: the drive tyre's inner face, driveWheelY - half the tyre width (wheelchair.json): 0.250 m. */
  tyreInnerM: (CHAIR.chair.driveWheelY - CHAIR.chair.driveTyreWidth / 2) / 1000,
} as const;

export interface ChairFit {
  /** false for walkers: nothing is capped. */
  readonly applies: boolean;
  /** The largest build that fits this body, in 0.01 steps; RANGES.build.max when every build fits. */
  readonly buildCap: number;
  /** Seated hip half-breadth with the suit, metres, at the fitted build. */
  readonly hipHalfM: number;
  /** tyreInnerM - clearanceM. */
  readonly limitM: number;
  /** For the lobby, on the build slider: "Chair fit: build up to 2.56". null when nothing is capped. */
  readonly label: string | null;
}

/** Seated hip half-breadth with the suit, metres (no chair cap applied). */
export function seatedHipHalfM(spec: AvatarSpec, m: CrewMeasures): number {
  return (rawWeights(spec, m).measure("hipMaxBreadth") / 2) * CHAIR_FIT.seatedSpread + CHAIR_FIT.suitM;
}

export function chairFit(spec: AvatarSpec | unknown, m: CrewMeasures): ChairFit {
  const s = normalizeSpec(spec), limitM = r4(CHAIR_FIT.tyreInnerM - CHAIR_FIT.clearanceM);
  const at = (build: number) => seatedHipHalfM({ ...s, body: { ...s.body, build } }, m);
  if (s.mobility.mode !== "manual-wheelchair") return { applies: false, buildCap: RANGES.build.max, hipHalfM: r4(at(s.body.build)), limitM, label: null };
  // hips widen with build (build_lo and build_hi both, ran), so bisect for the largest build that fits, on the 0.01 grid
  let cap: number;
  if (at(RANGES.build.max) <= limitM) cap = RANGES.build.max;
  else if (at(RANGES.build.min) > limitM) cap = RANGES.build.min;   // fits at no build: chair-fit.ts fails on any such body
  else {
    let lo: number = RANGES.build.min, hi: number = RANGES.build.max;
    while (hi - lo > 0.01) { const mid = Math.round(((lo + hi) / 2) * 100) / 100; if (mid === lo || mid === hi) break; if (at(mid) <= limitM) lo = mid; else hi = mid; }
    cap = lo;
  }
  const build = Math.min(s.body.build, cap);
  return { applies: true, buildCap: cap, hipHalfM: r4(at(build)), limitM, label: cap < RANGES.build.max ? `Chair fit: build up to ${cap.toFixed(2)}` : null };
}

/** The spec as the body is drawn and walked: a wheelchair user's build clamped to the chair fit. Walkers unchanged. */
export function fitSpec(spec: AvatarSpec | unknown, m: CrewMeasures): AvatarSpec {
  const s = normalizeSpec(spec);
  if (s.mobility.mode !== "manual-wheelchair") return s;
  const f = chairFit(s, m);
  return s.body.build > f.buildCap ? { ...s, body: { ...s.body, build: f.buildCap } } : s;
}

// ------------------------------------------------------------------ spec -> palette (one entry per mesh region)

export interface RegionLook {
  /** sRGB hex. */
  readonly colour: string;
  readonly visible: boolean;
  readonly roughness: number;
  readonly metalness: number;
  /** Outward offset along the skin normal, metres: clothing and hair thickness on the body mesh (drawn in the vertex shader). */
  readonly bulk: number;
}

function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Region name -> look. Region names come from the GLB (extras on the rig: "regions"). */
export function paletteFor(spec: AvatarSpec): Record<string, RegionLook> {
  const s = normalizeSpec(spec), p = s.ppe;
  const L = (colour: string, o: Partial<RegionLook> = {}): RegionLook => ({ colour, visible: true, roughness: 0.75, metalness: 0, bulk: 0, ...o });
  const hide = L("#000000", { visible: false });
  const skin = SKIN_TONES[s.skin], hair = HAIR_COLOURS[s.hair.colour], hv = HI_VIS_COLOURS[p.hiVis];
  const refl = L(RETROREFLECTIVE, { roughness: 0.3, metalness: 0.35 });
  const coverall = p.garment === "coverall", cls = p.hiVisClass;
  // what the body garment is: a coverall is hi-vis all over; under a vest, a shirt and trousers (hi-vis shirt at class 3)
  const upper = coverall || cls === 3 ? hv : GARMENT_COLOURS[p.shirt];
  const lower = coverall ? hv : GARMENT_COLOURS[p.trousers];
  // the suit (MPFB pack geometry) needs no shader bulk; long sleeves are painted on the body's forearms, so they get a little
  const cloth = (c: string) => L(c, { roughness: 0.85 });
  const longSleeves = coverall || cls === 3;   // class 3 needs sleeves (rough reading of the class rules; see RETURN.md)
  const sleeve = longSleeves ? L(upper, { roughness: 0.85, bulk: 0.004 }) : L(skin, { roughness: 0.6 });
  // stripes and bands are masks over their base region: off = hidden, and the base shows through
  const band = (on: boolean) => (on ? refl : hide);
  return {
    skin: L(skin, { roughness: 0.6 }),
    lips: L(mix(skin, "#9a4a48", 0.35), { roughness: 0.5 }),
    eyeWhite: L("#e9e5dc", { roughness: 0.2 }),
    iris: L(EYE_COLOURS[s.eyes], { roughness: 0.2 }),
    pupil: L("#0d0d0d", { roughness: 0.2 }),
    nails: p.gloves ? L("#333b40", { roughness: 0.87, bulk: 0.002 }) : L(mix(skin, "#e8b4b0", 0.4), { roughness: 0.4 }),
    brows: L(mix(hair, skin, 0.25), { roughness: 0.9 }),
    beard: s.beard === "none" ? hide : s.beard === "stubble" ? L(mix(skin, hair, 0.45), { roughness: 0.9, bulk: 0.0005 }) : L(hair, { roughness: 0.95, bulk: 0.004 }),
    scalp: s.hair.style === "shaved" ? L(mix(skin, hair, 0.12), { roughness: 0.6 }) : s.hair.style === "cropped" ? L(mix(skin, hair, 0.6), { roughness: 0.9, bulk: 0.001 }) : L(hair, { roughness: 0.95, bulk: 0.005 }),
    sleeve,
    garmentUpper: cloth(upper), garmentLower: cloth(lower), trim: L(mix(lower, "#000000", 0.55), { roughness: 0.6 }),
    stripeTorsoLo: band(coverall), stripeTorsoHi: band(coverall && cls >= 2), stripeBrace: hide,
    stripeArm: band(cls === 3), stripeLeg: band((coverall && cls >= 2) || cls === 3),
    hands: p.gloves ? L("#333b40", { roughness: 0.87, bulk: 0.002 }) : L(skin, { roughness: 0.6 }),
    gloveCuff: p.gloves ? L("#20272e", { roughness: 0.9, bulk: 0.005 }) : sleeve,
    boots: L(BOOT_COLOURS[p.boots], { roughness: 0.55 }),
    soles: L("#141414", { roughness: 0.9 }),
    vestBase: coverall ? hide : L(hv, { roughness: 0.8 }),
    vestBandLo: coverall ? hide : refl,
    vestBandHi: coverall ? hide : band(cls >= 2),
    vestBrace: hide,
    hatShell: L(HAT_COLOURS[p.hat], { roughness: 0.35 }),
    hatHarness: L("#202020", { roughness: 0.8 }),
    glassesLens: p.glasses ? L("#7f97a3", { roughness: 0.05, metalness: 0.5 }) : hide,
    glassesFrame: p.glasses ? L("#1b1b1b", { roughness: 0.4 }) : hide,
    earCup: p.earDefenders ? L("#d9a400", { roughness: 0.45 }) : hide,
    earArm: p.earDefenders ? L("#222222", { roughness: 0.5 }) : hide,
  };
}

/** Six sample crews for the shots and the bench (made-up name tags; synthetic bodies). */
export const SAMPLE_SPECS: readonly AvatarSpec[] = [
  normalizeSpec({ body: { statureMm: 1780, build: 0.1, muscle: 0.3, proportions: 0.2, form: 0.8, ageBand: "30-44" }, skin: 6, eyes: "brown", hair: { style: "short", colour: "black" }, beard: "short", ppe: { garment: "vest", hiVis: "yellow", hiVisClass: 2, shirt: "navy", trousers: "charcoal", hat: "white", glasses: true, earDefenders: false, gloves: true, boots: "black" }, nameTag: "DEV", patch: { shape: "shield", field: "blue", emblem: "chevron", emblemColour: "white" }, mobility: { mode: "walking" } }),
  normalizeSpec({ body: { statureMm: 1640, build: -0.2, muscle: 0, proportions: 0.3, form: -0.9, ageBand: "18-29" }, skin: 1, eyes: "green", hair: { style: "short", colour: "auburn" }, beard: "none", ppe: { garment: "coverall", hiVis: "orange", hiVisClass: 3, shirt: "navy", trousers: "navy", hat: "yellow", glasses: true, earDefenders: true, gloves: true, boots: "brown" }, nameTag: "ALIX", patch: { shape: "circle", field: "orange", emblem: "star", emblemColour: "black" }, mobility: { mode: "walking" } }),
  normalizeSpec({ body: { statureMm: 1700, build: 0.2, muscle: 0.1, proportions: 0, form: 0.2, ageBand: "45-59" }, skin: 3, eyes: "hazel", hair: { style: "short", colour: "darkBrown" }, beard: "stubble", ppe: { garment: "vest", hiVis: "orange", hiVisClass: 2, shirt: "olive", trousers: "khaki", hat: "blue", glasses: false, earDefenders: false, gloves: false, boots: "brown" }, nameTag: "SAM", patch: { shape: "hexagon", field: "teal", emblem: "wheel", emblemColour: "white" }, mobility: { mode: "manual-wheelchair", frame: "blue" } }),
  normalizeSpec({ body: { statureMm: 1920, build: 0.6, muscle: 0.5, proportions: -0.2, form: 1, ageBand: "45-59" }, skin: 8, eyes: "brown", hair: { style: "shaved", colour: "black" }, beard: "short", ppe: { garment: "vest", hiVis: "yellow", hiVisClass: 3, shirt: "black", trousers: "black", hat: "orange", glasses: true, earDefenders: true, gloves: true, boots: "black" }, nameTag: "JUNE", patch: { shape: "diamond", field: "yellow", emblem: "bolt", emblemColour: "black" }, mobility: { mode: "walking" } }),
  normalizeSpec({ body: { statureMm: 1560, build: 0.3, muscle: -0.2, proportions: 0, form: -0.6, ageBand: "60-70" }, skin: 0, eyes: "blue", hair: { style: "short", colour: "white" }, beard: "none", ppe: { garment: "vest", hiVis: "yellow", hiVisClass: 1, shirt: "royal", trousers: "navy", hat: "green", glasses: true, earDefenders: false, gloves: false, boots: "black" }, nameTag: "NOOR", patch: { shape: "square", field: "purple", emblem: "ring", emblemColour: "yellow" }, mobility: { mode: "walking" } }),
  normalizeSpec({ body: { statureMm: 1750, build: -0.5, muscle: 0.6, proportions: 0.5, form: 0.1, ageBand: "18-29" }, skin: 5, eyes: "grey", hair: { style: "cropped", colour: "brown" }, beard: "none", ppe: { garment: "coverall", hiVis: "yellow", hiVisClass: 2, shirt: "navy", trousers: "navy", hat: "red", glasses: false, earDefenders: true, gloves: true, boots: "tan" }, nameTag: "RIO", patch: { shape: "circle", field: "red", emblem: "wave", emblemColour: "white" }, mobility: { mode: "walking" } }),
];
