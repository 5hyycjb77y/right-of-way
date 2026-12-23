// SHA-256 over bytes, in plain arithmetic, so the reader can hash what it is handed instead of taking someone's word for it. Checked against Node's own.
const K = new Uint32Array(64), H0 = new Uint32Array(8); { let n = 2, i = 0; const part = (v: number) => Math.floor((v - Math.floor(v)) * 2 ** 32); while (i < 64) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; } if (prime) { K[i] = part(Math.cbrt(n)); if (i < 8) H0[i] = part(Math.sqrt(n)); i++; } n++; } }
export function sha256(bytes: Uint8Array): string {
  const h = H0.slice(), w = new Uint32Array(64), size = ((bytes.length + 72) >> 6) << 6, m = new Uint8Array(size), v = new DataView(m.buffer), turn = (x: number, n: number) => (x >>> n) | (x << (32 - n)); m.set(bytes); m[bytes.length] = 0x80; v.setUint32(size - 8, Math.floor(bytes.length / 2 ** 29)); v.setUint32(size - 4, (bytes.length << 3) >>> 0);
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getUint32(at + 4 * i); for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = w[i - 16] + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[i - 7] + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10)); }
    let [a, b, c, d, e, f, g, q] = h; for (let i = 0; i < 64; i++) { const s = (q + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0, t = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0; q = g; g = f; f = e; e = (d + s) >>> 0; d = c; c = b; b = a; a = (s + t) >>> 0; }
    h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += q;
  } return [...h].map(x => x.toString(16).padStart(8, "0")).join("");
}
