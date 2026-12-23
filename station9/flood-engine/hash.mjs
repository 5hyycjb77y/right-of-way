// SHA-256 and a quick checksum, in plain JavaScript so that a page and Node give the same answer at once.
// These notice accidents and careless edits. They are not a signature.
const K = new Uint32Array(64), H0 = new Uint32Array(8);
{ // The constants are the first 32 bits of the fractional parts of cube and square roots of primes, taken here with whole numbers only.
  const root = (p, k) => { let lo = 0n, hi = 1n << 40n; const t = BigInt(p) << BigInt(32 * k); while (lo < hi) { const m = (lo + hi + 1n) >> 1n; if (m ** BigInt(k) <= t) lo = m; else hi = m - 1n; } return Number(lo & 0xffffffffn); };
  for (let n = 2, i = 0; i < 64; n++) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false; if (prime) { if (i < 8) H0[i] = root(n, 2); K[i++] = root(n, 3); } }
}
export function sha256Bytes(bytes) {
  const n = bytes.length, len = ((n + 72) >> 6) << 6, m = new Uint8Array(len), dv = new DataView(m.buffer), h = Uint32Array.from(H0), w = new Uint32Array(64);
  m.set(bytes); m[n] = 0x80; dv.setUint32(len - 8, Math.floor(n / 0x20000000)); dv.setUint32(len - 4, (n << 3) >>> 0);
  for (let o = 0; o < len; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + w[i - 7] + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10)); }
    let [a, b, c, d, e, f, g, z] = h;
    for (let i = 0; i < 64; i++) {
      const t = (z + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const u = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      z = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
    }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += z;
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('');
}
const utf8 = (s) => { const u = unescape(encodeURIComponent(s)), b = new Uint8Array(u.length); for (let i = 0; i < b.length; i++) b[i] = u.charCodeAt(i); return b; };
export const sha256Text = (s) => sha256Bytes(utf8(s));
// Plain JSON with the keys of every object in order, so that the same contents always read the same.
export const inOrder = (x) => (Array.isArray(x) ? (x.every((v) => v === null || typeof v !== 'object') ? JSON.stringify(x) : `[${x.map(inOrder).join()}]`) : x && typeof x === 'object' ? `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${inOrder(x[k])}`).join()}}` : JSON.stringify(x));
// Whole numbers, written as low and high halves in a fixed byte order.
export function sha256Whole(...arrays) {
  let n = 0; for (const a of arrays) n += a.length + 1; const dv = new DataView(new ArrayBuffer(n * 8)); let o = 0;
  const put = (x) => { dv.setUint32(o, x >>> 0); dv.setInt32(o + 4, Math.floor(x / 4294967296)); o += 8; };
  for (const a of arrays) { put(a.length); for (let i = 0; i < a.length; i++) put(a[i]); } return sha256Bytes(new Uint8Array(dv.buffer));
}
// Quick: a 32-bit mix of the same whole numbers, for a check on every tick.
export function quick(a) { let h = 0x811c9dc5 ^ a.length; for (let i = 0; i < a.length; i++) { const x = a[i]; h = Math.imul(h ^ (x | 0), 0x01000193); h = Math.imul(h ^ Math.floor(x / 4294967296), 0x85ebca6b) ^ (h >>> 13); if (x % 1) h = Math.imul(h ^ ((x % 1) * 2147483647), 0x9e3779b1) ^ (h >>> 11); } return h >>> 0; }
// The same with other numbers and another order of mixing, so that two lists which share one mark don't share the other. Together they make 64 bits.
export function quickToo(a) { let h = 0x9747b28c ^ Math.imul(a.length, 0xcc9e2d51); const put = (x) => { let k = Math.imul(x, 0xcc9e2d51); k = (k << 15) | (k >>> 17); h ^= Math.imul(k, 0x1b873593); h = (h << 13) | (h >>> 19); h = (Math.imul(h, 5) + 0xe6546b64) | 0; }; for (let i = 0; i < a.length; i++) { const x = a[i]; put(x | 0); put(Math.floor(x / 4294967296)); if (x % 1) put((x % 1) * 2147483647); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; }
