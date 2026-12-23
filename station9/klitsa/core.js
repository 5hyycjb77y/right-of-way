/* First Crossing 02 · core
 *
 * The whole experiment with no graphics: declared geometry, moving deck, rigid ramp, four tyres,
 * truck hull, contact rules, evidence. One file, no imports. The page and Node load the same bytes,
 * so a host can replay an input log and compare hashes.
 *
 * Units are millimetres, radians and 60 Hz ticks.
 * Berth frame: s seaward, l left (east), z up. Origin is the quay edge at E500 N-549 U-4.5 m.
 *
 * Every dimension here is synthetic unless its comment names a source. Nothing in this file says
 * anything about a real ferry, a real berth or a real truck.
 */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FC = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
'use strict';

/* ------------------------------------------------------------------ exact-arithmetic trigonometry
 * Math.sin differs in the last bit between browser engines. These use only + - * / and sqrt, which
 * IEEE 754 pins down, so the same log gives the same hash in Chrome, Safari and Node. */
const PI = 3.141592653589793, RAD = PI / 180;
function kSin(x) { const z = x * x; return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10))))); }
function kCos(x) { const z = x * x; return 1 - .5 * z + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11))))); }
function quarter(x) { const n = Math.round(x / 1.5707963267948966); return [n & 3, x - n * 1.57079632673412561417 - n * 6.07710050650619224932e-11]; }
function dsin(x) { const [q, y] = quarter(x); return q === 0 ? kSin(y) : q === 1 ? kCos(y) : q === 2 ? -kSin(y) : -kCos(y); }
function dcos(x) { const [q, y] = quarter(x); return q === 0 ? kCos(y) : q === 1 ? -kSin(y) : q === 2 ? -kCos(y) : kSin(y); }
function datan(x) {
  let sign = 1; if (x < 0) { x = -x; sign = -1; }
  const inv = x > 1; if (inv) x = 1 / x;
  x = x / (1 + Math.sqrt(1 + x * x)); x = x / (1 + Math.sqrt(1 + x * x));
  const z = x * x; let t = 0; for (let k = 25; k >= 1; k -= 2) t = 1 / k - z * t;
  const r = 4 * x * t; return sign * (inv ? PI / 2 - r : r);
}
const dasin = x => datan(x / Math.sqrt(1 - x * x));
function datan2(y, x) {
  if (x > 0) return datan(y / x);
  if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
  return y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0;
}
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const q6 = x => { const r = Math.round(x * 1e6) / 1e6; return r === 0 ? 0 : r; };
const q12 = x => { const r = Math.round(x * 1e12) / 1e12; return r === 0 ? 0 : r; };
const ease = k => { k = clamp(k, 0, 1); return k * k * k * (k * (6 * k - 15) + 10); };

/* ------------------------------------------------------------------ SHA-256, synchronous */
const K256 = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
function sha256(text) {
  const n = text.length, len = ((n + 8 >> 6) + 1) * 64, m = new Uint8Array(len);
  for (let i = 0; i < n; i++) m[i] = text.charCodeAt(i) & 255;      // inputs are ASCII JSON
  m[n] = 128; const dv = new DataView(m.buffer); dv.setUint32(len - 4, n * 8); dv.setUint32(len - 8, Math.floor(n / 536870912));
  const h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]), w = new Uint32Array(64);
  const r = (x, k) => x >>> k | x << 32 - k;
  for (let p = 0; p < len; p += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(p + 4 * i);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (r(a, 7) ^ r(a, 18) ^ a >>> 3) + w[i - 7] + (r(b, 17) ^ r(b, 19) ^ b >>> 10); }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = k + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + (e & f ^ ~e & g) + K256[i] + w[i] | 0, t2 = (r(a, 2) ^ r(a, 13) ^ r(a, 22)) + (a & b ^ a & c ^ b & c) | 0;
      k = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
  }
  return Array.from(h, x => x.toString(16).padStart(8, '0')).join('');
}

/* ------------------------------------------------------------------ declared geometry */
const GEO = {
  id: 'first-crossing-02', rev: 2, units: 'mm', hz: 60,
  origin: { E: 500, N: -549, U: -4.5, note: 'XL/NOTES.md provisional quay edge' },
  water: -1500,                                   // U -6, XL/NOTES.md
  start: { s: -22997.09, l: 130.68, h: -0.026133673 }, // the proven XL stop, XL/NOTES.md
  quay: { back: -36000, half: 33000 },            // the flat of the quay. Past it XL's approach road starts to climb.

  // machines/spec.ts flatbed, as listed in XL/NOTES.md. [forward], [left], [up].
  truck: {
    id: 'flatbed', wheelbase: 4990, wheelRadius: 500,
    tyres: [['FL', 4990, 900], ['FR', 4990, -900], ['RL', 0, 830], ['RR', 0, -830]],
    boxes: {
      undercarriage: [[-2200, 6340], [-1200, 1200], [50, 450]],
      deck: [[-2200, 4300], [-1200, 1200], [400, 1120]],
      cab: [[4300, 6340], [-1095, 1095], [400, 2475]],
      bulkhead: [[4000, 4300], [-1200, 1200], [1120, 2230]],
      crate: [[-400, 2350], [-1040, 1040], [1120, 2060]],
    },
  },

  // Boarding span: from the face of the rail post at E497.04 to the face of the post at E502.96.
  opening: { half: 2800, gateS: -350, leaf: 1400 },
  ramp: {
    length: 6000, lane: 3600, half: 2050,        // hinge axis to toe; clear between kerbs; half overall width
    // The handrail starts low and rakes up to its first full post. Square to the hinge, its top leaned 178 mm through the shut quay gate with the ramp up.
    kerb: { w: 150, h: 150 }, rail: { w: 60, h: 1050, r: 24, x: 150, low: 380, full: 560 },
    toe: { zone: 900, plate: 20, bevel: 120, nose: 6 }, // flat toe plate, 20 mm thick, last 120 mm bevelled to 6 mm
    girder: 380, raisedDeg: 38, catchDrop: 120,  // hoist slack stops the toe this far below its last bearing
  },
  landing: { nominal: 500, min: 150, max: 850 }, // allowable toe travel on the deck, before the ribs meet the deck edge

  // Length, breadth, depth and load line draft are read off the supplied reference plan. The rest is synthetic.
  ferry: {
    loa: 47549, half: 6020, depth: 2743, draft: 2283, endZ: -180,
    pivot: [23774.5, 0, -1320],
    end: [[0, 2600], [700, 3900], [2000, 5000], [4200, 5700], [7000, 5900]],
    lane: 3500, casing: [6200, 41349], gateX: 2300, gateHalf: 3000, leaf: 1500, bridge: [19500, 28050, 4300],
  },
  // Berth sequence, ticks.
  time: { docked: 480, deckGate: 330, quayGate: 480, fold: 210, lower: 780, settle: 75 },
  // Gentle synthetic swell. [amplitude, period s, phase]
  swell: { heave: [30, 6.3, .4], pitch: [34, 5.2, 1.9], roll: [.35 * RAD, 7.7, .9], surge: [45, 11.3, 2.2], sway: [25, 9.1, 4], yaw: [.04 * RAD, 13.7, 5.1] },
  trim: { rate: .6, max: 300 },                  // mm per tick at the berth end
};
// The same published law and numbers as RoW drive() on its quick profile. A stand-in only: RoW's own
// controller replaces this function at integration.
const PACE = { v: 11000 * 1.12, a: 5200 * 1.22, brake: 5200 * 1.8 * 1.12 * 1.12, reverse: .45, rack: 2.1, falloff: .45, lock: 44.9601768502324 };

/* A scenario is the declared starting condition. Change one, replay the same inputs, compare. */
const DEFAULTS = {
  berth: true,             // false leaves the quay as XL has it: no gate, no ramp, no ferry, the rail unbroken
  start: 'arrival',        // arrival | seated
  sea: 'swell',            // still | swell
  trim: 0,                 // mm at the berth end when the run starts
  dip: null,               // {mm, tick, half}: deck end drops and returns, the v1 pulse shape
  drift: null,             // {mm, tick, over}: ferry eases off the fenders
  landing: true,           // false removes the first 1.5 m of the deck end
  ramp: 'auto',            // auto | high (held up)
  length: 6000,            // hinge to toe
  plate: 20,               // toe plate thickness
  response: 'play',        // play stops at contact. study passes through and records.
};
const within = (a, b) => x => typeof x === 'number' && x >= a && x <= b, among = (...v) => x => v.includes(x), shape = parts => x => x === null || typeof x === 'object' && Object.keys(x).every(k => k in parts) && Object.entries(parts).every(([k, ok]) => x[k] === undefined ? ok.maybe : ok(x[k]));
const maybe = f => Object.assign(x => f(x), { maybe: true }), LONGEST = 36000; // ten minutes of ticks
const ALLOW = {
  berth: among(true, false), start: among('arrival', 'seated'), sea: among('still', 'swell'), trim: within(-300, 300), landing: among(true, false), ramp: among('auto', 'high'), length: within(4000, 20000), plate: within(6, 60), response: among('play', 'study'),
  dip: shape({ mm: within(-600, 600), tick: within(0, LONGEST), half: maybe(within(10, 2000)) }), drift: shape({ mm: within(-300, 9000), tick: within(0, LONGEST), over: maybe(within(10, 6000)) }),
};
function settle(x) {
  const o = { ...DEFAULTS, ...(x || {}) };
  for (const k of Object.keys(o)) { if (!(k in DEFAULTS)) throw Error('Unknown setting ' + k); if (!ALLOW[k](o[k])) throw Error('Setting ' + k + ' is outside what this toy models'); }
  return o;
}

/* ------------------------------------------------------------------ frames and small vectors */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const n = Math.sqrt(dot(a, a)); return [a[0] / n, a[1] / n, a[2] / n]; };
const at = (F, x, y, z) => [F.o[0] + F.X[0] * x + F.Y[0] * y + F.Z[0] * z, F.o[1] + F.X[1] * x + F.Y[1] * y + F.Z[1] * z, F.o[2] + F.X[2] * x + F.Y[2] * y + F.Z[2] * z];
const into = (F, p) => { const d = [p[0] - F.o[0], p[1] - F.o[1], p[2] - F.o[2]]; return [dot(d, F.X), dot(d, F.Y), dot(d, F.Z)]; };
const QUAY = { o: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const wave = ([a, T, p], t) => a * dsin(2 * PI * t / (60 * T) + p);
function pulse(d, tick) { return d ? d.mm * Math.max(0, 1 - Math.abs(tick - d.tick) / (d.half || 80)) : 0; }

/** Rigid pose of the ferry. Deck coordinates: x inboard from the berth end, y left, z up from the deck. */
function deckFrame(set, tick, trim) {
  const F = GEO.ferry, on = set.sea === 'swell' ? 1 : 0, W = GEO.swell;
  const away = set.start === 'arrival' ? 9000 * (1 - ease(tick / GEO.time.docked)) : 0;
  const drift = set.drift ? set.drift.mm * ease((tick - set.drift.tick) / (set.drift.over || 150)) : 0;
  const lift = trim + on * wave(W.pitch, tick) - pulse(set.dip, tick);          // at the berth end
  const pitch = datan(lift / F.pivot[0]), roll = on * wave(W.roll, tick), yaw = on * wave(W.yaw, tick);
  const cp = dcos(pitch), sp = dsin(pitch), cr = dcos(roll), sr = dsin(roll), cy = dcos(yaw), sy = dsin(yaw);
  const turn = v => [v[0] * cy - v[1] * sy, v[0] * sy + v[1] * cy, v[2]];
  const X = turn([cp, 0, -sp]), Y = turn([sp * sr, cr, cp * sr]), Z = turn([sp * cr, -sr, cp * cr]);
  const P = F.pivot, c = [set.length - GEO.landing.nominal + P[0] + away + drift + on * wave(W.surge, tick), on * wave(W.sway, tick), F.endZ + P[2] + on * wave(W.heave, tick)];
  const o = [0, 1, 2].map(i => c[i] - X[i] * P[0] - Y[i] * P[1] - Z[i] * P[2]);
  return { o, X, Y, Z };
}
function rampFrame(a) { const c = dcos(a), s = dsin(a); return { o: [0, 0, 0], X: [c, 0, s], Y: [0, 1, 0], Z: [-s, 0, c] }; }

function deckOutline(set) {
  const F = GEO.ferry, cut = set.landing ? 0 : 1500, near = [];
  for (const [x, y] of F.end) if (x >= cut) near.push([x, y]);
  if (cut) { const a = F.end[1], b = F.end[2], k = (cut - a[0]) / (b[0] - a[0]); near.unshift([cut, a[1] + k * (b[1] - a[1])]); }
  const far = F.end.map(([x, y]) => [F.loa - x, y]).reverse(), side = near.concat(far);
  return side.map(([x, y]) => [x, -y]).concat(side.slice().reverse());      // anticlockwise in (s, l)
}

/** Lowest ramp angle that keeps the rigid toe plate on or above the deck. Null when no steel is over deck.
 *  Closed form. A toe corner meets the deck plane, or the deck's end edge meets the flat underside. */
function seat(set, D, outline) {
  const L = set.length, t = set.plate, H = GEO.ramp.half, P = planeOf(D), edgeS = endEdge(D, outline);
  const toeS = a => L * dcos(a) + t * dsin(a); let best = null;
  const offer = (a, l) => { if (toeS(a) >= edgeS(l) - 1e-6 && (best === null || a > best)) best = a; };
  const toe = l => { const p = L - P[1] * t, q = t + P[1] * L, K = Math.sqrt(p * p + q * q); return datan(q / p) + dasin((P[0] + P[2] * l) / K); };
  const lip = l => { const s = edgeS(l), z = zAt(P, s, l), K = Math.sqrt(s * s + z * z); return datan(z / s) + dasin(t / K); };
  for (const l of [-H, H]) { offer(toe(l), l); offer(lip(l), l); }
  if (best === null) return null;
  // A slightly yawed ferry can leave one toe corner over water. Test the point where the toe crosses the edge.
  const S = toeS(best), e0 = edgeS(-H) - S, e1 = edgeS(H) - S;
  if (e0 * e1 < 0) { const l = -H + 2 * H * e0 / (e0 - e1); offer(toe(l), l); }
  return { a: best };
}
const endEdge = (D, outline) => { const e0 = outline[0], e1 = outline[outline.length - 1], p0 = at(D, e0[0], e0[1], 0), p1 = at(D, e1[0], e1[1], 0); return l => p0[0] + (p1[0] - p0[0]) * (l - p0[1]) / (p1[1] - p0[1]); };
/** Where the toe sits on the deck, corner by corner. over > 0 is steel on deck. over < 0 is open water. */
function toeReport(set, a, plane, edgeS) {
  const c = dcos(a), s = dsin(a), t = set.plate, S = set.length * c + t * s, Z = set.length * s - t * c, H = GEO.ramp.half;
  return { toeS: S, toeZ: Z, over: [S - edgeS(H), S - edgeS(-H)], lift: [Z - zAt(plane, S, H), Z - zAt(plane, S, -H)] };
}
function toeNow(set, a, D, outline) { return toeReport(set, a, planeOf(D), endEdge(D, outline)); }

/* planes as z = A + B s + C l */
function planeOf(F, up = 0) { const p = at(F, 0, 0, up), n = F.Z, B = -n[0] / n[2], C = -n[1] / n[2]; return [p[2] - B * p[0] - C * p[1], B, C]; }
const zAt = (P, s, l) => P[0] + P[1] * s + P[2] * l;
/** Part of the line c + t u, a <= t <= b, inside an anticlockwise convex polygon. */
function lineIn(poly, cs, cl, us, ul, a, b) {
  for (let i = 0, n = poly.length; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n], ex = q[0] - p[0], ey = q[1] - p[1];
    const c0 = ex * (cl - p[1]) - ey * (cs - p[0]), c1 = ex * ul - ey * us;
    if (Math.abs(c1) < 1e-9) { if (c0 < 0) return null; } else { const t = -c0 / c1; if (c1 > 0) { if (t > a) a = t; } else if (t < b) b = t; }
    if (a > b) return null;
  }
  return [a, b];
}
function clip(subject, by) {
  let out = subject;
  for (let i = 0, n = by.length; i < n && out.length; i++) {
    const p = by[i], q = by[(i + 1) % n], ex = q[0] - p[0], ey = q[1] - p[1], inp = out; out = [];
    const side = v => ex * (v[1] - p[1]) - ey * (v[0] - p[0]);
    for (let j = 0; j < inp.length; j++) {
      const u = inp[j], v = inp[(j + 1) % inp.length], a = side(u), b = side(v);
      if (a >= 0) out.push(u);
      if (a > 0 && b < 0 || a < 0 && b > 0) { const k = a / (a - b); out.push([u[0] + k * (v[0] - u[0]), u[1] + k * (v[1] - u[1])]); }
    }
  }
  return out;
}

/* ------------------------------------------------------------------ oriented boxes */
function box(id, owner, F, x, y, z, kind = 'side') {
  const h = [(x[1] - x[0]) / 2, (y[1] - y[0]) / 2, (z[1] - z[0]) / 2];
  return { id, owner, kind, c: at(F, (x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2), A: [F.X, F.Y, F.Z], h, r: Math.sqrt(dot(h, h)) };
}
/** Separating axes for two boxes. Positive is a lower bound on the true gap. Negative is penetration depth. */
function sat(a, b) {
  const d = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]]; let best = -Infinity, axis = null;
  const test = v => {
    const k = dot(d, v), gap = Math.abs(k) - reach(a, v) - reach(b, v);
    if (gap > best) { best = gap; axis = k < 0 ? [-v[0], -v[1], -v[2]] : v; }
  };
  for (const v of a.A) test(v); for (const v of b.A) test(v);
  for (const u of a.A) for (const v of b.A) { const w = cross(u, v), n = dot(w, w); if (n > 1e-6) { const k = Math.sqrt(n); test([w[0] / k, w[1] / k, w[2] / k]); } }
  return { gap: best, axis };
}
const reach = (b, v) => b.h[0] * Math.abs(dot(b.A[0], v)) + b.h[1] * Math.abs(dot(b.A[1], v)) + b.h[2] * Math.abs(dot(b.A[2], v));
/** A point of a where a and b come closest: the deepest end of the stretch where they face each other. */
function touch(a, b, axis) {
  const p = a.c.slice(), to = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]], n = b.A.reduce((m, v) => Math.abs(dot(v, axis)) > Math.abs(dot(m, axis)) ? v : m), lean = dot(n, axis);
  for (let i = 0; i < 3; i++) {
    const A = a.A[i], k = dot(axis, A), c = dot(to, A), r = b.h[0] * Math.abs(dot(A, b.A[0])) + b.h[1] * Math.abs(dot(A, b.A[1])) + b.h[2] * Math.abs(dot(A, b.A[2])), lo = Math.max(-a.h[i], c - r), hi = Math.min(a.h[i], c + r);
    const w = lo > hi ? Math.sign(c) * a.h[i] : k > 1e-4 ? hi : k < -1e-4 ? lo : lean && dot(n, A) / lean > 1e-4 ? hi : lean && dot(n, A) / lean < -1e-4 ? lo : (lo + hi) / 2; // flat against the axis: the end b leans into
    for (let j = 0; j < 3; j++) p[j] += w * A[j];
  }
  return p;
}

/* ------------------------------------------------------------------ the berth at one tick */
/** A 160 mm thick, 1,150 mm high bulwark standing just inside the hull edge from a to b. */
function wall(id, D, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.sqrt(dx * dx + dy * dy), c = dx / n, s = dy / n, mix = (p, q) => [0, 1, 2].map(i => D.X[i] * p + D.Y[i] * q);
  const G = { o: at(D, a[0], a[1], 0), X: mix(c, s), Y: mix(-s, c), Z: D.Z }, inward = -a[1] * c > 0; // which side of a-b the lane is on
  const w = box(id, 'deck', G, [0, n], inward ? [0, 160] : [-160, 0], [0, 1150]); w.frame = G; w.length = n; w.inward = inward ? 1 : -1; return w;
}
/** Two hinged leaves per side. q = 0 shut, 1 folded aside. dir is the way the knee travels. */
function leaves(name, owner, F, x0, half, w, q, dir) {
  const a = q * 88 * RAD, c = dcos(a), s = dsin(a), out = [];
  for (const [tag, side] of [['E', 1], ['W', -1]]) {
    const leaf = (n, x, y, dx, dy) => {
      const X = [F.X[0] * dx + F.Y[0] * dy, F.X[1] * dx + F.Y[1] * dy, F.X[2] * dx + F.Y[2] * dy], Y = [-F.X[0] * dy + F.Y[0] * dx, -F.X[1] * dy + F.Y[1] * dx, -F.X[2] * dy + F.Y[2] * dx];
      const G = { o: at(F, x, y, 0), X, Y, Z: F.Z };
      const b = box(name + '.' + tag + n, owner, G, [0, w - 20], [-30, 30], [90, 1290]); b.frame = G; b.w = w; out.push(b);
    };
    const kx = x0 + dir * w * s, ky = side * (half - w * c);
    leaf(1, x0, side * half, dir * s, -side * c);
    leaf(2, kx, ky, -dir * s, -side * c);
  }
  return out;
}
/** Everything the truck can stand on or hit, for one tick. Pure function of its arguments. */
function berth(set, tick, trim, angle, phase, gq, gd) {
  const R = GEO.ramp, F = GEO.ferry, D = deckFrame(set, tick, trim), P = rampFrame(angle), outline = deckOutline(set), H = R.lane / 2, L = set.length;
  const faces = [{ id: 'quay.top', owner: 'quay', poly: [[GEO.quay.back, -GEO.quay.half], [0, -GEO.quay.half], [0, GEO.quay.half], [GEO.quay.back, GEO.quay.half]], P: [0, 0, 0] }];
  // No berth, and the quay is what XL has today: one unbroken rail with water behind it.
  if (!set.berth) return { set, tick, D, P, outline, faces, obstacles: [box('quay.rail', 'quay', QUAY, [0, 1000], [-34000, 34000], [0, 910])], angle, phase, gq, gd, trim, frames: { quay: QUAY, ramp: P, deck: D } };
  if (phase === 'seated' || phase === 'hanging') {
    const k = L - R.toe.bevel, p = at(P, k, 0, 0), e = at(P, L, 0, R.toe.nose - set.plate), m = (e[2] - p[2]) / (e[0] - p[0]);
    const quad = (a, b) => [[a, -H], [b, -H], [b, H], [a, H]];
    faces.push({ id: 'ramp.plate', owner: 'ramp', poly: quad(0, p[0]), P: [0, P.X[2] / P.X[0], 0] });
    faces.push({ id: 'ramp.toe', owner: 'ramp', poly: quad(p[0], e[0]), P: [p[2] - m * p[0], m, 0] });
  }
  faces.push({ id: 'deck.plate', owner: 'deck', poly: outline.map(([x, y]) => { const p = at(D, x, y, 0); return [p[0], p[1]]; }), P: planeOf(D) });

  const O = GEO.opening, o = [], up = phase === 'up' || phase === 'lowering';
  for (const [tag, k] of [['E', 1], ['W', -1]]) {
    const y = (a, b) => k > 0 ? [a, b] : [-b, -a];
    o.push(box('quay.rail.' + tag, 'quay', QUAY, [0, 1000], y(O.half, 34000), [0, 910]));
    o.push(box('quay.gatepost.' + tag, 'quay', QUAY, [O.gateS - 70, O.gateS + 70], y(O.half, O.half + 140), [0, 1500]));
    o.push(box('quay.fence.' + tag, 'quay', QUAY, [-60, 0], y(R.half + 70, O.half), [0, 1100]));
    o.push(box('berth.tower.' + tag, 'quay', QUAY, [L * .52, L * .52 + 380], y(R.half + 250, R.half + 630), [-1000, 6400]));
    o.push(box('ramp.kerb.' + tag, 'ramp', P, [0, L - R.toe.bevel], y(H, H + R.kerb.w), [0, R.kerb.h]));
    const V = R.rail, by = y(H + R.kerb.w, H + R.kerb.w + V.w), up = V.h - V.r - V.low, run = V.full - V.x, len = Math.sqrt(run * run + up * up), c = run / len, d = up / len;
    const rake = { o: at(P, V.x, 0, V.low), X: P.X.map((v, i) => v * c + P.Z[i] * d), Y: P.Y, Z: P.X.map((v, i) => P.Z[i] * c - v * d) };
    o.push(box('ramp.rail.' + tag, 'ramp', P, [V.full - V.r, L - 350], by, [0, V.h]));
    o.push(box('ramp.rail.low.' + tag, 'ramp', P, [V.x - V.r, V.full - V.r], by, [0, V.low + V.r]));
    o.push(box('ramp.rail.rake.' + tag, 'ramp', rake, [-V.r, len + V.r], by, [-V.r, V.r]));
    o.push(box('deck.bulwark.' + tag, 'deck', D, [250, F.gateX], y(2850, 4300), [0, 1150]));
    o.push(box('deck.casing.' + tag, 'deck', D, F.casing, y(F.lane, F.half - 120), [0, 2750]));
  }
  if (up) o.push(box('ramp.plate', 'ramp', P, [0, L], [-R.half, R.half], [-R.girder, 0], 'ramp'));
  o.push(box('berth.beam', 'quay', QUAY, [L * .52, L * .52 + 380], [-2680, 2680], [6000, 6400], 'overhead'));
  // Bulwarks follow the hull edge between the wing housings and the casings, at both ends.
  for (const [end, X] of [['', x => x], ['far.', x => F.loa - x]]) for (const [tag, k] of [['E', 1], ['W', -1]]) {
    for (let i = 2; i < F.end.length; i++) o.push(wall('deck.side.' + end + tag + (i - 1), D, [X(F.end[i - 1][0]), k * F.end[i - 1][1]], [X(F.end[i][0]), k * F.end[i][1]]));
    if (end) o.push(box('deck.bulwark.' + end + tag, 'deck', D, [F.loa - F.gateX, F.loa - 250], k > 0 ? [2850, 4300] : [-4300, -2850], [0, 1150]));
  }
  o.push(box('deck.bridge', 'deck', D, [F.bridge[0], F.bridge[1]], [-F.half, F.half], [F.bridge[2], F.bridge[2] + 300], 'overhead'));
  o.push(box('deck.fargate', 'deck', D, [F.loa - F.gateX - 60, F.loa - F.gateX], [-F.gateHalf, F.gateHalf], [90, 1290]));
  for (const b of leaves('quay.gate', 'quay', QUAY, O.gateS, O.half, O.leaf, gq, -1)) o.push(b);
  for (const b of leaves('deck.gate', 'deck', D, F.gateX, F.gateHalf, F.leaf, gd, 1)) o.push(b);
  return { set, tick, D, P, outline, faces, obstacles: o, angle, phase, gq, gd, trim, frames: { quay: QUAY, ramp: P, deck: D } };
}

/** Rubber fingers along the toe, for shoes and chair wheels. The deck rolls under a rigid toe and lifts one corner of it by up to 25 mm, so each
 *  finger hangs from the end of the bevel and lies on the deck by itself. A truck presses them flat, and its tyres are measured without them. P is a
 *  ramp's frame and D the deck's, both in one frame, so either end of the ferry can ask. lies is false for a finger that only hangs. */
const FINGER = { n: 12, reach: 400, tip: 4, droop: 12 };
function fingers(P, D, L = GEO.ramp.length) {
  const T = GEO.ramp.toe, half = GEO.ramp.lane / 2, w = 2 * half / FINGER.n, deck = planeOf(D), out = [], c = dcos(FINGER.droop * RAD), s = dsin(FINGER.droop * RAD);
  const flat = Math.sqrt(P.X[0] * P.X[0] + P.X[1] * P.X[1]), way = [P.X[0] / flat, P.X[1] / flat];
  for (let i = 0; i < FINGER.n; i++) {
    const edge = [i, i + 1].map(k => at(P, L, k * w - half, T.nose - T.plate)), end = edge.map(p => [p[0] + way[0] * FINGER.reach, p[1] + way[1] * FINGER.reach]);
    const hung = edge.map(p => p.map((v, k) => v + FINGER.reach * (P.X[k] * c - P.Z[k] * s))), z = Math.max(...end.map(p => zAt(deck, p[0], p[1]))) + FINGER.tip, lies = z >= hung[0][2];
    const tip = lies ? end.map(p => [p[0], p[1], z]) : hung, run = (tip[0][0] - edge[0][0]) * way[0] + (tip[0][1] - edge[0][1]) * way[1], m = (tip[0][2] - edge[0][2]) / run, B = m * way[0], C = m * way[1];
    out.push({ edge, tip, lies, poly: [edge[0], tip[0], tip[1], edge[1]].map(p => [p[0], p[1]]), P: [edge[0][2] - B * edge[0][0] - C * edge[0][1], B, C] });
  }
  return out;
}

/* ------------------------------------------------------------------ tyres, pose and hull */
/** A rigid 1 m tyre rolling along u. Highest surface it can touch, and what lies straight below the axle. */
function rest(faces, cs, cl, us, ul, r) {
  let z = -Infinity, face = null, t0 = 0, under = null, uz = -Infinity;
  for (const f of faces) {
    const k = lineIn(f.poly, cs, cl, us, ul, -r, r); if (!k) continue;
    const z0 = zAt(f.P, cs, cl), m = f.P[1] * us + f.P[2] * ul, t = clamp(r * m / Math.sqrt(1 + m * m), k[0], k[1]);
    const h = z0 + m * t + Math.sqrt(r * r - t * t) - r;
    if (h > z) { z = h; face = f; t0 = t; }
    if (k[0] <= 0 && k[1] >= 0 && z0 > uz) { uz = z0; under = f; }
  }
  return { z, t: t0, face, under };
}
/** RoW station9/support.ts: least-squares plane in the vehicle frame. Same arithmetic, exact trig. */
function plane(samples) {
  let a = 0, b = 0, z = 0; const n = samples.length;
  for (const [f, l, h] of samples) { a += f; b += l; z += h; } a /= n; b /= n; z /= n;
  let ff = 0, ll = 0, fl = 0, fz = 0, lz = 0;
  for (const [f, l, h] of samples) { ff += (f - a) * (f - a); ll += (l - b) * (l - b); fl += (f - a) * (l - b); fz += (f - a) * (h - z); lz += (l - b) * (h - z); }
  const det = ff * ll - fl * fl; if (!(det > 1e-4)) return null;
  const along = (fz * ll - lz * fl) / det, crossed = (lz * ff - fz * fl) / det, base = z - a * along - b * crossed;
  let residual = 0; const off = samples.map(([f, l, h]) => h - (base + f * along + l * crossed)); for (const x of off) residual = Math.max(residual, Math.abs(x));
  return { z: base, along, cross: crossed, residual, off };
}
/** Vehicle axes that lie exactly in the solved contact plane. */
function body(p, fit) {
  const c = dcos(p.h), s = dsin(p.h), turn = v => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  const U = unit([-fit.along, -fit.cross, 1]), X = unit([1, 0, fit.along]), Y = cross(U, X);
  return { o: [p.s, p.l, fit.z], X: turn(X), Y: turn(Y), Z: turn(U) };
}
const BOXES = Object.entries(GEO.truck.boxes), HULL = GEO.truck.boxes.undercarriage;
const zone = f => f > GEO.truck.wheelbase ? 'nose' : f < 0 ? 'tail' : 'belly';
/** Contacts, pose, underside gaps and side gaps for a truck at plan pose p. Nothing is smoothed or corrected. */
function measure(B, p, last, sides = true) {
  const T = GEO.truck, c = dcos(p.h), s = dsin(p.h), tyres = [];
  for (const [id, f, l] of T.tyres) {
    const cs = p.s + c * f - s * l, cl = p.l + s * f + c * l, r = rest(B.faces, cs, cl, c, s, T.wheelRadius);
    tyres.push({ id, f, l, s: cs, y: cl, z: r.z, t: r.t, face: r.face && r.face.id, owner: r.under ? r.face.owner : null, under: r.under && r.under.id });
  }
  const on = tyres.filter(t => t.owner); let fit = on.length >= 3 ? plane(on.map(t => [t.f, t.l, t.z])) : null; const solved = !!fit;
  if (!fit) fit = last || { z: 0, along: 0, cross: 0, residual: Infinity, off: [] };
  if (solved) on.forEach((t, i) => { t.off = fit.off[i]; });
  const F = body(p, fit), pairs = [];
  // Underside. Both faces are planes, so the least gap over their overlap is at a corner of that overlap.
  const quad = [[HULL[0][0], HULL[1][0]], [HULL[0][1], HULL[1][0]], [HULL[0][1], HULL[1][1]], [HULL[0][0], HULL[1][1]]].map(([f, l]) => { const v = at(F, f, l, HULL[2][0]); return [v[0], v[1]]; });
  const under = planeOf(F, HULL[2][0]);
  for (const f of B.faces) {
    let best = null;
    for (const v of clip(quad, f.poly)) { const g = zAt(under, v[0], v[1]) - zAt(f.P, v[0], v[1]); if (!best || g < best.gap) best = { gap: g, v }; }
    if (!best) continue;
    const w = [best.v[0], best.v[1], zAt(f.P, best.v[0], best.v[1])], k = into(F, w);
    pairs.push({ part: 'undercarriage', site: f.id, owner: f.owner, kind: 'under', gap: best.gap, at: w, truck: k, zone: zone(k[0]) });
  }
  if (sides) {
    const mine = BOXES.map(([id, [x, y, z]]) => box(id, 'truck', F, x, y, z));
    for (const o of B.obstacles) for (const m of mine) {
      const d = [o.c[0] - m.c[0], o.c[1] - m.c[1], o.c[2] - m.c[2]], far = Math.sqrt(dot(d, d)) - o.r - m.r; if (far > 1200) continue;
      const k = sat(m, o); if (k.gap > 3000) continue;
      const w = touch(m, o, k.axis), v = into(F, w); pairs.push({ part: m.id, site: o.id, owner: o.owner, kind: o.kind, gap: k.gap, at: w, truck: v, zone: zone(v[0]) });
    }
  }
  return { p, tyres, fit, solved, F, pairs, bearing: on.length };
}
const least = (pairs, kind) => pairs.reduce((a, b) => b.kind === kind && (!a || b.gap < a.gap) ? b : a, null);
const worst = pairs => pairs.reduce((a, b) => !a || b.gap < a.gap ? b : a, null);

/** RoW drive(): target speed, brake law, rack step. Returns the commanded step. */
function standIn(t, input) {
  const power = input.brake ? 0 : clamp(input.throttle, -1, 1), target = power * PACE.v * (power < 0 ? PACE.reverse : 1);
  const rate = (t.v * power <= 0 ? PACE.brake : PACE.a) / 60;
  t.v = q6(t.v + clamp(target - t.v, -rate, rate));
  const lock = PACE.lock * (1 - PACE.falloff * Math.abs(t.v / PACE.v));
  t.steer = q6(t.steer + clamp(clamp(input.steer, -1, 1) * lock - t.steer, -PACE.rack, PACE.rack));
  return t.v / 60;
}
function advance(p, len, steer) {
  if (Math.abs(len) < .01) return p;
  if (Math.abs(steer) < .001) return { s: p.s + len * dcos(p.h), l: p.l + len * dsin(p.h), h: p.h };
  const k = dsin(steer * RAD) / dcos(steer * RAD), da = len * k / GEO.truck.wheelbase, chord = 2 * dsin(da / 2) * GEO.truck.wheelbase / k;
  return { s: p.s + chord * dcos(p.h + da / 2), l: p.l + chord * dsin(p.h + da / 2), h: p.h + da };
}

/** Remember each tyre in the coordinates of whatever is carrying it. */
const anchors = (B, m) => m.tyres.map(t => { const o = t.owner || 'quay', k = into(B.frames[o], [t.s, t.y, Number.isFinite(t.z) ? t.z : 0]); return { id: t.id, owner: o, k, f: t.f, l: t.l }; });
/** Carry a truck on its anchors. Least squares when the owners disagree, and the disagreement is kept. */
function carry(B, an) {
  const W = an.map(a => at(B.frames[a.owner], a.k[0], a.k[1], a.k[2])); let ws = 0, wl = 0, cf = 0, cl = 0;
  an.forEach((a, i) => { ws += W[i][0] / 4; wl += W[i][1] / 4; cf += a.f / 4; cl += a.l / 4; });
  let X = 0, S = 0; an.forEach((a, i) => { const f = a.f - cf, l = a.l - cl, u = W[i][0] - ws, v = W[i][1] - wl; S += f * u + l * v; X += f * v - l * u; });
  const h = datan2(X, S), c = dcos(h), s = dsin(h), p = { s: ws - c * cf + s * cl, l: wl - s * cf - c * cl, h };
  let slip = 0, who = null; an.forEach((a, i) => { const u = W[i][0] - (p.s + c * a.f - s * a.l), v = W[i][1] - (p.l + s * a.f + c * a.l), d = Math.sqrt(u * u + v * v); a.slip = d; if (d > slip) { slip = d; who = a.id; } });
  return { p, slip, who };
}

/* ------------------------------------------------------------------ the run */
const STANDING = [
  ['load', 'Ramp and deck strength. How far the deck sinks under a loaded truck.'],
  ['tyres', 'Tyre squash and suspension travel. Tyres here are rigid 1 m discs.'],
  ['parts', 'Stakes, mirrors, lights and mudflaps sit outside the five declared boxes.'],
  ['berth', 'Freeboard, lane width, ramp length, swell and timing are made up.'],
  ['seabed', 'The supplied inlet is too shallow here. This scene assumes a dredged pocket.'],
];
const FRAME = { throttle: 0, steer: 0, brake: 0, trim: 0, engine: 1 };
const FIELDS = ['s', 'l', 'h', 'v', 'steer', 'trim', 'angle', 'gq', 'gd', 'phase', 'released', 'engine', 'under', 'side', 'bearing', 'residual', 'slip', 'z', 'along', 'cross', 'slipBy', 'moved'];
const PHASES = ['up', 'lowering', 'seated', 'hanging'], TYRES = GEO.truck.tyres.map(k => k[0]);

class Run {
  constructor(settings) {
    this.set = settle(settings); const seated = this.set.start === 'seated', T = GEO.start;
    this.tick = 0; this.t = { s: T.s, l: T.l, h: T.h, v: 0, steer: 0 };
    this.trim = this.set.trim; this.engine = 1; this.gq = this.gd = seated ? 1 : 0; this.phase = seated ? 'seated' : 'up';
    this.angle = seated ? 0 : GEO.ramp.raisedDeg * RAD; this.settled = 0; this.released = false; this.catch = null; this.seat = null;
    this.events = []; this.seen = new Set(); this.unknown = STANDING.map(([id, text]) => ({ id, text, since: 0 }));
    this.frames = []; this.hashes = []; this.chain = sha256('first-crossing-02'); this.hist = FIELDS.map(() => new Float64Array(4096)); this.fit = null;
    this.past = [false, false, false, false]; this.low = {}; this.lows = new Map(); this.touching = new Map(); this.touches = 0; this.held = null; this.stop = null; this.ended = false; this.parkedSlip = 0; this.gateBlocked = false;
    this.mech(); this.B = this.world(); this.m = measure(this.B, this.t, null); this.fit = this.m.fit; this.anchor(); this.record();
  }
  world() { return berth(this.set, this.tick, this.trim, this.angle, this.phase, this.gq, this.gd); }
  note(id, data = {}) { const e = { tick: this.tick, id, ...data }; this.events.push(e); return e; }
  once(id, data) { if (this.seen.has(id)) return null; this.seen.add(id); return this.note(id, data); }

  /** Gates, ramp and release. Four separate facts, never merged. */
  mech() {
    if (!this.set.berth) { this.toe = null; return; }
    const G = GEO.time, R = GEO.ramp, set = this.set, t = this.tick, auto = set.start === 'arrival', L = set.length, D = deckFrame(set, t, this.trim), outline = deckOutline(set);
    if (auto && t === G.docked) this.once('docked');
    if (auto) {
      const before = [this.gd, this.gq];
      if (t >= G.deckGate) this.gd = Math.min(1, q12(this.gd + 1 / G.fold));
      // The quay leaves fold inland. They wait while any part of the truck is inside their sweep.
      this.gateBlocked = false;
      if (t >= G.quayGate && this.gq < 1) {
        const O = GEO.opening, sweep = box('sweep', 'quay', QUAY, [O.gateS - O.leaf - 30, O.gateS + 30], [-O.half, O.half], [60, 1320]);
        const hit = this.m && BOXES.some(([id, [x, y, z]]) => sat(box(id, 'truck', this.m.F, x, y, z), sweep).gap < 0);
        if (hit) { this.gateBlocked = true; this.once('gate.held'); } else this.gq = Math.min(1, q12(this.gq + 1 / G.fold));
      }
      if (this.gd > 0 && !before[0]) this.once('gate.deck.moving'); if (this.gq > 0 && !before[1]) this.once('gate.quay.moving');
      if (this.gd === 1 && this.gq === 1 && this.once('gate.aside')) this.asideAt = t;
    }
    const s = seat(set, D, outline); this.seat = s;
    if (this.phase === 'up' && set.ramp === 'auto' && t >= G.lower && this.gq === 1 && this.gd === 1 && t - (this.asideAt ?? t) >= 90) { this.phase = 'lowering'; this.once('ramp.lowering'); }
    if (this.phase === 'lowering') {
      const goal = s ? s.a : -.02, d = this.angle - goal, step = Math.min(.00122, .00016 + .022 * d);
      if (d <= step) { this.angle = goal; this.phase = s ? 'seated' : 'hanging'; this.catch = null; this.note(s ? 'ramp.seated' : 'toe.lost'); } else this.angle = q12(this.angle - step);
    } else if (this.phase === 'seated') {
      if (s) this.angle = s.a;
      else { this.phase = 'hanging'; this.catch = q12(this.angle - GEO.ramp.catchDrop / L); this.note('toe.lost', { by: this.lostBy(D, outline) }); }
    }
    if (this.phase === 'hanging') {
      if (this.catch !== null && this.angle > this.catch) { this.angle = Math.max(this.catch, q12(this.angle - .0035)); if (this.angle === this.catch) this.note('toe.caught'); }
      // The deck can pick a hanging toe up from below. A deck edge that comes back level with the toe, or above it, has met its end
      // and not its landing: the ramp stays where it hangs, the crossing stays shut, and what that does to the steel is unknown.
      if (!s) this.above = false; else if (s.a < this.angle) this.above = true;
      else if (this.above) { this.phase = 'seated'; this.angle = s.a; this.note('ramp.seated'); }
      else if (this.once('toe.under')) this.unknown.push({ id: 'toe.under', since: t, text: 'At tick ' + t + ' the deck edge came back over the hanging toe. What that does to the steel is not modelled.' });
    }
    this.angle = q12(this.angle);
    this.toe = this.phase === 'up' || this.phase === 'lowering' ? null : toeNow(set, this.angle, D, outline);
    const ok = this.landing() === 'bearing';
    this.settled = ok ? this.settled + 1 : 0;
    if (!this.released && ok && this.settled >= G.settle && this.gq === 1 && this.gd === 1) { this.released = true; this.note('released'); }
    if (this.released && !ok) { this.released = false; this.note('release.withdrawn', { why: this.landing() }); }
  }
  lostBy(D, outline) { return -Math.min(...toeNow(this.set, this.angle, D, outline).over); }
  /** up | lowering | bearing | short | over | lost */
  landing() {
    if (!this.set.berth) return 'none'; if (!this.toe) return this.phase; const v = this.toe.over, lo = Math.min(...v), hi = Math.max(...v);
    return this.phase === 'hanging' || lo < 0 ? 'lost' : lo < GEO.landing.min ? 'short' : hi > GEO.landing.max ? 'over' : 'bearing';
  }
  anchor() { this.an = anchors(this.B, this.m); }
  carried(B) { return carry(B, this.an); }
  /** What refuses this step, if anything. Existing contact may be backed out of but never deepened. */
  refuse(from, to) {
    const lost = to.tyres.filter(t => !t.owner), had = from.tyres.filter(t => !t.owner).length;
    if (lost.length > had) return { rule: 'support', tyre: lost[0].id, at: [lost[0].s, lost[0].y, lost[0].z] };
    // No wheel is driven seaward over the hinge line until the crossing is released. The line decides, not the wheel's owner: a ramp
    // that tilts under a waiting wheel can change its owner without the wheel moving, or carry it a hair over the line. A wheel that
    // did not cross under a release may not drive on from there. Coming back to shore is always allowed.
    if (!this.released) { const t = to.tyres.find((t, i) => t.s > 0 && t.s > from.tyres[i].s && !this.past[i]); if (t) return { rule: 'release', tyre: t.id, at: [t.s, t.y, t.z] }; }
    if (this.set.response === 'study') return null;
    let bad = null; const was = new Map(from.pairs.map(p => [p.part + '|' + p.site, p.gap]));
    for (const p of to.pairs) if (p.gap < 0 && (to.solved || p.kind !== 'under')) { const g = was.get(p.part + '|' + p.site); if (p.gap < Math.min(0, g === undefined ? Infinity : g) - 1e-6 && (!bad || p.gap < bad.gap)) bad = p; }
    return bad ? { rule: 'contact', pair: bad } : null;
  }
  step(input) {
    if (this.ended) return this;
    const f = { ...FRAME, ...input }, t = this.t; this.frames.push([Math.round(f.throttle * 1000), Math.round(f.steer * 1000), f.brake ? 1 : 0, Math.sign(f.trim), f.engine ? 1 : 0]);
    const I = this.frames[this.frames.length - 1]; this.tick++;
    if (I[4] !== this.engine) { if (t.v === 0 || I[4]) { this.engine = I[4]; this.note(this.engine ? 'engine.on' : 'engine.off'); } }
    if (I[3]) { const was = this.trim; this.trim = q6(clamp(this.trim + I[3] * GEO.trim.rate, -GEO.trim.max, GEO.trim.max)); if (was !== this.trim) this.once('trim.used'); }
    this.mech(); const B = this.B = this.world();
    const moving = t.v !== 0, ride = this.carried(B); this.slip = moving ? 0 : ride.slip; this.slipBy = moving ? null : ride.who;
    const p0 = { s: q6(ride.p.s), l: q6(ride.p.l), h: q12(ride.p.h) }; let m0 = measure(B, p0, this.fit), m = m0;
    const len = standIn(t, { throttle: this.engine ? I[0] / 1000 : 0, steer: I[1] / 1000, brake: I[2] });
    this.held = null;
    if (Math.abs(len) >= .01) {
      const go = k => { const p = advance(p0, len * k, t.steer); return measure(B, { s: q6(p.s), l: q6(p.l), h: q12(p.h) }, this.fit); };
      m = go(1); const no = this.refuse(m0, m);
      if (no) {
        this.held = no; let lo = 0, hi = 1, keep = m0;
        for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2, n = go(k), r = this.refuse(m0, n); if (r) { hi = k; this.held = r; } else { lo = k; keep = n; } }
        m = keep; t.v = 0;
      }
    }
    this.m = m; if (m.solved) this.fit = m.fit; m.tyres.forEach((t, i) => { this.past[i] = t.s > 0 && (this.past[i] || this.released); }); // crossed under a release
    t.s = m.p.s; t.l = m.p.l; t.h = m.p.h;
    if (moving || t.v !== 0 || this.held) { this.anchor(); this.stop = null; }
    else if (!this.stop) this.stop = { tick: this.tick, slip: 0, rode: 0, from: [t.s, t.l, m.fit.z], deck: into(B.D, [t.s, t.l, m.fit.z]) };
    if (this.stop) {
      const S = this.stop; S.slip = Math.max(S.slip, ride.slip); S.now = into(B.D, [t.s, t.l, m.fit.z]); { const q = [t.s - S.from[0], t.l - S.from[1], m.fit.z - S.from[2]]; S.rode = Math.max(S.rode, Math.sqrt(dot(q, q))); }
      // How far a truck parked wholly aboard has moved over the deck, in the deck's own coordinates.
      if (this.an.every(a => a.owner === 'deck')) { const a = S.now[0] - S.deck[0], b = S.now[1] - S.deck[1]; S.moved = Math.sqrt(a * a + b * b); this.parkedSlip = Math.max(this.parkedSlip, S.moved); }
    }
    if (this.set.response === 'study' && m.bearing < 3) { this.ended = true; this.note('study.end', { why: 'fewer than three tyres have anything under them' }); }
    this.watch(); this.record(); return this;
  }
  /** Hold the berth still, keep rolling through the contact, and report how far short the clearance falls. */
  shortfall(pair, way = 1, reach = 3200) {
    let p = { s: this.t.s, l: this.t.l, h: this.t.h }, low = pair.gap, fit = this.fit, rolled = 0;
    for (let d = 20; d <= reach; d += 20) {
      p = advance(p, 20 * way, this.t.steer); const m = measure(this.B, p, fit, pair.kind !== 'under'); if (!m.solved || m.bearing < 4) break; fit = m.fit;
      const k = m.pairs.find(k => k.part === pair.part && k.site === pair.site); if (!k) break; if (k.gap < low) { low = k.gap; rolled = d; }
    }
    return { gap: low, rolled };
  }
  /** Turn geometry into events. Text and sound live in the page. */
  watch() {
    const m = this.m, own = Object.fromEntries(m.tyres.map(t => [t.id, t.owner])), was = this.own || own, t = this.t; this.own = own;
    for (const [ax, L, R] of [['front', 'FL', 'FR'], ['rear', 'RL', 'RR']]) for (const k of [L, R]) if (own[k] !== was[k]) this.note('tyre', { axle: ax, tyre: k, from: was[k], to: own[k], v: t.v });
    const all = o => m.tyres.every(k => k.owner === o);
    if (all('deck')) this.once('aboard'); if (this.seen.has('aboard') && all('quay') && t.s < -1200) this.once('ashore');
    if (this.stop && this.tick - this.stop.tick === 30 && all('deck')) this.once('parked');
    // A touch lasts from first steel until there is daylight again, however often the swell taps it in between.
    const h = this.held, id = k => k.part + '|' + k.site, met = h && h.rule === 'contact' ? id(h.pair) : null, on = (key, k) => {
      // The hinge line belongs to the quay and to the ramp. One belly on it is one touch, not two.
      if (!this.touching.has(key)) { const twin = [...this.touching.values()].find(e => e.part === k.part && [0, 1, 2].every(i => Math.abs(e.at[i] - k.at[i]) < 150)); this.touching.set(key, { from: this.tick, n: twin ? twin.n : ++this.touches, part: k.part, at: k.at }); }
      return this.touching.get(key);
    };
    if (met) on(met, h.pair);
    if (m.solved) { // no pose, no gap: nothing is measured from a truck whose height is not known
      const here = new Set(met ? [met] : []);
      for (const k of m.pairs) {
        const key = id(k), low = this.low[k.kind], mine = this.lows.get(key); if (!low || k.gap < low.gap) this.low[k.kind] = { ...k, tick: this.tick }; if (!mine || k.gap < mine.gap) this.lows.set(key, { ...k, tick: this.tick });
        if (k.gap <= .5) here.add(key);
        if (k.gap < -1e-6 && !on(key, k).deep) { const e = on(key, k); e.deep = true; this.note('contact', { touch: e.n, ...this.witness(k) }); this.doubt(k); }
      }
      for (const [key, e] of this.touching) if (!here.has(key)) { this.touching.delete(key); if (![...this.touching.values()].some(o => o.n === e.n)) this.note('clear', { touch: e.n, part: e.part, site: key.split('|')[1], after: this.tick - e.from }); }
    }
    if (h) {
      const key = met || h.rule;
      if (this.lastHeld !== key) { this.lastHeld = key; this.note('held', met ? { rule: 'contact', touch: on(met, h.pair).n, ...this.witness(h.pair) } : h.rule === 'support' ? { rule: 'support', tyre: h.tyre, at: h.at.map(q6) } : { rule: 'release' }); if (met) this.doubt(h.pair); }
    } else if (t.v !== 0) this.lastHeld = null;
    for (const k of m.tyres) if (!k.owner) this.once('unsupported.' + k.id, { at: [k.s, k.y] });
  }
  witness(k) { return { kind: k.kind, part: k.part, site: k.site, zone: k.zone, gap: q6(k.gap), at: k.at.map(q6), truck: k.truck.map(q6), v: this.t.v }; }
  /** A later pass does not erase an earlier contact. It stays on the list for the rest of the run. */
  doubt(k) { const id = 'contact:' + k.part + '|' + k.site; if (!this.unknown.some(u => u.id === id)) this.unknown.push({ id, since: this.tick, text: 'Contact at tick ' + this.tick + ' between ' + k.part + ' and ' + k.site + '. Damage is not modelled.' }); }
  record() {
    const i = this.tick, m = this.m, t = this.t, u = m.solved ? least(m.pairs, 'under') : null, d = m.solved ? least(m.pairs, 'side') : null;
    if (i >= this.hist[0].length) this.hist = this.hist.map(a => { const b = new Float64Array(a.length * 2); b.set(a); return b; });
    const row = [t.s, t.l, t.h, t.v, t.steer, this.trim, this.angle, this.gq, this.gd, PHASES.indexOf(this.phase), this.released ? 1 : 0, this.engine, u ? u.gap : NaN, d ? d.gap : NaN, m.bearing, m.fit.residual, this.slip || 0, m.fit.z, m.fit.along, m.fit.cross, TYRES.indexOf(this.slipBy), this.stop && this.stop.moved || 0];
    for (let k = 0; k < row.length; k++) this.hist[k][i] = row[k];
    if (i && i % 30 === 0) { this.chain = sha256(this.chain + JSON.stringify([i, this.frames.slice(i - 30, i), row.map(q6), this.phase, this.held && this.held.rule])); this.hashes.push(this.chain.slice(0, 16)); }
  }
  get(field, tick) { return this.hist[FIELDS.indexOf(field)][tick]; }
  /** Rebuild the full geometry of an earlier tick from its recorded pose. Used by pause and scrub. */
  look(tick) {
    if (tick >= this.tick) return { B: this.B, m: this.m, tick: this.tick, live: true, v: this.t.v, steer: this.t.steer, released: this.released, engine: this.engine, toe: this.toe, landing: this.landing(), trim: this.trim, slip: this.slip || 0, slipBy: this.slipBy || null, moved: this.stop && this.stop.moved || 0 };
    const g = k => this.get(k, tick), B = berth(this.set, tick, g('trim'), g('angle'), PHASES[g('phase')], g('gq'), g('gd'));
    const fit = { z: g('z'), along: g('along'), cross: g('cross'), residual: g('residual'), off: [] }, m = measure(B, { s: g('s'), l: g('l'), h: g('h') }, fit);
    const toe = g('phase') > 1 ? toeNow(this.set, g('angle'), B.D, B.outline) : null, lo = toe && Math.min(...toe.over), hi = toe && Math.max(...toe.over);
    const landing = !this.set.berth ? 'none' : !toe ? PHASES[g('phase')] : g('phase') === 3 || lo < 0 ? 'lost' : lo < GEO.landing.min ? 'short' : hi > GEO.landing.max ? 'over' : 'bearing';
    return { B, m, tick, live: false, v: g('v'), steer: g('steer'), released: !!g('released'), engine: g('engine'), toe, landing, trim: g('trim'), slip: g('slip'), slipBy: TYRES[g('slipBy')] || null, moved: g('moved') };
  }
  log(meta = {}) { return { format: 'first-crossing/2', ...meta, geometry: geometryKey(this.set), settings: this.set, ticks: this.tick, inputs: pack(this.frames), hashes: this.hashes.slice(), final: this.hash() }; }
  hash() { return sha256(this.chain + JSON.stringify([this.tick, this.frames.slice(this.tick - this.tick % 30), FIELDS.map((f, i) => q6(this.hist[i][this.tick]))])); }
}
const pack = frames => { const out = []; for (const f of frames) { const last = out[out.length - 1]; if (last && f.every((x, i) => x === last[i + 1])) last[0]++; else out.push([1, ...f]); } return out; };
const unpack = rows => { const out = []; for (const [n, ...f] of rows) for (let i = 0; i < n; i++) out.push(f); return out; };
const asInput = f => ({ throttle: f[0] / 1000, steer: f[1] / 1000, brake: f[2], trim: f[3], engine: f[4] });
const ROW = [within(1, LONGEST), within(-1000, 1000), within(-1000, 1000), among(0, 1), among(-1, 0, 1), among(0, 1)];
/** Throws a plain sentence if a log is not one this file can replay. A hand-edited log is fine. It just will not match its hash. */
function vet(log) {
  if (!log || log.format !== 'first-crossing/2') throw Error('This is not a First Crossing input log.');
  if (!Array.isArray(log.inputs) || !log.inputs.every(r => Array.isArray(r) && r.length === ROW.length && r.every((x, i) => Number.isInteger(x) && ROW[i](x)))) throw Error('The inputs in this log are damaged.');
  if (log.inputs.reduce((n, r) => n + r[0], 0) > LONGEST) throw Error('This log is longer than ten minutes.');
  settle(log.settings); return log;
}
/** Does a finished run carry the fingerprints its log promised? */
const matches = (run, log) => run.hash() === log.final && geometryKey(run.set) === log.geometry && JSON.stringify(run.hashes) === JSON.stringify(log.hashes);
function replay(log, change = {}) {
  vet(log);
  const run = new Run({ ...log.settings, ...change }); for (const f of unpack(log.inputs)) { run.step(asInput(f)); if (run.ended) break; }
  return run;
}

/* ------------------------------------------------------------------ evidence */
/** Identity of the shapes. Trim, time and inputs are bound separately so any change is visible as stale. */
function geometryKey(set) { return sha256(JSON.stringify([GEO, set.berth, set.length, set.plate, set.landing])); }
const PROFILE = { id: 'row.flatbed', source: 'machines/spec.ts via XL/NOTES.md', tyres: GEO.truck.tyres, wheelRadiusMm: GEO.truck.wheelRadius, undersideMm: HULL[2][0] };
const xl = ([s, l, z]) => [GEO.origin.E + l / 1000, GEO.origin.N - s / 1000, GEO.origin.U + z / 1000].map(q6);
/** One observation, bound to everything that could make it stale. It reports. It never permits. */
const transformKey = v => sha256(JSON.stringify([v.B.D, v.B.P, v.m.F].map(F => [F.o, F.X, F.Y, F.Z].map(a => a.map(q6)))));
const HANDLING = { id: 'first-crossing crawl, after RoW drive()', sha256: sha256(JSON.stringify(PACE)) };
function observe(run, tick = run.tick, pair = null) {
  const v = run.look(tick), set = run.set, k = v.m.solved ? pair || worst(v.m.pairs) : null, geometry = geometryKey(set), frame = tick ? run.frames[tick - 1] : [0, 0, 0, 0, 1];
  const transform = transformKey(v), inputs = sha256(JSON.stringify(run.frames.slice(0, tick)));
  return {
    format: 'first-crossing.observation/1', scenario: { id: GEO.id, version: GEO.rev, settings: set }, handling: HANDLING,
    geometry: { sha256: geometry }, transform: { sha256: transform, trimMm: q6(v.trim), rampDeg: q6(v.B.angle / RAD), deckEndMm: v.B.D.o.map(q6) },
    contactProfile: { ...PROFILE, contacts: v.m.tyres.map(t => ({ id: t.id, on: t.owner, face: t.face, under: t.under, mm: [t.s, t.y, t.z].map(q6), planeOffsetMm: t.off === undefined ? null : q6(t.off) })), residualMm: Number.isFinite(v.m.fit.residual) ? q6(v.m.fit.residual) : null, poseSolved: v.m.solved },
    slip: { tyreMm: q6(v.slip), tyre: v.slipBy, on: v.slipBy ? (v.m.tyres.find(t => t.id === v.slipBy) || {}).owner : null, truckOnDeckMm: q6(v.moved), note: 'Truck stopped. tyreMm is what a rigid truck must slide when its tyres stand on parts that move apart.' },
    tick, inputs: { sha256: inputs, frame }, basisKey: sha256([geometry, HANDLING.sha256, transform, String(tick), inputs].join('|')),
    members: k ? ['truck.' + k.part, k.site] : [], gap: k ? { value: q6(k.gap), unit: 'mm', method: k.kind === 'under' ? 'vertical, exact between planes' : 'separating axis, lower bound' } : null, noGap: v.m.solved ? null : 'Fewer than three tyres have a surface, so the truck has no solved pose.',
    witness: k ? { berthMm: k.at.map(q6), xlM: xl(k.at), truckMm: k.truck.map(q6), zone: k.zone } : null,
    coverage: { checked: ['underside box against every declared floor plane', 'five truck boxes against ' + v.B.obstacles.length + ' declared boxes'], tick: 'end of tick only, no sweep between ticks', response: set.response },
    state: { gate: { quay: v.B.gq, deck: v.B.gd }, ramp: v.B.phase, landing: v.landing, toeOverlapMm: v.toe ? v.toe.over.map(q6) : null, toeLiftMm: v.toe ? v.toe.lift.map(q6) : null, bearingTyres: v.m.bearing, release: v.released ? 'given by the toy berth' : 'withheld' },
    prior: run.unknown.filter(u => u.since <= tick).map(({ id, since, text }) => ({ id, since, text })),
  };
}
/** Is an observation still about the moment in front of you? Null means yes; otherwise the first thing that changed. */
function stale(run, o, tick = run.tick) {
  if (o.geometry.sha256 !== geometryKey(run.set)) return 'geometry'; if (!o.handling || o.handling.sha256 !== HANDLING.sha256) return 'controller';
  if (JSON.stringify(o.scenario.settings) !== JSON.stringify(run.set)) return 'settings';
  const n = Math.min(o.tick, run.tick); if (o.tick > run.tick || o.inputs.sha256 !== sha256(JSON.stringify(run.frames.slice(0, n)))) return o.tick > run.tick ? 'time' : 'inputs';
  if (q6(run.get('trim', tick)) !== o.transform.trimMm) return 'trim';
  if (transformKey(run.look(n)) !== o.transform.sha256) return 'pose';
  return o.tick !== tick ? 'time' : null;
}
/** Steel met steel: either the step was refused at contact, or the berth moved into a truck that was standing still. */
const isTouch = e => e.id === 'contact' || e.id === 'held' && e.rule === 'contact';
/** Touches still open at a tick, oldest first. moved is true when the truck stood still and the berth came to it. */
function openTouches(run, tick = run.tick) {
  const open = new Map(); for (const e of run.events) { if (e.tick > tick) break; if (e.id === 'clear') open.delete(e.touch); else if (isTouch(e)) open.has(e.touch) ? Object.assign(open.get(e.touch), { last: e }) : open.set(e.touch, { first: e, last: e, moved: e.id === 'contact' && run.get('v', e.tick) === 0 }); }
  return [...open.values()];
}
/** The nearest deck end height, in 10 mm steps, that lets a caught truck roll straight on, judged at the lowest and the highest the
 *  landing gets in the next 20 seconds. It asks for a little room, then for none, then for the least scrape. Advice from this model, not a
 *  promise: null when no height comes close. */
function enough(run, way = 1, rooms = [3, 0, -12]) {
  const set = run.set, T = GEO.trim.max, z = t => zAt(planeOf(deckFrame(set, t, run.trim)), set.length, 0); let lo = run.tick, hi = run.tick;
  for (let t = run.tick; t < run.tick + 1200; t += 10) { if (z(t) < z(lo)) lo = t; if (z(t) > z(hi)) hi = t; }
  const clears = (trim, tick, room) => {
    const D = deckFrame(set, tick, trim), s = seat(set, D, deckOutline(set)); if (!s) return false;
    const B = berth(set, tick, trim, s.a, 'seated', 1, 1); let p = { s: run.t.s, l: run.t.l, h: run.t.h }, fit = run.fit;
    for (let d = 0; d < 15000; d += 50) {
      const m = measure(B, p, fit, false); if (!m.solved || m.pairs.some(k => k.gap < room)) return false; fit = m.fit;
      if (way > 0 ? p.s + HULL[0][0] > set.length + 200 : p.s + HULL[0][1] < -200) return true; p = advance(p, 50 * way, 0);
    }
    return false;
  };
  const from = Math.round(run.trim / 10) * 10;
  for (const room of rooms) for (let d = 0; d <= 2 * T; d += 10) for (const trim of d ? [from + d, from - d] : [from]) if (Math.abs(trim) <= T && clears(trim, lo, room) && clears(trim, hi, room)) return trim;
  return null;
}
/** The last time the truck was driven into steel, for as long as it is still sitting there with the same deck end. The swell
 *  opens and shuts a hair of daylight under a stopped truck, and that puts nothing right. */
function strikeAt(run, tick = run.tick) {
  let e = null; const off = (k, x) => Math.abs(run.get(k, tick) - run.get(k, x.tick)), here = x => Math.hypot(off('s', x), off('l', x)) < 150 && off('trim', x) < 40;
  for (const x of run.events) { if (x.tick > tick) break; if (x.id === 'held' && x.rule === 'contact') e = !here(x) ? null : e && e.kind === x.kind ? e : x; } // the first of them names it
  return e;
}
/** The tick where a run first goes wrong: steel meets steel, or the toe loses its landing. Null if it never does. */
const breaksAt = run => { const e = run.events.find(e => isTouch(e) || e.id === 'toe.lost'); return e ? e.tick : null; };
/** The small summary Astra's reader already accepts (mutiny.check.trial1). Unknowns keep it from ever saying clear. */
function toCheck(run) {
  const seen = new Map(); for (const e of run.events) if (isTouch(e) && !seen.has(e.part + '|' + e.site)) seen.set(e.part + '|' + e.site, e);
  const deep = [...seen].map(([key, e]) => ({ ...e, low: run.lows.get(key) }));
  const findings = deep.slice(0, 8).map(e => ({ rule: 'crossing.contact', message: (e.part + ' met ' + e.site + ', first at tick ' + e.tick + '. ' + (e.low && e.low.gap < -.05 ? 'Deepest overlap ' + (-e.low.gap).toFixed(1) + ' mm at tick ' + e.low.tick : 'Stopped there')).slice(0, 200), severity: 'error', elementIds: ['truck.' + e.part, e.site] }));
  const lost = run.events.find(e => e.id === 'toe.lost'); if (lost && findings.length < 8) findings.push({ rule: 'crossing.bearing', message: 'Ramp toe lost its landing at tick ' + lost.tick, severity: 'error', elementIds: ['ramp.toe', 'deck.plate'] });
  const total = deep.length + (lost ? 1 : 0), gaps = run.unknown.filter(u => !u.id.startsWith('contact:')).map(u => u.text.slice(0, 160));
  return { format: 'mutiny.check.trial1', basis: { modelId: GEO.id, revision: GEO.rev, key: sha256([geometryKey(run.set), JSON.stringify(run.set), run.hash()].join('|')) }, id: 'first-crossing.' + run.tick, ask: 'Drive the declared flatbed from the quay to Deck 2 with no contact',
    counts: { error: total, warning: 0, info: 0 }, state: total ? 'blocked' : 'not-proven', findings, more: total - findings.length, gapCount: gaps.length, notChecked: gaps.slice(0, 4), exclusions: ['Load, strength, stability, crew procedure and any real ferry'] };
}
/** The numbers for the results table. */
function summary(run) {
  const first = id => run.events.find(e => e.id === id), n = run.low, f = k => k ? { gap: +k.gap.toFixed(3), tick: k.tick, part: k.part, site: k.site, zone: k.zone, truck: k.truck.map(x => Math.round(x)) } : null, hits = run.events.filter(isTouch), one = hits[0];
  return { ticks: run.tick, under: f(n.under), side: f(n.side), overhead: f(n.overhead), touched: [...new Set(hits.map(e => e.part + ' x ' + e.site))], firstTouch: one ? { tick: one.tick, kind: one.kind, part: one.part, site: one.site, zone: one.zone, at: one.at.map(x => Math.round(x)) } : null, touches: run.touches, breaks: breaksAt(run), toeLost: first('toe.lost')?.tick ?? null, aboard: first('aboard')?.tick ?? null, ashore: first('ashore')?.tick ?? null, bearing: run.m.bearing, parkedSlip: run.parkedSlip, hash: run.hash() };
}

return { GEO, PACE, DEFAULTS, STANDING, PHASES, FIELDS, PROFILE, RAD, Run, vet, matches, replay, observe, stale, toCheck, isTouch, openTouches, strikeAt, enough, breaksAt, summary, geometryKey, settle, pack, unpack, asInput, sha256, xl, berth, measure, anchors, carry, advance, fingers, FINGER, deckFrame, rampFrame, deckOutline, seat, toeNow, leaves, least, worst, zone, at, into, zAt, planeOf, dsin, dcos, datan, clamp, ease, box, sat };
});
