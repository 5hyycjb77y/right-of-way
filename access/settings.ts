// UI-only access preferences. These are never part of a match or saved tape.
export const keyboard = {
  forward: ["Amber · drive forward", "KeyW"], back: ["Amber · reverse", "KeyS"],
  left: ["Amber · steer left", "KeyA"], right: ["Amber · steer right", "KeyD"],
  board: ["Amber · cab / passenger", "KeyE"], laser: ["Amber · survey laser", "Space"], foam: ["Amber · foam", "KeyQ"],
  use: ["Amber · use / stairs / crank", "KeyF"], mast: ["Amber · mast", "KeyR"],
  forward2: ["Teal · drive forward", "ArrowUp"], back2: ["Teal · reverse", "ArrowDown"],
  left2: ["Teal · steer left", "ArrowLeft"], right2: ["Teal · steer right", "ArrowRight"],
  board2: ["Teal · cab / passenger", "Slash"], laser2: ["Teal · survey laser", "Comma"], foam2: ["Teal · foam", "Period"],
  use2: ["Teal · use / stairs / crank", "Enter"], mast2: ["Teal · mast", "ShiftRight"],
  plan: ["Overwatch plan", "KeyM"], mains: ["Mains switch / Works tower pick", "KeyB"],
  tower: ["Local light switch", "KeyL"], sound: ["Sound", "KeyN"],
  pause: ["Pause / return", "Escape"], spectator: ["Next spectator", "KeyV"],
  director: ["Watch director", "KeyC"], dig: ["Dig / backfill / Works trench", "KeyG"],
  bridge: ["Lift bridge", "KeyH"], lift: ["Scissor lift", "KeyJ"],
  gate: ["Lift gate", "KeyK"], shield: ["Trench box / Works transfer", "KeyT"],
  crossing: ["Rail crossing", "KeyX"], bay: ["Folding bay", "KeyO"],
  batch: ["Mixer", "KeyP"], ladle: ["Forge ladle", "KeyY"], forgePower: ["Forge power", "KeyU"],
} as const;
export type Action = keyof typeof keyboard;
export const actions = Object.keys(keyboard) as Action[];
export type AccessOptions = {
  bindings: Record<Action, string>; toggleDrive: boolean; toggleCrank: boolean;
  lookX: number; lookY: number; invertY: boolean; fov: number;
  reduceMotion: boolean; captions: boolean; soundEnabled: boolean; alternatePalette: boolean; textScale: number;
};
const booleanOptions = ["toggleDrive", "toggleCrank", "invertY", "reduceMotion", "captions", "soundEnabled", "alternatePalette"] as const;
export const limits = { lookX: [25, 200], lookY: [25, 200], fov: [-20, 20], textScale: [100, 200] } as const;
export const storageKey = "row-v3-access-v1";
const stockCode = Object.fromEntries(actions.map(a => [a, keyboard[a][1]])) as Record<Action, string>;

export function defaults(): AccessOptions {
  return { bindings: { ...stockCode }, toggleDrive: false, toggleCrank: false, lookX: 100, lookY: 100,
    invertY: false, fov: 0, reduceMotion: false, captions: true, soundEnabled: true, alternatePalette: false, textScale: 100 };
}

const codes = /^(Key[A-Z]|Digit[0-9]|Arrow(?:Up|Down|Left|Right)|Shift(?:Left|Right)|Enter|Space|Slash|Period|Comma|Semicolon|Quote|Bracket(?:Left|Right)|Backslash|Minus|Equal|Backquote|Numpad(?:[0-9]|Add|Subtract|Multiply|Divide|Enter|Decimal)|Escape)$/;
export function bindingConflict(cfg: AccessOptions, action: Action, code: string): string | undefined {
  if (!codes.test(code) || (code === "Escape" && action !== "pause")) return "That key is reserved or not supported.";
  const other = actions.find(a => a !== action && cfg.bindings[a] === code);
  return other ? keyboard[other][0] + " already uses " + keyLabel(code) + ". Reassign that action first." : undefined;
}
export const keyLabel = (c: string) => ({ ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Escape: "Esc", Space: "Space", Slash: "/", Period: ".", ShiftRight: "Right Shift", ShiftLeft: "Left Shift" } as Record<string, string>)[c] ?? c.replace(/^(Key|Digit)/, "");
const object = (x: unknown) => x && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : {};
export function readOptions(raw: unknown): AccessOptions {
  const out = defaults(), v = object(raw), keys = object(v.bindings);
  for (const key of booleanOptions) { const next = v[key]; if (typeof next === "boolean") out[key] = next; }
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const n = v[key], [lo, hi] = limits[key]; if (typeof n === "number" && Number.isFinite(n)) out[key] = Math.round(Math.max(lo, Math.min(hi, n)));
  }
  const proposed = defaults().bindings;
  for (const a of actions) { const code = keys[a]; if (typeof code === "string" && codes.test(code) && (code !== "Escape" || a === "pause")) proposed[a] = code; }
  // Fail-safe all-or-stock bindings. A partial corrupt assignment can't disable an action.
  if (new Set(Object.values(proposed)).size === actions.length) out.bindings = proposed;
  return out;
}
export function translateKey(cfg: AccessOptions, code: string) {
  const action = actions.find(a => cfg.bindings[a] === code);
  return action ? stockCode[action] : undefined;
}
const opposite: Readonly<Record<string, string>> = { KeyW: "KeyS", KeyS: "KeyW", KeyA: "KeyD", KeyD: "KeyA",
  ArrowUp: "ArrowDown", ArrowDown: "ArrowUp", ArrowLeft: "ArrowRight", ArrowRight: "ArrowLeft" };
export function applyDriveLatch(latches: Set<string>, key: string): boolean {
  if (!opposite[key]) return false;
  if (latches.delete(key)) return true;
  latches.delete(opposite[key]); latches.add(key); return true;
}
export function effectiveFov(split: boolean, offset: number) { return (split ? 76 : 61) + offset; }
export type Verdict = "clear" | "blocked" | "not-proven";
export const names: Record<Verdict, string> = { clear: "CLEAR", blocked: "BLOCKED", "not-proven": "NOT PROVEN" };
type CallView = { text: string; basis?: string; detail?: unknown };
export function verdictOf(call: CallView): Verdict | undefined {
  const detail = object(call.detail), state = detail.state ?? object(detail.answer).state;
  // These are presentation categories on existing player-facing calls, not new proof verdicts.
  // Check explicit failure wording before deep states (e.g. Beam withheld on missing geometry).
  if (/not proven/i.test(call.text)) return "not-proven";
  if (state === "clear" || state === "blocked" || state === "not-proven") return state;
  if (call.basis === "certified" && /^Proven boxed in/.test(call.text)) return "blocked";
  if (/^blocked\b|^door stopped by\b|^beam stopped by\b|^survey beam stopped by\b|^lift held by\b|^bridge (?:held|stopped) by\b/i.test(call.text)) return "blocked";
  if (/^clear(?:\s|$)|^bridge follows proved step$|^lift accepted a checked step$/i.test(call.text)) return "clear";
}
export function direction(x: number, y: number, heading: number, sx: number, sy: number) {
  if (Math.hypot(sx - x, sy - y) < 1) return "here";
  const rel = Math.atan2(sy - y, sx - x) - heading * Math.PI / 180;
  const a = Math.atan2(Math.sin(rel), Math.cos(rel));
  return Math.abs(a) < Math.PI / 4 ? "↑ ahead" : Math.abs(a) > 3 * Math.PI / 4 ? "↓ behind" : a > 0 ? "← left" : "→ right";
}
