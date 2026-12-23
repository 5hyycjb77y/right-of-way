// Keeping a moment, whole: ground, water, water on the move, pumps, outlets, leftovers and totals, signed together.
// A kept moment opens only if every part of it is still what was kept.
import { sha256Text, inOrder } from './hash.mjs';
import { bind, bound, faulty } from './water.mjs';
const ARRAYS = ['z', 'V', 'M', 'qx', 'qy', 'was'], PLAIN = ['terrainId', 'generation', 'revision', 'synthetic', 'nx', 'ny', 'dx', 'place', 'tick', 'ms', 'step', 'spareMs', 'stepMs', 'chezy', 'filmUm', 'soakUmS', 'soakCapUm', 'topUm', 'rainUmS', 'carried', 'runon', 'pumps', 'outlets', 'pipes', 'edges', 'carry', 'total', 'refusals'];
const copy = (x) => JSON.parse(JSON.stringify(x));
export const SCHEMA = 'duet-civil/moment@2';
export function keep(s) {
  const bad = bound(s) ?? faulty(s); if (bad) throw new Error(`not kept: ${bad}`); // a seal on ground that isn't in the books would make it look sound
  const body = { schema: SCHEMA, units: { ground: 'um', water: 'uL', flow: 'uL/s', time: 'ms', dx: 'm' } }; for (const k of PLAIN) body[k] = copy(s[k]); body.kind = Array.from(s.kind); for (const k of ARRAYS) body[k] = Array.from(s[k]);
  return { ...body, seal: sha256Text(inOrder(body)) };
}
export function whyNot(m) {
  if (!m || m.schema !== SCHEMA) return 'not a kept moment'; const { seal, ...body } = m; if (sha256Text(inOrder(body)) !== seal) return 'it was changed after it was kept';
  const n = m.nx * m.ny; if (m.z.length !== n || m.V.length !== n || m.M.length !== n || m.kind.length !== n) return 'ground and water are of different sizes'; for (const k of ARRAYS) if (!m[k].every(Number.isFinite)) return `${k} holds something that isn't a number`; return null;
}
// Open a moment as a new site of its own. Nothing is shared with the site it was kept from.
export function open(m) {
  const why = whyNot(m); if (why) throw new Error(why); const s = { n: m.nx * m.ny, area: m.dx * m.dx, perUm: m.dx * m.dx * 1000 };
  for (const k of PLAIN) s[k] = copy(m[k]); s.kind = Uint8Array.from(m.kind); for (const k of ARRAYS) s[k] = Float64Array.from(m[k]);
  s.fx = new Float64Array(s.qx.length); s.fy = new Float64Array(s.qy.length); s.last = null; s.boundTo = null; s.zMark = 0; bind(s); return s;
}
// A live copy, quicker than keep and open, for trying things out.
export function twin(s) { const t = { ...s }; for (const k of PLAIN) if (typeof s[k] === 'object') t[k] = copy(s[k]); t.kind = Uint8Array.from(s.kind); for (const k of [...ARRAYS, 'fx', 'fy']) t[k] = Float64Array.from(s[k]); t.last = s.last; return t; }
// Everything that decides what happens next, in one short name.
export const nameOf = (s) => keep(s).seal;
