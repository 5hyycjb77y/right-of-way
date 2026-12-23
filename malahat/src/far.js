/* Malahat 05 · the receiving end
 *
 * far.js adds what core.js lacks at the other end of the boat: a far gate that folds, a shore ramp, a timber
 * apron and the rules between them. Frames, tyres, anchors, contacts and the drive law are core.js, unchanged.
 *
 * Terminal frame: origin at the shore hinge, x back towards the ferry, y west, z up. It is a half turn of the
 * berth frame about the hinge, so the ferry's far end looks to this ramp as her near end looks to the quay's.
 * It is a rigid turn with a test on it (tools/check.mjs). Nothing here flips the truck or negates a pitch.
 *
 * Millimetres, radians, 60 Hz ticks. Every size marked synthetic is made up for the game.
 */
(function (root, make) {
  const node = typeof module === 'object' && module.exports, api = make(node ? require('./core.js') : root.FC, node ? require('../given/arrival.json') : root.ARRIVAL);
  if (node) module.exports = api; else root.FC.far = api;
})(typeof globalThis === 'object' ? globalThis : this, function (FC, ARRIVAL) {
'use strict';
const berth = FC.berth; // held here: the drawing code reuses the name
const G = FC.GEO, RAD = FC.RAD, F = G.ferry, { at, into, box, sat, ease, clamp } = FC, LOA = F.loa, BOXES = Object.entries(G.truck.boxes);
const q12 = x => { const r = Math.round(x * 1e12) / 1e12; return r === 0 ? 0 : r; };

/* ------------------------------------------------------------------ the place */
const SITE = {
  id: 'malahat-05', rev: 1,
  shift: 171000,                       // mm, the ride in Crossing 04 (berth.ts `crossing`)
  level: -320,                         // synthetic: hinge and apron, U -4.820. The middle of the far end's swell at the trim she arrives with (-383.6 to -256.1)
  // The hinge sits where the near one does, seen from the deck end: 6 m of ramp, 500 mm of it on the deck.
  hinge: 171000 + G.ramp.length - G.landing.nominal + LOA + G.ramp.length - G.landing.nominal,
  gateX: LOA - F.gateX - 30,           // the plane the four fixed panels already stand on (view.js, far gate)
  apron: { s1: 240300, l0: -8000, l1: 14300 }, // synthetic. Inside the pier inlet-view.ts already draws: N -776.5 to -789.5
  front: 227500, back: 240500,         // that pier's own edges
  rail: 910, stop: LOA - 900,          // no tyre passes this deck station without a green
  bay: { s: 235900, half: 1500, nose: [11000, 14250], turn: 14 }, // the lookout, facing east
  align: { yaw: 1, side: 300, keep: { yaw: 1.5, side: 400 } }, // synthetic: degrees, mm at the deck end. Tighter to give green than to keep it
  time: { gate: 90, fold: 210, ramp: 60, settle: 75, raise: 420 },
};
SITE.apron.s0 = SITE.hinge;
const DEFAULTS = {
  gate: 'fold',      // fold | shut (never opens) | fixed (the old single box and its mesh: the negative control)
  ramp: 'auto',      // auto | high (held up)
  landing: true,     // false takes away the last 1.5 m of deck
  street: false,     // true opens the pier to the west: no rail or shed there, and the same floor out to its old edge
  yaw: 0, side: 0,   // the whole ferry turned (degrees) or set over (mm, east) about her far end
  water: 0,          // mm on the water, so on the ferry. The shore stays put
  drift: null,       // {mm, tick, over}: the ferry eases away from the pier
  sea: 'swell', trim: 140, response: 'play',
};
const num = (a, b) => x => typeof x === 'number' && x >= a && x <= b, one = (...v) => x => v.includes(x);
const ALLOW = { gate: one('fold', 'shut', 'fixed'), ramp: one('auto', 'high'), landing: one(true, false), street: one(true, false), yaw: num(-6, 6), side: num(-1500, 1500), water: num(-600, 600), sea: one('swell', 'still'), trim: num(-300, 300), response: one('play', 'study'), drift: x => x === null || num(0, 3000)(x.mm) && num(0, 36000)(x.tick) && num(10, 6000)(x.over) };
function settle(x) { const o = { ...DEFAULTS, ...(x || {}) }; for (const k of Object.keys(o)) { if (!(k in DEFAULTS)) throw Error('Unknown setting ' + k); if (!ALLOW[k](o[k])) throw Error('Setting ' + k + ' is outside what this toy models'); } return o; }

/* ------------------------------------------------------------------ frames */
const M = { o: [SITE.hinge, 0, SITE.level], X: [-1, 0, 0], Y: [0, -1, 0], Z: [0, 0, 1] };
const turn = (A, v) => [0, 1, 2].map(i => A.X[i] * v[0] + A.Y[i] * v[1] + A.Z[i] * v[2]), back = (A, v) => [0, 1, 2].map(i => [A.X, A.Y, A.Z][i].reduce((s, a, j) => s + a * v[j], 0));
/** A frame given in A, expressed in the world A lives in. */
const lift = (A, f) => ({ o: at(A, ...f.o), X: turn(A, f.X), Y: turn(A, f.Y), Z: turn(A, f.Z) });
const drop = (A, f) => ({ o: into(A, f.o), X: back(A, f.X), Y: back(A, f.Y), Z: back(A, f.Z) });
/** The deck as seen from its far end: x inboard from there, y the other way, z the same. */
const farDeck = D => ({ o: at(D, LOA, 0, 0), X: D.X.map(v => -v), Y: D.Y.map(v => -v), Z: D.Z });
const liftBox = (A, b, id, owner = b.owner) => ({ ...b, id, owner, c: at(A, ...b.c), A: b.A.map(v => turn(A, v)), ...(b.frame ? { frame: lift(A, b.frame) } : {}) });
/** z = P0 + P1 s + P2 l, moved out of A. A only ever turns about the vertical here. */
function liftFace(A, f, id, owner) { const n = turn(A, [-f.P[1], -f.P[2], 1]), o = at(A, 0, 0, f.P[0]), B = -n[0] / n[2], C = -n[1] / n[2]; return { id, owner, poly: f.poly.map(p => at(A, p[0], p[1], 0).slice(0, 2)), P: [o[2] - B * o[0] - C * o[1], B, C] }; }
/** Move everything the ferry owns by one rigid step about her far end. For trials only: the host passes its own deck. */
function nudge(B, { yaw = 0, side = 0, up = 0, away = 0 }) {
  if (!yaw && !side && !up && !away) return B; const e = at(B.D, LOA, 0, 0), c = FC.dcos(yaw * RAD), s = FC.dsin(yaw * RAD), A = { X: [c, s, 0], Y: [-s, c, 0], Z: [0, 0, 1], o: [0, 0, 0] }; A.o = [e[0] - turn(A, e)[0] - away, e[1] - turn(A, e)[1] + side, up];
  const D = lift(A, B.D); return { ...B, D, frames: { ...B.frames, deck: D }, obstacles: B.obstacles.map(b => b.owner === 'deck' ? liftBox(A, b, b.id) : b), faces: B.faces.map(f => f.owner === 'deck' ? liftFace(A, f, f.id, f.owner) : f) };
}

/* ------------------------------------------------------------------ what the truck can stand on or hit */
const RAMP = { berth: true, start: 'seated', sea: 'still', trim: 0, dip: null, drift: null, ramp: 'auto', length: G.ramp.length, plate: 20, response: 'play' };
const swap = id => id.replace(/\.(E|W)$/, (_, k) => k === 'E' ? '.W' : '.E'); // the terminal's east is the world's west
const EDGE = 40;                        // synthetic, mm
const SHORE = (() => { // fixed boxes on the pier, in the berth frame
  const A = SITE.apron, z = [SITE.level, SITE.level + SITE.rail], W = { o: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, b = (id, s, l, h = z) => box(id, 'apron', W, s, l, h), O = G.opening.half, h = SITE.hinge;
  return [b('apron.rail.back', [A.s1, SITE.back], [A.l0 - 200, A.l1 + 200]), b('apron.rail.lookout', [h - 1000, SITE.back], [A.l1, A.l1 + 200]), b('apron.rail.west', [h - 1000, SITE.back], [A.l0 - 200, A.l0]),
    b('apron.rail.front.E', [h - 1000, h], [O, A.l1]), b('apron.rail.front.W', [h - 1000, h], [A.l0, -O]), b('apron.shed.W', [231500, 238500], [-19500, -8500], [100, 5500])];
})();
const WEST = new Set(['apron.rail.west', 'apron.shed.W']), shoreOf = set => set.street ? SHORE.filter(b => !WEST.has(b.id)) : SHORE;
const outlineOf = set => FC.deckOutline({ landing: set.landing });
/** Swap the far gate. q = 0 shut, 1 aside. The leaves fold inboard, towards the truck, as the near pair do.
 *  Gate 07: each knee pin sits PIN mm off the panel's middle, on the ramp side. On the middle the pair runs into itself at 20.9 degrees. */
const PIN = 30;
const farLeaves = (D, q, pin = PIN) => FC.leaves('deck.fargate', 'deck', D, SITE.gateX, F.gateHalf, F.leaf, q, -1).map(b => {
  if (!b.id.endsWith('2')) return b;
  const k = (b.id.includes('.E') ? -2 : 2) * pin * FC.dsin(q * 88 * RAD), move = p => p.map((v, i) => v + D.Y[i] * k);
  return { ...b, c: move(b.c), frame: { ...b.frame, o: move(b.frame.o) } };
});
/** The host's berth for this tick, plus the far end. Pure. m = {q, angle, phase}. */
function receive(B, m, set = DEFAULTS) {
  const R = { ...RAMP, landing: true }, T = berth(R, 0, 0, m.angle, m.phase, 1, 1), P = lift(M, T.P), A = set.street ? { ...SITE.apron, l0: -26000 } : SITE.apron, faces = B.faces.slice(), obstacles = B.obstacles.filter(b => b.id !== 'deck.fargate' || set.gate === 'fixed');
  if (!set.landing) { const i = faces.findIndex(f => f.id === 'deck.plate'), D = farDeck(B.D); faces[i] = { ...faces[i], poly: outlineOf(set).map(([x, y]) => at(D, x, y, 0).slice(0, 2)) }; }
  for (const f of T.faces) if (f.owner === 'ramp') faces.push(liftFace(M, f, f.id.replace('ramp', 'span'), 'span'));
  faces.push({ id: 'apron.deck', owner: 'apron', poly: [[A.s0, A.l0], [A.s1, A.l0], [A.s1, A.l1], [A.s0, A.l1]], P: [SITE.level, 0, 0] });
  for (const b of T.obstacles) { if (b.id.startsWith('ramp.')) obstacles.push(liftBox(M, b, swap(b.id.replace('ramp', 'span')), 'span')); else if (/^(berth\.|quay\.fence|quay\.gatepost)/.test(b.id)) obstacles.push(liftBox(M, b, swap(b.id.replace(/^berth|^quay/, 'apron')), 'apron')); }
  if (set.gate !== 'fixed') obstacles.push(...farLeaves(B.D, m.q)); obstacles.push(...shoreOf(set));
  return { ...B, faces, obstacles, span: P, terminal: T, angle: m.angle, phase: m.phase, gq: 1, gd: m.q, frames: { ...B.frames, span: P, apron: { o: [0, 0, SITE.level], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] } } };
}

/* ------------------------------------------------------------------ the mechanism, no truck of its own */
/** Where the ferry's end is, measured from the hinge. */
function lying(D) { const e = drop(M, farDeck(D)); return { side: -e.o[1], gap: e.o[0], up: e.o[2], yaw: FC.datan(e.X[1] / e.X[0]) / RAD }; }
const truckBoxes = T => T ? BOXES.map(([id, [x, y, z]]) => box(id, 'truck', T, x, y, z)) : [], meets = (T, zone) => truckBoxes(T).some(b => sat(b, zone).gap < 0);
const gateSweep = D => box('gate.sweep', 'deck', D, [SITE.gateX - F.leaf - 30, SITE.gateX + 30], [-F.gateHalf, F.gateHalf], [60, 1320]);
const rampSweep = box('ramp.sweep', 'span', M, [0, G.ramp.length + 450], [-G.ramp.half, G.ramp.half], [-900, 4300]);
/** How far a point stands outside every declared floor. 0 on one. Floors are convex and run anticlockwise. */
const adrift = (B, s, l) => { let best = Infinity; for (const f of B.faces) { let out = 0; const P = f.poly; for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length], n = Math.sqrt((c - a) ** 2 + (d - b) ** 2); if (n > 1e-6) out = Math.max(out, ((s - a) * (d - b) - (l - b) * (c - a)) / n); } if (out < best) best = out; if (best <= 0) return 0; } return best; };
/** Gate, ramp, toe, green and hold. Five facts, kept apart. step(D, body, tyres) once a tick; body is the truck's solved frame. */
class Terminal {
  constructor(set, note = () => {}) { Object.assign(this, { set, note, tick: 0, q: 0, angle: G.ramp.raisedDeg * RAD, phase: 'up', released: false, settled: 0, toe: null, aside: null, catch: null, above: false, gateBlocked: false, rampBlocked: false, mode: 'open', hold: { by: SITE.id, since: 0, why: 'unloading' }, once: new Set() }); }
  say(id, data) { if (!this.once.has(id)) { this.once.add(id); this.note(id, data); } }
  /** On the crossing: past the stop line on deck, and not yet on the apron. */
  static on(D, t) { return into(D, [t.s, t.y, t.z || 0])[0] > SITE.stop && t.s < SITE.hinge; }
  landing() { if (!this.toe) return this.phase; const lo = Math.min(...this.toe.over), hi = Math.max(...this.toe.over); return this.phase === 'hanging' || lo < 0 ? 'lost' : lo < G.landing.min ? 'short' : hi > G.landing.max ? 'over' : 'bearing'; }
  aligned(a = this.released ? SITE.align.keep : SITE.align) { const l = this.lie; return Math.abs(l.yaw) <= a.yaw && Math.abs(l.side) <= a.side; }
  /** What stops her leaving. An empty list is the only way to sail. */
  blocks(D, body, tyres, v) {
    const out = []; if (tyres.some(t => t.owner === 'span')) out.push('tyre on the ramp'); if (tyres.some(t => !t.owner)) out.push('tyre with nothing under it');
    if (body && meets(body, gateSweep(D))) out.push('truck in the gate sweep'); if (body && meets(body, rampSweep)) out.push('truck in the ramp sweep');
    const own = new Set(tyres.map(t => t.owner)); if (own.size > 1) out.push('truck half on, half off'); if (own.has('deck') && v !== 0) out.push('truck still rolling'); return out;
  }
  step(D, body, tyres = [], v = 0) {
    const { set } = this, W = SITE.time, L = G.ramp.length, t = this.tick++, R = { ...RAMP, landing: set.landing }, d = drop(M, farDeck(D)), line = outlineOf(set); this.lie = lying(D); this.gateBlocked = this.rampBlocked = false;
    if (this.mode === 'open') {
      if (t >= W.gate && this.q < 1 && set.gate === 'fold') { if (body && meets(body, gateSweep(D))) { this.gateBlocked = true; this.say('gate.held'); } else { this.say('gate.moving'); this.q = Math.min(1, q12(this.q + 1 / W.fold)); if (this.q === 1) { this.aside = t; this.note('gate.aside'); } } }
      if (this.phase === 'up' && set.ramp === 'auto' && this.aside !== null && t - this.aside >= W.ramp && this.aligned()) { this.phase = 'lowering'; this.note('ramp.lowering'); }
      if (!this.aligned()) this.say('out.of.line', { yaw: this.lie.yaw, side: this.lie.side });
    } else if (this.mode === 'closing') { // ramp first, then the gate, then the hold
      this.phase = 'up'; const top = G.ramp.raisedDeg * RAD;
      if (this.angle < top) { if (body && meets(body, rampSweep)) { this.rampBlocked = true; this.say('ramp.held.down'); } else this.angle = Math.min(top, q12(this.angle + top / W.raise)); }
      else if (this.q > 0) { if (body && meets(body, gateSweep(D))) { this.gateBlocked = true; this.say('gate.held.shut'); } else this.q = Math.max(0, q12(this.q - 1 / W.fold)); }
      else { this.mode = 'away'; this.hold = null; this.note('hold.released'); }
    }
    const s = FC.seat(R, d, line);
    if (this.phase === 'lowering') {
      if (body && meets(body, rampSweep)) { this.rampBlocked = true; this.say('ramp.held'); }
      else { const goal = s ? s.a : -.02, e = this.angle - goal, k = Math.min(.00122, .00016 + .022 * e); if (e <= k) { this.angle = goal; this.phase = s ? 'seated' : 'hanging'; this.catch = null; this.note(s ? 'ramp.seated' : 'toe.lost'); } else this.angle = q12(this.angle - k); }
    } else if (this.phase === 'seated') { if (s) this.angle = s.a; else { this.phase = 'hanging'; this.catch = q12(this.angle - G.ramp.catchDrop / L); this.note('toe.lost', { by: -Math.min(...FC.toeNow(R, this.angle, d, line).over) }); } }
    if (this.phase === 'hanging') {
      if (this.catch !== null && this.angle > this.catch) this.angle = Math.max(this.catch, q12(this.angle - .0035));
      if (!s) this.above = false; else if (s.a < this.angle) this.above = true; else if (this.above) { this.phase = 'seated'; this.angle = s.a; this.note('ramp.seated'); } else this.say('toe.under');
    }
    this.angle = q12(this.angle); this.toe = this.phase === 'up' || this.phase === 'lowering' ? null : FC.toeNow(R, this.angle, d, line);
    const ok = this.mode === 'open' && this.landing() === 'bearing' && this.aligned() && this.q === 1, free = !body || !meets(body, gateSweep(D)) && !meets(body, rampSweep) && tyres.every(t => t.owner); this.settled = ok && (this.released || free) ? this.settled + 1 : 0; // steel in the way keeps it red. Once green, only the berth can take it back
    if (!this.released && this.settled >= W.settle) { this.released = true; this.note('released'); }
    if (this.released && !ok) { this.released = false; this.note('release.withdrawn', { why: this.mode !== 'open' ? 'casting off' : this.landing() !== 'bearing' ? this.landing() : 'out of line' }); }
    return this;
  }
  /** Ask to sail. Refused with reasons, or the ramp starts up. */
  castOff(D, body, tyres, v) { if (this.mode !== 'open') return []; const b = this.blocks(D, body, tyres, v); if (b.length) this.note('sail.refused', { why: b }); else { this.mode = 'closing'; this.note('casting.off'); } return b; }
}

/** What refuses a truck step, or null. Support first, then the red light, then steel. Green is never asked about steel.
 *  c = {B, released, trail, steer, study}; from and to are two FC.measure results on the same tick. */
function refusal(c, from, to) {
  // Keep EDGE mm in hand at every edge: the ferry creeps under a stopped truck. A wheel already off may only come nearer.
  const way = Math.sign((to.p.s - from.p.s) * FC.dcos(to.p.h) + (to.p.l - from.p.l) * FC.dsin(to.p.h)) || 1, B = c.B;
  for (let i = 0; i < 4; i++) { const a = from.tyres[i], b = to.tyres[i], h = to.p.h + (b.id[0] === 'F' ? c.steer : 0), x = b.s + way * EDGE * FC.dcos(h), y = b.y + way * EDGE * FC.dsin(h); if (b.owner && adrift(B, x, y) <= 1) continue; if (adrift(B, b.s, b.y) < adrift(B, a.s, a.y)) continue; if (b.owner && adrift(B, x, y) < adrift(B, a.s + way * EDGE * FC.dcos(h), a.y + way * EDGE * FC.dsin(h))) continue; return { rule: 'support', tyre: b.id, at: [b.s, b.y, b.z] }; }
  if (!c.released) { const D = c.B.D; for (let i = 0; i < 4; i++) { const a = from.tyres[i], b = to.tyres[i], k = c.trail[i]; if (!Terminal.on(D, b)) continue; const deck = !Terminal.on(D, a) ? a.s < SITE.hinge : k && !k.ok ? k.deck : null; if (deck !== null && (deck ? b.s > a.s : b.s < a.s)) return { rule: 'release', tyre: b.id, at: [b.s, b.y, b.z] }; } }
  if (c.study) return null; let bad = null; const was = new Map(from.pairs.map(p => [p.part + '|' + p.site, p.gap]));
  for (const p of to.pairs) if (p.gap < 0 && (to.solved || p.kind !== 'under')) { const g = was.get(p.part + '|' + p.site); if (p.gap < Math.min(0, g === undefined ? Infinity : g) - 1e-6 && (!bad || p.gap < bad.gap)) bad = p; }
  return bad ? { rule: 'contact', pair: bad } : null;
}
/** Which side each wheel came onto the crossing from, and whether it was green at the time. Call once a tick after the step. */
const mark = (trail, D, tyres, released) => tyres.map((t, i) => !Terminal.on(D, t) ? null : trail[i] ? { ...trail[i], ok: trail[i].ok || released } : { deck: t.owner === 'deck', ok: released });

/* ------------------------------------------------------------------ the trial: core's Run, started at the other end */
const STANDING = [
  ['load', 'Ramp, deck and pier strength. How far the deck sinks under a loaded truck.'], ['tyres', 'Tyre squash and suspension travel. Tyres here are rigid 1 m discs, and wet timber has no grip figure.'],
  ['parts', 'Stakes, mirrors, lights and mudflaps sit outside the five declared boxes.'], ['berth', 'Apron level, ramp, swell, limits and timing are made up.'], ['hull', 'How deep the hull sits. The 860 mm question stays open and is not used here.'],
];
class Trial extends FC.Run {
  constructor(settings) {
    const set = settle(settings); super({ sea: set.sea, trim: set.trim, response: set.response });
    this.want = set; this.t = { s: -549000 - ARRIVAL.pose.y, l: ARRIVAL.pose.x - 500000, h: (ARRIVAL.pose.h + 90) * RAD, v: 0, steer: 0 }; this.trim = set.trim;
    this.events = []; this.seen = new Set(); this.unknown = STANDING.map(([id, text]) => ({ id, text, since: 0 })); this.low = {}; this.lows = new Map(); this.touching = new Map(); this.touches = 0; this.own = null; this.hashes = []; this.chain = FC.sha256(SITE.id);
    this.calls = []; this.shift = SITE.shift; this.shifts = new Float64Array(8192).fill(SITE.shift); this.sailing = 0; this.trail = [null, null, null, null]; this.refusals = [];
    this.gear = new Terminal(set, (id, data) => this.note(id, data)); this.hist.forEach(a => a.fill(0)); this.mech(); this.B = this.world(); this.m = FC.measure(this.B, this.t, null); this.fit = this.m.fit; this.anchor(); this.record();
  }
  /** Sea time carries on from the tick the ferry arrived. */
  sea(tick = this.tick) { return ARRIVAL.tick + tick; }
  ferry(tick, trim, shift) {
    const w = this.want, voyage = { ...this.set, drift: { mm: shift, tick: 0, over: 1 } }, B = berth(voyage, this.sea(tick), trim, ARRIVAL.angle, ARRIVAL.phase, ARRIVAL.gq, ARRIVAL.gd);
    return nudge(B, { yaw: w.yaw, side: w.side, up: w.water, away: w.drift ? w.drift.mm * ease((tick - w.drift.tick) / w.drift.over) : 0 });
  }
  mech() {
    if (!this.gear) return super.mech(); const g = this.gear;
    if (g.mode === 'away') { this.sailing++; this.shift = SITE.shift * (1 - ease(this.sailing / 1800)); } if (this.tick >= this.shifts.length) { const a = new Float64Array(this.shifts.length * 2); a.set(this.shifts); this.shifts = a; } this.shifts[this.tick] = this.shift;
    this.host = this.ferry(this.tick, this.trim, this.shift); g.step(this.host.D, this.m && this.m.solved && this.m.F, this.m ? this.m.tyres : [], this.t.v);
    this.angle = g.angle; this.phase = g.phase; this.gd = g.q; this.gq = 1; this.released = g.released; this.toe = g.toe; this.gateBlocked = g.gateBlocked;
  }
  world() { return this.gear ? receive(this.host, this.gear, this.want) : super.world(); }
  landing() { return this.gear ? this.gear.landing() : super.landing(); }
  /** One order from the page or the host. Logged with its tick, so a replay gives the same answer. */
  call(id) { this.calls.push([this.tick, id]); if (id === 'sail') return this.gear.castOff(this.B.D, this.m.F, this.m.tyres, this.t.v); }
  refuse(from, to) { return refusal({ B: this.B, released: this.released, trail: this.trail, steer: this.t.steer, study: this.set.response === 'study' }, from, to); }
  watch() {
    super.watch(); if (!this.gear) return; const m = this.m, all = o => m.tyres.every(k => k.owner === o), D = this.B.D, v = this.t.v;
    this.trail = mark(this.trail, D, m.tyres, this.released);
    if (all('apron')) { if (!this.landed) { this.landed = true; this.note('off'); } const b = SITE.bay, nose = at(m.F, 6340, 0, 0), side = Math.abs(this.t.h - Math.PI / 2) / RAD; if (v === 0 && Math.abs(at(m.F, 2000, 0, 0)[0] - b.s) < b.half && nose[1] > b.nose[0] && nose[1] < b.nose[1] && side < b.turn) this.once('lookout'); }
    if (this.landed && all('deck')) { this.landed = false; this.note('back.aboard'); }
    if (this.gear.mode === 'away' && this.sailing === 1) this.note('sailing', { truck: all('deck') ? 'aboard' : 'ashore' });
  }
  look(tick) {
    if (tick >= this.tick) return { ...super.look(this.tick), gear: this.gear, lie: this.gear.lie };
    const g = k => this.get(k, tick), trim = g('trim'), m = { q: g('gd'), angle: g('angle'), phase: FC.PHASES[g('phase')] }, H = this.ferry(tick, trim, this.shifts[tick]), B = receive(H, m, this.want), fit = { z: g('z'), along: g('along'), cross: g('cross'), residual: g('residual'), off: [] }, d = drop(M, farDeck(H.D));
    const toe = g('phase') > 1 ? FC.toeNow({ ...RAMP, landing: this.want.landing }, m.angle, d, outlineOf(this.want)) : null, lo = toe && Math.min(...toe.over), hi = toe && Math.max(...toe.over);
    return { B, m: FC.measure(B, { s: g('s'), l: g('l'), h: g('h') }, fit), tick, live: false, v: g('v'), steer: g('steer'), released: !!g('released'), engine: g('engine'), toe, landing: !toe ? m.phase : g('phase') === 3 || lo < 0 ? 'lost' : lo < G.landing.min ? 'short' : hi > G.landing.max ? 'over' : 'bearing', trim, slip: g('slip'), slipBy: null, moved: g('moved'), lie: lying(H.D) };
  }
  log(meta = {}) { return { format: 'malahat/1', ...meta, geometry: key(this.want), settings: this.want, ticks: this.tick, calls: this.calls, inputs: FC.pack(this.frames), hashes: this.hashes.slice(), final: this.hash() }; }
}
const MISSING = ['Shapes are checked at the end of each tick, with no sweep between ticks.', 'Gate leaves are held off the truck by one box round their whole path, not leaf by leaf.', 'Ramp against ferry and ferry against pier are not checked as steel. Only the toe overlap is.', 'Boxes and floor planes are the declared ones. Stakes, mirrors, lights and people are not in them.'];
/** One tick as a record: who holds each tyre, the smallest signed gap, and what was not looked at. It reports. It never permits. */
function report(run, tick = run.tick) {
  const v = run.look(tick), m = v.m, r = x => Math.round(x * 1000) / 1000, k = m.solved ? FC.worst(m.pairs) : null, u = m.solved ? FC.least(m.pairs, 'under') : null, d = m.solved ? FC.least(m.pairs, 'side') : null;
  const gap = e => e && { gapMm: r(e.gap), truck: e.part, zone: e.zone, against: e.site, owner: e.owner, atBerthMm: e.at.map(r), atWorldM: FC.xl(e.at), method: e.kind === 'under' ? 'vertical, exact between planes' : 'separating axis, lower bound' };
  return { format: 'malahat.record/1', tick, seaTick: run.sea(tick), units: { length: 'mm', angle: 'degrees', world: 'metres E N U' }, pose: { s: r(m.p.s), l: r(m.p.l), z: r(m.fit.z), headingDeg: r(m.p.h / RAD), worldM: FC.xl([m.p.s, m.p.l, m.fit.z]) },
    tyres: m.tyres.map(t => ({ id: t.id, on: t.owner, offPlaneMm: t.owner && Number.isFinite(t.off) ? r(t.off) : null })), verdict: !m.solved ? 'not covered' : k && k.gap < 0 ? 'contact' : 'clear', least: gap(k), leastUnder: gap(u), leastSide: gap(d),
    notCovered: m.solved ? MISSING : ['Fewer than three tyres have a surface, so the truck has no solved pose and no gap was measured.', ...MISSING], gate: r(v.B.gd), ramp: v.B.phase, rampDeg: r(v.B.angle / RAD), toeOverlapMm: v.toe ? v.toe.over.map(r) : null, landing: v.landing, lying: Object.fromEntries(Object.entries(v.lie).map(([a, b]) => [a, r(b)])), green: v.released };
}
const key = set => FC.sha256(JSON.stringify([G, SITE, ARRIVAL.deck, set.landing, set.gate]));
function replay(log, change = {}) {
  if (!log || log.format !== 'malahat/1') throw Error('This is not a Malahat input log.'); const run = new Trial({ ...log.settings, ...change }), calls = (log.calls || []).slice();
  for (const f of FC.unpack(log.inputs)) { while (calls.length && calls[0][0] === run.tick) run.call(calls.shift()[1]); run.step(FC.asInput(f)); if (run.ended) break; } return run;
}
/** The nearest height for the ferry's far end that lets a caught truck roll straight on. Advice from this model, not a promise.
 *  A generator: each next() tries one height, so a page can spread the work over frames. The value returned is the trim, or null. */
function* seek(run, way = 1, { rooms = [3, 0], step = 10 } = {}) {
  const T = G.trim.max, now = run.tick, shift = run.shift, t0 = { ...run.t }, fit0 = run.fit, was = run.trim, up = tick => at(run.ferry(tick, was, shift).D, LOA, 0, 0)[2]; let lo = now, hi = now; for (let t = now; t < now + 3600; t += 10) { if (up(t) < up(lo)) lo = t; if (up(t) > up(hi)) hi = t; }
  const clears = (trim, tick, room) => { const H = run.ferry(tick, trim, shift), s = FC.seat({ ...RAMP, landing: run.want.landing }, drop(M, farDeck(H.D)), outlineOf(run.want)); if (!s) return false; const B = receive(H, { q: 1, angle: s.a, phase: 'seated' }, run.want), near = at(H.D, LOA - 12000, 0, 0)[0]; let p = { s: t0.s, l: t0.l, h: t0.h }, fit = fit0; p = FC.advance(p, (way > 0 ? near : SITE.hinge + 2400) - p.s, 0); fit = null; // as if backed off first and rolled straight

    for (let d = 0; d < 21000; d += 50) { const m = FC.measure(B, p, fit, false); if (!m.solved || m.pairs.some(k => k.gap < room)) return false; fit = m.fit; if (way > 0 ? p.s - 2200 > SITE.hinge + 100 : p.s + 6340 < SITE.hinge - 6600) return true; p = FC.advance(p, 50 * way, 0); } return false; };
  const from = Math.round(was / 10) * 10; for (const room of rooms) for (let d = 0; d <= 2 * T; d += step) for (const trim of d ? [from - d, from + d] : [from]) if (Math.abs(trim) <= T) { if (clears(trim, lo, room) && clears(trim, hi, room)) return trim; yield trim; } return null;
}
const enough = (run, way, o) => { const g = seek(run, way, o); for (;;) { const r = g.next(); if (r.done) return r.value; } };
return { SITE, PIN, DEFAULTS, STANDING, M, ARRIVAL, RAMP, SHORE, shoreOf, lift, drop, farDeck, nudge, receive, farLeaves, lying, gateSweep, rampSweep, Terminal, refusal, mark, Trial, replay, report, MISSING, seek, enough, settle, key, outlineOf };
});
