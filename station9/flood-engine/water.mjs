// Shallow water on a grid of square cells, with books that balance to the microlitre.
//
// WHAT IT IS. Each cell holds a volume of water on top of the ground and a volume in the soil. The slope of the water
// surface pushes water through the cell sides and the bed drags on it (Chezy). The flow through each side is remembered,
// so water takes a moment to start and to stop, and a pond can slosh. This is the "local inertial" form of the shallow
// water equations (Bates, Horritt and Fewtrell, 2010). In steady flow it is the Chezy formula, q = C h sqrt(h S).
// WHAT IT IS NOT. A design tool. It sizes no pump and approves no drain. Pump curves here are made up and say so.
//
// Every step does five things in the same order: rain and run-on, soaking in, pumps, cell to cell, then outlets and edges.
// Cell-to-cell flow is worked out from one frozen picture of the water, so the order of the cells can't matter.
// Only + - * / and square root are used, which every machine rounds the same way, so the same start gives the same water.
import { UL_PER_M2_UM, UM_PER_M, UL_PER_M3, LIMIT, toUm, whole } from './units.mjs';
import { quick, quickToo } from './hash.mjs';

export const SIDES = ['west', 'east', 'south', 'north'];
const G = 9.81, WEIR = 1.7; // broad-crested weir, metric: Q = 1.7 b h^1.5
const CFL = 0.35;           // a ripple may cross at most about a third of a cell in one go. Deeper water gets more, shorter goes.

// MADE UP for the game. Not any real pump. Flow in m3/s against lift in m.
export const CURVES = Object.freeze({
  'GAME-PUMP-A': Object.freeze({ fictional: true, qMax: 0.075, liftMax: 9 }),
  'GAME-PUMP-B': Object.freeze({ fictional: true, qMax: 0.045, liftMax: 9 }),
  'TEST-CONSTANT': Object.freeze({ fictional: true, qMax: 0.01, liftMax: Infinity }),
});
export const pumpRate = (name, liftM) => { const c = CURVES[name]; if (!c) return null; return liftM >= c.liftMax ? 0 : c.liftMax === Infinity ? c.qMax : c.qMax * Math.sqrt(1 - Math.max(0, liftM) / c.liftMax); };

const zeros = (n) => new Float64Array(n);
export function makeSite(o = {}) {
  const { nx, ny, dx } = o, n = nx * ny, area = dx * dx, near = Math.round(area * UL_PER_M2_UM), perUm = Math.abs(near - area * UL_PER_M2_UM) < 1e-6 ? near : NaN; // perUm: microlitres for one micrometre of depth in one cell
  if (!(nx > 0 && ny > 0 && Number.isInteger(nx) && Number.isInteger(ny) && dx > 0)) throw new Error('a site needs whole nx and ny, and dx above zero in metres');
  if (!(perUm > 0)) throw new Error(`cells of ${dx} m don't hold whole microlitres per micrometre: use a dx like 0.1, 0.2, 0.5, 1 or 2`);
  for (const k of ['zM', 'zUm', 'kind']) if (o[k] && o[k].length !== n) throw new Error(`${k} has ${o[k].length} values, and the site has ${n} cells`);
  const kind = o.kind ? Uint8Array.from(o.kind) : new Uint8Array(n).fill(1), z = zeros(n);
  for (let c = 0; c < n; c++) { const h = o.zM ? o.zM[c] : o.zUm ? o.zUm[c] : 0; if (h === null || h === undefined || !Number.isFinite(h)) { kind[c] = 0; z[c] = 0; } else z[c] = o.zUm ? h : toUm(h); if (!whole(z[c])) throw new Error(`cell ${c}: ground height out of range`); }
  const site = {
    terrainId: o.terrainId ?? 'SYNTHETIC', generation: o.generation ?? 1, revision: o.revision ?? 0, synthetic: o.synthetic ?? true,
    place: o.place ? [...o.place] : [0, 0], // where its south-west corner is, in whole cells from the project's origin
    nx, ny, n, dx, area, perUm, z, kind, // kind 0: no ground known. Water is kept out and nothing falls there.
    V: zeros(n), M: zeros(n), carried: { waterUl: 0, soilUl: 0 }, // on the ground, in the soil, in the bucket
    tick: 0, ms: 0, step: 0, spareMs: 0, stepMs: o.stepMs ?? 25,
    chezy: o.chezy ?? 25, filmUm: o.filmUm ?? 0, // filmUm: a skin of water that clings and doesn't run
    soakUmS: o.soakUmS ?? 0, soakCapUm: o.soakCapUm ?? 0, topUm: o.topUm ?? 300000, // how fast water soaks in, how much the top layer holds, how thick that layer is
    rainUmS: 0, runon: [], pumps: [], outlets: [], pipes: [], edges: { west: 'closed', east: 'closed', south: 'closed', north: 'closed' },
    carry: { rain: 0, soak: 0 }, boundTo: null, zMark: 0, fx: zeros((nx + 1) * ny), fy: zeros(nx * (ny + 1)), // what crossed each side in the last tick, uL
    qx: zeros((nx + 1) * ny), qy: zeros(nx * (ny + 1)), // how fast it is running through each side now, whole uL/s
    was: zeros(n), // the water a go earlier. A side leans on where the level is heading, which calms sloshing and leaves steady flow alone.
    refusals: {}, total: null, last: null,
  };
  for (const e of SIDES) if (o.edges?.[e]) site.edges[e] = o.edges[e];
  for (const e of SIDES) if (!['closed', 'open', 'unknown'].includes(site.edges[e])) throw new Error(`edge ${e}: closed, open or unknown`);
  site.total = emptyFlows(); const bad = faulty(site); if (bad) throw new Error(bad); bind(site); return site;
}
export const cellAt = (s, i, j) => { if (!(i >= 0 && j >= 0 && i < s.nx && j < s.ny)) throw new Error(`no cell ${i},${j}`); return j * s.nx + i; };
export const depthM = (s, c) => s.V[c] / s.perUm / UM_PER_M, headUm = (s, c) => s.z[c] + s.V[c] / s.perUm;
export const setDepth = (s, c, m) => { if (!(m >= 0) || !Number.isFinite(m)) throw new Error(`a depth is 0 m or more, not ${m}`); if (!Number.isInteger(c) || c < 0 || c >= s.n || (m > 0 && !s.kind[c])) throw new Error(`cell ${c} has no known ground`); s.V[c] = Math.round(toUm(m) * s.perUm); };
export const sum = (a) => { let t = 0; for (let i = 0; i < a.length; i++) t += a[i]; return t; };
export const stores = (s) => ({ surface: sum(s.V), soil: sum(s.M), carried: s.carried.waterUl });

// Ground and water belong together. A change to the ground goes through terrain.mjs, which signs both again.
// The name holds a mark of the ground itself as well: its heights, which of them are known, the size of the grid and its cells, and where it lies.
// Two nights that part ways can both be at revision 5, and their grounds must not share a name. The mark is 64 bits long. A chance match is all but ruled out, not impossible.
const lie = (s) => [s.nx, s.ny, Math.round(s.dx * UM_PER_M), ...s.place], hex = (m) => (m >>> 0).toString(16).padStart(8, '0');
const markOf = (s) => { const l = lie(s); return hex(quick(s.z) ^ Math.imul(quick(s.kind), 0x9e3779b1) ^ Math.imul(quick(l), 0xc2b2ae35)) + hex(quickToo(s.z) ^ Math.imul(quickToo(s.kind), 0x9e3779b1) ^ Math.imul(quickToo(l), 0xc2b2ae35)); }, nameWith = (s, m) => `${s.terrainId}@${s.generation}.${s.revision}#${m}`;
export function bind(s) { s.zMark = markOf(s); s.boundTo = nameWith(s, s.zMark); }
export function bound(s) { if (s.boundTo !== nameWith(s, s.zMark)) return 'the water belongs to another ground revision'; if (s.zMark !== markOf(s)) return 'the ground was changed outside the books'; return null; }

// Everything on a site that a host can set, checked before any water moves. Says what is wrong, or null.
const num = (x, lo = 0, hi = Infinity) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
export function faulty(s) {
  if (!whole(s.stepMs) || s.stepMs < 1) return 'a step takes whole milliseconds, 1 or more'; if (!num(s.rainUmS)) return `rain is 0 or more um/s, not ${s.rainUmS}`; if (!num(s.chezy, 1e-3)) return `the Chezy number must be above 0 and finite, not ${s.chezy}`;
  if (!num(s.filmUm) || !num(s.soakUmS) || !num(s.soakCapUm) || !num(s.topUm, 1)) return 'film, soaking, soil capacity and top layer are finite and not below 0';
  for (const e of SIDES) if (!['closed', 'open', 'unknown'].includes(s.edges[e])) return `edge ${e} is closed, open or unknown, not ${s.edges[e]}`;
  const cell = (c) => Number.isInteger(c) && c >= 0 && c < s.n;
  for (const r of s.runon) if (!cell(r.cell) || !num(r.m3S)) return `run-on ${r.id}: a cell of the site and 0 m3/s or more`;
  for (const p of s.pumps) if (!cell(p.intake) || !num(p.strainerUm) || !num(p.blocked, 0, 1) || !CURVES[p.curve] || (p.to?.kind === 'cell' && !cell(p.to.cell))) return `pump ${p.id}: an intake and an end on the site, a strainer of 0 um or more, blocked from 0 to 1, and a known curve`;
  for (const o of s.outlets) if (!cell(o.cell) || !num(o.open, 0, 1) || !num(o.widthM) || (o.maxM3S !== null && !num(o.maxM3S))) return `outlet ${o.id}: a cell of the site, open from 0 to 1, a width, and a limit of 0 m3/s or more, or null for none`;
  for (const p of s.pipes) if (!cell(p.a) || !cell(p.b) || p.a === p.b || !num(p.open, 0, 1) || !num(p.diameterM) || !num(p.lengthM, 1e-3)) return `pipe ${p.id}: two different cells of the site, open from 0 to 1, a diameter and a length`;
  return null;
}
// Names go into the books, so each must be plain and used once.
const named = (list, what, id) => { let q = id ?? what; if (id === undefined) for (let k = 2; list.some((x) => x.id === q); k++) q = `${what} ${k}`; if (typeof q !== 'string' || !/^[A-Za-z0-9][\w .,:()+-]{0,79}$/.test(q) || q in {}) throw new Error(`${what}: "${q}" can't be used as a name`); if (list.some((x) => x.id === q)) throw new Error(`there is already a ${what} called ${q}`); return q; };
const joined = (s, list, q) => { list.push(q); const bad = faulty(s); if (bad) { list.pop(); throw new Error(bad); } return q; };

export function addPump(s, p) { const q = { on: false, intake: 0, strainerUm: 60000, curve: 'GAME-PUMP-A', to: { kind: 'unknown' }, blocked: 0, state: 'off', carry: 0, lastUl: 0, ...p, id: named(s.pumps, 'pump', p.id) }; if (!CURVES[q.curve]) throw new Error(`no pump curve called ${q.curve}`); return joined(s, s.pumps, q); }
export function addOutlet(s, p) { const q = { cell: 0, invertUm: null, widthM: 0.6, maxM3S: null, open: 1, status: 'unknown', carry: 0, lastUl: 0, ...p, id: named(s.outlets, 'outlet', p.id) }; return joined(s, s.outlets, q); }
export function addPipe(s, p) { const q = { a: 0, b: 0, invertAUm: null, invertBUm: null, diameterM: 0.3, lengthM: 5, open: 1, status: 'unknown', lastUl: 0, ...p, id: named(s.pipes, 'pipe', p.id) }; return joined(s, s.pipes, q); }
export function addRunon(s, p) { const q = { cell: 0, m3S: 0, carry: 0, ...p, id: named(s.runon, 'runon', p.id) }; return joined(s, s.runon, q); }

const emptyFlows = () => ({ in: { rain: 0, runon: {}, soilBrought: 0 }, out: { outlets: {}, edges: { west: 0, east: 0, south: 0, north: 0 }, soilTaken: 0 }, moved: { soaked: 0, released: 0, pumped: {}, piped: {}, dugUp: 0, putDown: 0 } });
const add = (o, k, v) => { o[k] = (o[k] ?? 0) + v; };
const sumOf = (o) => Object.values(o).reduce((a, b) => a + b, 0);
export const allIn = (f) => f.in.rain + f.in.soilBrought + sumOf(f.in.runon), allOut = (f) => f.out.soilTaken + sumOf(f.out.outlets) + sumOf(f.out.edges);
function pour(into, from) { for (const k in from) if (typeof from[k] === 'object') pour(into[k] ??= {}, from[k]); else add(into, k, from[k]); }

// Whole microlitres out of a rate, keeping the part of a microlitre that is left over for the next step.
const wholeOf = (o, k, want) => { const t = o[k] + want, w = Math.floor(t); o[k] = t - w; return w; };

let head = zeros(0), heading = zeros(0), out = zeros(0), ax = zeros(0), ay = zeros(0);
// Every side is worked out from one frozen picture of the water, then all of it moves at once, so the order of the cells can't matter.
function between(s, dt, deepUm) {
  const { nx, ny, n, z, V, was, kind, perUm, dx, qx, qy, fx, fy } = s, um = 1 / UM_PER_M, wide = dx * UL_PER_M3, film = s.filmUm, C2 = s.chezy * s.chezy, r = (G * deepUm * um * dt * dt) / (dx * dx), ahead = Math.max(0, Math.min(8, (0.375 / r - 1) / 2)) / perUm;
  if (head.length !== n || ax.length !== qx.length) { head = zeros(n); heading = zeros(n); out = zeros(n); ax = zeros(qx.length); ay = zeros(qy.length); }
  const H = head, E = heading, O = out; for (let c = 0; c < n; c++) { H[c] = z[c] + V[c] / perUm; E[c] = H[c] + (V[c] > 0 && was[c] > 0 ? (V[c] - was[c]) * ahead : 0); was[c] = V[c]; O[c] = 0; }
  // The new flow from a to its neighbour b, whole uL/s, plus towards b. q0 is the flow through that side until now.
  const flow = (a, b, q0) => {
    const h = (Math.max(H[a], H[b]) - Math.max(z[a], z[b]) - film) * um; if (!(h > 0)) return 0;
    const q = q0 / wide;
    return Math.trunc(((q - (G * h * dt * (E[b] - E[a]) * um) / dx) / (1 + (G * dt * Math.abs(q)) / (C2 * h * h))) * wide);
  };
  for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) { const b = j * nx + i, a = b - 1, f = j * (nx + 1) + i; let q = 0; if (kind[a] && kind[b]) { q = flow(a, b, qx[f]); if (q > 0) O[a] += q; else O[b] -= q; } ax[f] = q; }
  for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const b = j * nx + i, a = b - nx; let q = 0; if (kind[a] && kind[b]) { q = flow(a, b, qy[b]); if (q > 0) O[a] += q; else O[b] -= q; } ay[b] = q; }
  // No cell gives more than it holds. If its sides ask for more, all of them get the same share. (4 uL stay behind, so that rounding four shares can't overdraw it.)
  for (let c = 0; c < n; c++) { const want = O[c] * dt, has = Math.max(0, V[c] - 4); O[c] = want > has ? has / want : 1; }
  for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) { const b = j * nx + i, a = b - 1, f = j * (nx + 1) + i; let q = ax[f]; if (q) { const r = O[q > 0 ? a : b], w = Math.trunc(q * r * dt); if (r < 1) q = Math.trunc(q * r); V[a] -= w; V[b] += w; fx[f] += w; } qx[f] = q; }
  for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const b = j * nx + i, a = b - nx; let q = ay[b]; if (q) { const r = O[q > 0 ? a : b], w = Math.trunc(q * r * dt); if (r < 1) q = Math.trunc(q * r); V[a] -= w; V[b] += w; fy[b] += w; } qy[b] = q; }
}
// Reasons are written down by name. When a pump and an outlet share one, the reason says which of them it means.
const label = (s, kind, id) => { let k = 0; for (const list of [s.runon, s.pumps, s.outlets, s.pipes]) if (list.some((x) => x.id === id)) k++; return k > 1 ? `${kind} ${id}` : id; };
// What is there but not known to lead anywhere. It never carries water, and the record says so on every tick, also on one too short for a step.
function unknowns(s, why) {
  for (const p of s.pipes) if (p.status !== 'known') why[label(s, 'pipe', p.id)] = 'not known to be connected, so it carries nothing'; for (const o of s.outlets) if (o.status !== 'known') why[label(s, 'outlet', o.id)] = 'where it leads is not known, so nothing leaves';
  for (const e of SIDES) if (s.edges[e] === 'unknown') why[`edge ${e}`] = 'what lies beyond is not known, so nothing leaves';
}
function one(s, F) {
  const { n, V, M, z, kind, perUm } = s, dt = s.stepMs / 1000, why = s.refusals;
  // 1. Rain and run-on
  const drop = wholeOf(s.carry, 'rain', s.rainUmS * perUm * dt);
  if (drop) for (let c = 0; c < n; c++) if (kind[c]) { V[c] += drop; F.in.rain += drop; }
  for (const r of s.runon) { if (!kind[r.cell]) { why[label(s, 'run-on', r.id)] = 'no ground there'; continue; } const w = wholeOf(r, 'carry', r.m3S * UL_PER_M3 * dt); V[r.cell] += w; add(F.in.runon, r.id, w); }
  // 2. Soaking in, until the top layer is full
  if (s.soakUmS > 0) {
    const most = wholeOf(s.carry, 'soak', s.soakUmS * perUm * dt), cap = Math.floor(s.soakCapUm * perUm); let t = 0; // whole microlitres, or a fraction of one gets into the books
    if (most) for (let c = 0; c < n; c++) if (V[c] > 0 && M[c] < cap) { const w = Math.min(most, V[c], cap - M[c]); V[c] -= w; M[c] += w; t += w; }
    F.moved.soaked += t;
  }
  // 3. Pumps
  for (const p of s.pumps) {
    p.lastUl = 0; if (!p.on) { p.state = 'off'; continue; }
    const to = p.to; if (to.kind !== 'cell' || !kind[to.cell]) { p.state = 'nowhere to send it'; why[label(s, 'pump', p.id)] = p.state; continue; }
    const deep = V[p.intake] / perUm; if (deep <= p.strainerUm) { p.state = 'dry'; continue; }
    if (p.blocked >= 1) { p.state = 'blocked'; continue; }
    const lift = ((to.crestUm ?? headUm(s, to.cell)) - headUm(s, p.intake)) / UM_PER_M, want = pumpRate(p.curve, lift) * (1 - p.blocked) * UL_PER_M3 * dt;
    if (!(want > 0)) { p.state = 'too high to lift'; continue; }
    const w = Math.min(wholeOf(p, 'carry', want), Math.floor(V[p.intake] - p.strainerUm * perUm));
    V[p.intake] -= w; V[to.cell] += w; p.lastUl = w; p.state = 'pumping'; add(F.moved.pumped, p.id, w);
  }
  // 4. Cell to cell, in as many goes as the deepest water asks for
  let deepest = 0; for (let c = 0; c < n; c++) if (V[c] > deepest) deepest = V[c];
  const goes = Math.max(1, Math.ceil((dt * Math.sqrt((G * deepest) / perUm / UM_PER_M)) / (CFL * s.dx))); for (let g = 0; g < goes; g++) between(s, dt / goes, Math.max(1, deepest / perUm));
  const um = 1 / UM_PER_M;
  // Pipes run from the higher water to the lower, and only once it stands above both ends of the pipe. In the books, plus is from a to b.
  for (const p of s.pipes) {
    p.lastUl = 0; if (p.status !== 'known') continue; if (!whole(p.invertAUm) || !whole(p.invertBUm)) { why[label(s, 'pipe', p.id)] = 'an invert is missing, so it carries nothing'; continue; }
    if (!kind[p.a] || !kind[p.b]) { why[label(s, 'pipe', p.id)] = 'one end is in ground that isn\'t known, so it carries nothing'; continue; }
    const ha = headUm(s, p.a), hb = headUm(s, p.b), a = ha > hb ? p.a : p.b, b = a === p.a ? p.b : p.a, top = Math.max(p.invertAUm, p.invertBUm, z[a]), over = (Math.max(ha, hb) - top) * um, d = Math.abs(ha - hb) * um;
    if (!(over > 0 && d > 0)) continue;
    const full = (p.diameterM * p.diameterM * 11) / 14, h = Math.min(1, over / p.diameterM), w = Math.floor(Math.min(p.open * full * h * s.chezy * Math.sqrt((p.diameterM / 4) * h * d / p.lengthM) * UL_PER_M3 * dt, 0.4 * d * UM_PER_M * perUm, 0.8 * over * UM_PER_M * perUm, V[a]));
    V[a] -= w; V[b] += w; p.lastUl = a === p.a ? w : -w; add(F.moved.piped, p.id, p.lastUl);
  }
  // 5. Outlets and edges: the only ways out
  const { nx, ny, dx } = s, film = s.filmUm;
  for (const o of s.outlets) {
    o.lastUl = 0; if (o.status !== 'known') continue;
    if (!whole(o.invertUm)) { why[label(s, 'outlet', o.id)] = 'its invert is missing, so nothing leaves'; continue; }
    const over = headUm(s, o.cell) - Math.max(o.invertUm, z[o.cell]); if (!(over > 0) || !(o.open > 0)) continue; const h = over * um;
    const w = Math.min(wholeOf(o, 'carry', Math.min(WEIR * o.widthM * h * Math.sqrt(h), o.maxM3S ?? Infinity) * o.open * UL_PER_M3 * dt), Math.floor(0.8 * over * perUm)); V[o.cell] -= w; o.lastUl = w; add(F.out.outlets, o.id, w);
  }
  for (const e of SIDES) {
    if (s.edges[e] !== 'open') continue;
    const across = e === 'west' || e === 'east', m = across ? ny : nx;
    for (let q = 0; q < m; q++) { // an open edge is a free drop: a weir as wide as the cell
      const c = across ? q * nx + (e === 'west' ? 0 : nx - 1) : e === 'south' ? q : (ny - 1) * nx + q; if (!kind[c]) continue;
      const h = (V[c] / perUm - film) * um; if (!(h > 0)) continue; const w = Math.floor(Math.min(WEIR * dx * h * Math.sqrt(h) * UL_PER_M3 * dt, 0.8 * h * UM_PER_M * perUm));
      V[c] -= w; F.out.edges[e] += w; if (e === 'west') s.fx[q * (nx + 1)] -= w; else if (e === 'east') s.fx[q * (nx + 1) + nx] += w; else if (e === 'south') s.fy[q] -= w; else s.fy[ny * nx + q] += w;
    }
  }
  s.step++;
}

// Move time on by whole milliseconds. Work is done in fixed small steps, so one long tick gives the same water as many short ones.
// Returns the tick's balance: what was there, what came, what went, what is left, and what doesn't add up (which must be 0).
export function advance(s, ms) {
  if (!whole(ms) || ms <= 0) throw new Error('time moves in whole milliseconds, forwards'); const bad = bound(s) ?? faulty(s); if (bad) throw new Error(bad);
  const before = stores(s), F = emptyFlows(); let coming = s.rainUmS * s.perUm * s.n; for (const r of s.runon) coming += r.m3S * UL_PER_M3; coming *= (ms + s.stepMs) / 1000; // the most that can come in on this tick
  if ((before.surface + before.soil + before.carried + coming) * 4 > LIMIT || (allIn(s.total) + coming) * 4 > LIMIT) throw new Error('there is more water here than can be counted to the microlitre'); s.fx.fill(0); s.fy.fill(0); if (s.spareMs + ms >= s.stepMs) s.refusals = {}; // when no step runs, the last reasons still stand
  unknowns(s, s.refusals); s.spareMs += ms; while (s.spareMs >= s.stepMs) { one(s, F); s.spareMs -= s.stepMs; }
  s.tick++; s.ms += ms; pour(s.total, F); return (s.last = close(s, before, F));
}
export function close(s, before, F) {
  const after = stores(s), was = before.surface + before.soil + before.carried, is = after.surface + after.soil + after.carried;
  return { unit: 'uL', tick: s.tick, toMs: s.ms, ground: s.boundTo, before, ...F, after, residual: is - was - allIn(F) + allOut(F), held: { ...s.refusals } };
}
export { emptyFlows, pour };
