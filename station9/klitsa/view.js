import {mergeGeometries} from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as THREE from "three"; import core from "./core.js"; import Malahat from "../../malahat/src/far.js"; import {lamp as hang,roof,clock} from "../hour"; const FC={...core};
/* First Crossing 02 · kit
 *
 * Shared drawing tools. Every part is modelled in the frame the physics uses, in metres:
 * x along the frame (seaward, inboard or truck-forward), y left, z up. place() maps a physics frame
 * (millimetres, s/l/z) onto a three.js group, so what you see is the pose the contacts solved.
 *
 * All textures are painted here at load. No image files, no photographs.
 */
(function (FC, T) {
'use strict';
const kit = FC.kit = {};

/* ---------------------------------------------------------------- palette */
kit.C = {
  teal: 0x0f6f73, tealDark: 0x0a4a52, cream: 0xf0e7cc, white: 0xe9ebe6, yellow: 0xf2c230, amber: 0xffb440, orange: 0xf08a2c,
  red: 0xb3262b, blue: 0x2f5fc0, pink: 0xc8589a, gateGrey: 0x3c4140, ribGrey: 0x5b5e5a, rust: 0x7d4a2e, rail: 0x899794, cap: 0x29424a, post: 0x423e37,
  asphalt: 0x717878, plank: 0xb09b79, deckTan: 0xa89579, rubber: 0x1b1c1d, chassis: 0x23292d, timber: 0x9a6436, concrete: 0x8f8f88, hull: 0xe6e8e3, boot: 0x6d2a26, green: 0x2f9e58,
};

/* ---------------------------------------------------------------- repeatable noise */
kit.rand = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 2246822519) + 3266489917 >>> 0) / 4294967296);
/** Tiling value noise, 0..1. */
kit.noise = (seed, n) => {
  const r = kit.rand(seed), g = Float32Array.from({ length: n * n }, r), s = k => k * k * (3 - 2 * k), at = (i, j) => g[(j % n + n) % n * n + (i % n + n) % n];
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = s(x - i), v = s(y - j); return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
};
/** Tiling fractal noise over 0..1, 0..1. */
kit.cloud = (seed, base = 4, octaves = 5) => { const f = Array.from({ length: octaves }, (_, k) => kit.noise(seed + k * 101, base << k)); return (u, v) => { let a = 0, w = .5, t = 0; f.forEach((n, k) => { a += w * n(u * (base << k), v * (base << k)); t += w; w /= 2; }); return a / t; }; };

/* ---------------------------------------------------------------- textures */
/** paint(u, v, put) is called once per texel; put(r, g, b, a) takes 0..255. */
kit.texture = (size, paint, { colour = true, metres = 1, h = size, flat = false } = {}) => {
  const c = document.createElement('canvas'); c.width = size; c.height = h; const g = c.getContext('2d'), img = g.createImageData(size, h), d = img.data; let k = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < size; x++, k += 4) paint((x + .5) / size, (y + .5) / h, (r, g2, b, a = 255) => { d[k] = r; d[k + 1] = g2; d[k + 2] = b; d[k + 3] = a; });
  g.putImageData(img, 0, 0); return kit.wrap(c, colour, metres, flat);
};
kit.wrap = (canvas, colour, metres, flat) => { const t = new T.CanvasTexture(canvas); t.wrapS = t.wrapT = flat ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = T.SRGBColorSpace; const m = Array.isArray(metres) ? metres : [metres, metres]; t.repeat.set(1 / m[0], 1 / m[1]); return t; };
/** Normal map from a tiling height function. */
kit.bumps = (size, height, strength, metres) => { const e = 1 / size; return kit.texture(size, (u, v, put) => { const x = (height(u - e, v) - height(u + e, v)) * strength, y = (height(u, v - e) - height(u, v + e)) * strength, n = Math.sqrt(x * x + y * y + 1); put(127.5 + 127.5 * x / n, 127.5 - 127.5 * y / n, 127.5 + 127.5 / n); }, { colour: false, metres }); };
/** A sign or decal: draw(ctx, w, h) on a transparent canvas. Returns a material for a 0..1 plane. */
kit.sign = (w, h, draw, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = kit.wrap(c, true, 1, true); return new T.MeshStandardMaterial({ map: t, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, ...o }); };

/* ---------------------------------------------------------------- materials */
const mats = {};
const make = {
  /** Painted steel. Vertex colour carries the paint, the maps carry streaks and wet patches. */
  paint: () => new T.MeshStandardMaterial({ vertexColors: true, map: grime(), roughness: .9, roughnessMap: wet(), metalness: .05 }),
  /** Bare or galvanised steel. */
  steel: () => new T.MeshStandardMaterial({ vertexColors: true, map: grime(), roughness: .72, roughnessMap: wet(), metalness: .55 }),
  matte: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .94 }),
  gloss: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .22, metalness: .1 }),
  /** Chequer plate, wet in the low spots. */
  checker: () => new T.MeshStandardMaterial({ vertexColors: true, map: stains(), normalMap: tread(), normalScale: new T.Vector2(.9, .9), roughness: 1, roughnessMap: puddles(), metalness: .25 }),
  asphalt: () => new T.MeshStandardMaterial({ vertexColors: true, map: grit(), roughness: 1, roughnessMap: puddles(), metalness: 0 }),
  /** Expanded-metal gate infill. Blended, so it thins to a grey veil with distance instead of flickering. */
  mesh: () => new T.MeshStandardMaterial({ vertexColors: true, map: lozenge(), transparent: true, depthWrite: false, side: T.DoubleSide, roughness: .6, metalness: .3 }),
  glass: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .06, metalness: .6, envMapIntensity: 1.5 }),
  clear: () => new T.MeshStandardMaterial({ color: 0xbfd6da, transparent: true, opacity: .14, roughness: .05, metalness: .2, depthWrite: false }),
  glow: () => new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  rubber: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 }),
  wood: () => new T.MeshStandardMaterial({ vertexColors: true, map: grain(), roughness: .82 }),
};
kit.mat = name => mats[name] || (mats[name] = Object.assign(make[name](), { name }));
const once = f => { let v; return () => v || (v = f()); };
const grime = once(() => { const a = kit.cloud(11, 4, 5), s = kit.noise(23, 64); return kit.texture(512, (u, v, put) => { const drip = Math.pow(s(u * 64, v * 3), 6) * .1, k = 1 - .1 * Math.pow(a(u, v), 1.5) - drip; put(255 * k, 252 * k, 246 * k); }, { metres: 3.2 }); });
const wet = once(() => { const a = kit.cloud(31, 3, 5); return kit.texture(256, (u, v, put) => { const k = .42 + .58 * Math.min(1, Math.max(0, (a(u, v) - .32) * 3.2)); put(0, 255 * k, 255); }, { colour: false, metres: 5.5 }); });
const puddles = once(() => { const a = kit.cloud(47, 3, 5), b = kit.noise(53, 96); return kit.texture(512, (u, v, put) => { const pool = Math.min(1, Math.max(0, (a(u, v) - .47) * 9)), k = .1 + .78 * pool + .1 * b(u * 96, v * 96); put(0, 255 * Math.min(1, k), 255); }, { colour: false, metres: 9 }); });
const stains = once(() => { const a = kit.cloud(61, 3, 6), b = kit.cloud(67, 8, 4); return kit.texture(1024, (u, v, put) => { const r = Math.min(1, Math.max(0, (a(u, v) - .46) * 4)), p = Math.min(1, Math.max(0, (b(u, v) - .55) * 5)), k = .86 + .14 * b(v, u); put(255 * k * (1 - .32 * r - .1 * p), 255 * k * (1 - .47 * r - .16 * p), 255 * k * (1 - .62 * r - .2 * p)); }, { metres: 9 }); });
const grit = once(() => { const a = kit.cloud(71, 3, 4), b = kit.noise(73, 256); return kit.texture(512, (u, v, put) => { const k = .84 + .12 * a(u, v) + .1 * (b(u * 256, v * 256) - .5); put(255 * k, 255 * k, 255 * k); }, { metres: 7 }); });
const tread = once(() => { // two families of short raised lozenges, 100 mm repeat
  const bar = (x, y, ang) => { const c = Math.cos(ang), s = Math.sin(ang), a = (x * c + y * s) / .2, b = (-x * s + y * c) / .055, r = a * a + b * b; return r < 1 ? Math.sqrt(1 - r) : 0; };
  return kit.bumps(256, (u, v) => { let h = 0; for (const [cx, cy, a] of [[.25, .25, .79], [.75, .75, .79], [.75, .25, -.79], [.25, .75, -.79]]) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) h = Math.max(h, bar(u - cx + dx, v - cy + dy, a)); return h; }, 5, .11);
});
const lozenge = once(() => { const t = kit.texture(128, (u, v, put) => { const x = Math.abs(u * 2 % 2 - 1), y = Math.abs(v * 2 % 2 - 1), d = Math.abs(x + y - 1) / 1.41, a = Math.min(1, Math.max(0, (.15 - d) * 14)), k = 205 + 50 * (1 - y); put(k, k, k, 255 * a); }, { metres: [.088, .042] }); t.premultiplyAlpha = false; return t; });
const grain = once(() => { const a = kit.noise(83, 64), b = kit.noise(89, 16); return kit.texture(256, (u, v, put) => { const k = .74 + .2 * a(u * 5, v * 64) + .12 * (b(u * 16, v * 16) - .5); put(255 * k, 250 * k, 242 * k); }, { metres: [1.6, .8] }); });

/* ---------------------------------------------------------------- frames */
/** Put a group exactly on a physics frame. */
kit.place = (g, F) => { g.matrixAutoUpdate = false; g.matrix.set(F.X[1], F.Y[1], F.Z[1], F.o[1] / 1000, F.X[2], F.Y[2], F.Z[2], F.o[2] / 1000, F.X[0], F.Y[0], F.Z[0], F.o[0] / 1000, 0, 0, 0, 1); g.matrixWorldNeedsUpdate = true; return g; };
/** Berth millimetres (s, l, z) to a three.js world point. */
kit.world = (p, v = new T.Vector3()) => v.set(p[1] / 1000, p[2] / 1000, p[0] / 1000);
/** The still quay frame, for anything bolted to shore. */
kit.shore = { o: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

/* ---------------------------------------------------------------- batching */
const v3 = (x, y, z) => new T.Vector3(x, y, z), UP = v3(0, 1, 0), ONE = v3(1, 1, 1);
/** Collect simple solids, then merge them into one mesh per material. Coordinates are metres, z up. */
class Batch {
  constructor() { this.sets = new Map(); }
  /** o: {mat, m: Matrix4, shade: [low, high] multiplies colour bottom to top, uv: 'box' | 'keep'} */
  add(geo, colour, o = {}) {
    const mat = o.mat || 'paint'; let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (o.m) g.applyMatrix4(o.m);
    const P = g.attributes.position, N = g.attributes.normal, n = P.count, C = new Float32Array(n * 3), U = new Float32Array(n * 2), c = new T.Color(colour), s = o.shade;
    let lo = Infinity, hi = -Infinity; if (s) for (let i = 0; i < n; i++) { lo = Math.min(lo, P.getZ(i)); hi = Math.max(hi, P.getZ(i)); }
    for (let i = 0; i < n; i++) {
      const k = s ? s[0] + (s[1] - s[0]) * (P.getZ(i) - lo) / (hi - lo || 1) : 1; C[3 * i] = c.r * k; C[3 * i + 1] = c.g * k; C[3 * i + 2] = c.b * k;
      const x = Math.abs(N.getX(i)), y = Math.abs(N.getY(i)), z = Math.abs(N.getZ(i));
      if (o.uv === 'keep' && g.attributes.uv) { U[2 * i] = g.attributes.uv.getX(i); U[2 * i + 1] = g.attributes.uv.getY(i); }
      else if (z >= x && z >= y) { U[2 * i] = P.getX(i); U[2 * i + 1] = P.getY(i); } else if (y >= x) { U[2 * i] = P.getX(i); U[2 * i + 1] = P.getZ(i); } else { U[2 * i] = P.getY(i); U[2 * i + 1] = P.getZ(i); }
    }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2));
    if (!this.sets.has(mat)) this.sets.set(mat, []); this.sets.get(mat).push(g); return this;
  }
  /** Box from ranges, the same way the physics declares them. o.turn = [ax, ay, az] about its centre. */
  box(x, y, z, colour, o = {}) {
    const g = new T.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]), m = new T.Matrix4(); if (o.turn) m.makeRotationFromEuler(new T.Euler(...o.turn, 'ZYX')); m.setPosition((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
    return this.add(g, colour, { ...o, m: o.m ? o.m.clone().multiply(m) : m });
  }
  /** Round bar from a to b. o.r2 tapers it, o.sides sets roundness. */
  rod(a, b, r, colour, o = {}) {
    const A = v3(...a), D = v3(...b).sub(A), n = D.length(); if (n < 1e-6) return this;
    const m = new T.Matrix4().compose(A.clone().addScaledVector(D, .5), new T.Quaternion().setFromUnitVectors(UP, D.clone().divideScalar(n)), ONE);
    return this.add(new T.CylinderGeometry(o.r2 ?? r, r, n, o.sides || 8, 1, !!o.open), colour, { ...o, m: o.m ? o.m.clone().multiply(m) : m });
  }
  /** A run of rods with ball joints: handrails, hoses, bent pipe. */
  pipe(points, r, colour, o = {}) { for (let i = 1; i < points.length; i++) this.rod(points[i - 1], points[i], r, colour, o); if (!o.sharp) for (let i = 1; i < points.length - 1; i++) this.ball(points[i], r, colour, o); return this; }
  ball(c, r, colour, o = {}) { const m = new T.Matrix4().makeTranslation(...c); if (o.squash) m.scale(v3(...o.squash)); return this.add(new T.SphereGeometry(r, o.sides || 8, Math.max(4, (o.sides || 8) >> 1)), colour, { ...o, m: o.m ? o.m.clone().multiply(m) : m }); }
  /** Extrude a flat outline. plane 'xz': points are (x, z), pushed through y range. 'xy': through z. 'yz': through x. */
  slab(points, plane, range, colour, o = {}) {
    const s = new T.Shape(points.map(p => new T.Vector2(p[0], p[1]))); for (const h of o.holes || []) s.holes.push(new T.Path(h.map(p => new T.Vector2(p[0], p[1]))));
    const g = new T.ExtrudeGeometry(s, { depth: range[1] - range[0], bevelEnabled: false, curveSegments: o.curve || 6 }), m = new T.Matrix4();
    if (plane === 'xy') m.makeTranslation(0, 0, range[0]);
    else if (plane === 'xz') m.set(1, 0, 0, 0, 0, 0, -1, range[1], 0, 1, 0, 0, 0, 0, 0, 1);
    else m.set(0, 0, 1, range[0], 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
    return this.add(g, colour, { ...o, m: o.m ? o.m.clone().multiply(m) : m });
  }
  /** One flat face through four points, anticlockwise seen from its front. */
  quad(a, b, c, d, colour, o = {}) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.computeVertexNormals(); return this.add(g, colour, o); }
  /** Merge everything into group. shadow: true | false | 'cast' | 'take' */
  into(group, { shadow = true, only } = {}) {
    for (const [name, list] of this.sets) {
      if (only && !only.includes(name)) continue;
      const geo = mergeGeometries(list), mesh = new T.Mesh(geo, kit.mat(name)); mesh.name = name;
      mesh.castShadow = (shadow === true || shadow === 'cast') && !['glow', 'clear'].includes(name); mesh.receiveShadow = (shadow === true || shadow === 'take') && !['glow'].includes(name); group.add(mesh);
    }
    this.sets.clear(); return group;
  }
}
kit.Batch = Batch;
kit.group = (name, parent) => { const g = new T.Group(); g.name = name; if (parent) parent.add(g); return g; };

/* ---------------------------------------------------------------- light, fog, environment */
kit.SKY = { top: 0x5f7f9b, mid: 0xa7b3bd, low: 0xc7c9c5, fog: 0xb9c6cc, sun: [.62, .72, .3] }; // sun: x east, y up, z seaward
/** One rainy-bright sky for the page and the bench. Returns {sun, follow(point)}. */
kit.stage = (renderer, scene, { shadow = 2048 } = {}) => {
  renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = shadow > 0; renderer.shadowMap.type = T.PCFSoftShadowMap;
  scene.background = new T.Color(kit.SKY.mid); scene.fog = new T.FogExp2(kit.SKY.fog, .0031);
  const S = new T.Scene(), dome = new T.Mesh(new T.SphereGeometry(50, 24, 16), new T.ShaderMaterial({ side: T.BackSide, uniforms: { a: { value: new T.Color(kit.SKY.top) }, b: { value: new T.Color(0xdfe3e2) }, g: { value: new T.Color(0x4c5450) } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b,g;void main(){float h=normalize(p).y;vec3 c=h>0.?mix(b*1.25,a,pow(h,.55)):mix(b*.8,g,min(1.,-h*5.));float s=max(0.,dot(normalize(p),normalize(vec3(.62,.72,.3))));gl_FragColor=vec4(c+vec3(1.,.93,.8)*pow(s,18.)*2.2,1.);}' })); S.add(dome);
  // Baked once. A lost graphics context takes it away, so the page can ask for it again.
  const relight = () => { const pm = new T.PMREMGenerator(renderer), old = scene.environment; scene.environment = pm.fromScene(S, .02).texture; pm.dispose(); if (old) old.dispose(); }; relight(); scene.environmentIntensity = .85;
  scene.add(new T.HemisphereLight(0xd3dfe5, 0x7d837b, 1.55));
  const sun = new T.DirectionalLight(0xffeed6, 1.75); scene.add(sun, sun.target); sun.castShadow = shadow > 0;
  if (shadow) { sun.shadow.mapSize.set(shadow, shadow); const c = sun.shadow.camera; c.left = c.bottom = -21; c.right = c.top = 21; c.near = 1; c.far = 90; sun.shadow.bias = -.0005; sun.shadow.normalBias = .03; }
  return { sun, relight, follow: p => { const q = 42 / shadow || 1, x = Math.round(p.x / q) * q, z = Math.round(p.z / q) * q; sun.target.position.set(x, 0, z); sun.position.set(x + kit.SKY.sun[0] * 45, kit.SKY.sun[1] * 45, z + kit.SKY.sun[2] * 45); sun.target.updateMatrixWorld(); } };
};

/* ---------------------------------------------------------------- cameras. Exact mounts, no easing. */
const eye = new T.Vector3(), look = new T.Vector3();
/** View names the page offers. Each is bolted to something real: the truck, the shore or the ferry. */
kit.VIEWS = ['cab', 'chase', 'rail', 'toe', 'deck', 'spot'];
/** Where a close look belongs: steel on steel if there is any, then the pair this replay is about, then the tightest gap.
 *  mind remembers the last answer, so the camera does not hop between two gaps that are nearly equal. */
kit.focus = (S, about, mind = {}) => {
  const P = S.m.pairs, same = e => e && P.find(k => k.part === e.part && k.site === e.site), open = FC.openTouches(S.run, S.tick), one = open[open.length - 1], left = e => e.at[1] > S.m.p.l + .3 ? 1 : -1;
  let k = one && same(one.last); if (k) mind.side = left(one.first); else if ((k = same(about))) mind.side = left(about);
  else if (about && about.site === 'ramp.plate' && about.kind === 'ramp' && /up|lowering/.test(S.B.phase)) return { ...about, truck: [0, 0, 0], gap: Infinity, side: -1 }; // the raised steel is the story before the truck gets there
  else { const w = FC.worst(P), was = same(mind.k); k = was && w && was.gap < w.gap + 10 ? was : w; }
  mind.k = k || null; return k ? { ...k, side: mind.side || -1 } : null;
};
kit.aim = (camera, view, S, o = {}) => {
  const F = S.m.F, D = S.B.D, W = (G, x, y, z, out) => kit.world(FC.at(G, x * 1000, y * 1000, z * 1000), out), Q = kit.shore, tall = camera.aspect < 1; let fov = 50, up = null;
  if (view === 'cab') { const yaw = o.yaw || 0, p = (o.pitch || 0) - .085; W(F, 5.42, .5, 1.93, eye); W(F, 5.42 + Math.cos(yaw) * Math.cos(p), .5 + Math.sin(yaw) * Math.cos(p), 1.93 + Math.sin(p), look); up = F.Z; fov = tall ? 78 : 58; }
  else if (view === 'rail') { W(Q, .06, -2.33, 1.4, eye); W(Q, 6.2, -1.06, -.36, look); fov = tall ? 74 : 54; }
  else if (view === 'deck') { W(D, 6.1, -2.55, 1.72, eye); W(D, -1.6, .35, 1.12, look); up = D.Z; fov = tall ? 72 : 60; }
  else if (view === 'toe') { const n = S.set.length / 1000; W(Q, n * .52 + .62, -2.84, 1.32, eye); W(Q, n - .15, -.9, -.12, look); fov = tall ? 76 : 58; }
  else if (view === 'spot' && S.spot) { // on the ground beside the truck, wherever the gap is smallest
    const k = S.spot, v = k.truck.map(x => x / 1000), side = k.side, way = k.zone === 'nose' ? 1 : -1; fov = tall ? 66 : 46;
    if (k.kind === 'ramp') { W(Q, 1.9, -6.1, 1.7, eye); W(Q, 1.45, 0, .4, look); fov = tall ? 72 : 54; }                     // raised steel: from the side, with the water in the picture
    else if (k.kind === 'under') { W(F, v[0] + way * 1.5, side * 1.66, .3, eye); W(F, v[0] - way * .2, side * .96, .05, look); }
    else { W(F, v[0] + way * 1.25, v[1] + side * .62, v[2] + .85, eye); W(F, v[0] - way * .1, v[1], v[2] - .05, look); }
  }
  else { // chase: the XL free camera. Zoom, yaw, pitch and lens solved from the fence posts in XL/quay.jpg, 2 px rms
    const zoom = o.zoom || 12.95, yaw = o.yaw ?? .123, pitch = o.pitch ?? .266, h = zoom * Math.cos(pitch), x = 1.55, c = Math.cos(S.m.p.h), s = Math.sin(S.m.p.h), px = S.m.p.s / 1000, py = S.m.p.l / 1000, G = S.m.fit.z / 1000, ex = x - Math.cos(yaw) * h, ey = -Math.sin(yaw) * h;
    kit.world([1000 * (px + c * ex - s * ey), 1000 * (py + s * ex + c * ey), 1000 * (G + Math.max(.35, .63 + zoom * Math.sin(pitch) + .52))], eye); kit.world([1000 * (px + c * x), 1000 * (py + s * x), 1000 * (G + .63)], look); fov = tall ? 68 : 51;
  }
  camera.up.set(0, 1, 0); if (up) camera.up.set(up[1], up[2], up[0]);
  camera.position.copy(eye); camera.lookAt(look); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); return camera;
};
})(FC, THREE);
/* First Crossing 02 · berth
 *
 * The shore side of the crossing: folding quay gate, hinged ramp, hoist towers, fender walls, signal.
 * The ramp hangs on the physics frame S.B.P and the gate leaves on their own frames, so nothing here
 * can disagree with what the tyres and the hull were tested against.
 */
(function (FC, T) {
'use strict';
FC.berth = (kit, far) => { // far: the ramp at Malahat. No quay gate there, so no hatching for one
  const C = kit.C, G = FC.GEO, group = kit.group('berth'), shore = kit.place(kit.group('shore', group), kit.shore), glow = [];
  const cream = 0xd6d6cb, under = 0x7d837b, dark = 0x2c302e;

  /* ---- ramp: rebuilt only if someone changes its declared length or toe thickness */
  const ramps = new Map();
  function ramp(L, plate) {
    const key = L + '|' + plate; if (ramps.has(key)) return ramps.get(key);
    const g = kit.group('ramp ' + key, group), B = new kit.Batch(), n = L / 1000, t = plate / 1000, R = G.ramp, H = R.half / 1000, lane = R.lane / 2000, flat = n - R.toe.zone / 1000, bevel = n - R.toe.bevel / 1000, nose = R.toe.nose / 1000 - t;
    // Travelling surface. The grip bars stand 2 mm proud, under the physics' own resolution of a tyre.
    B.box([0, flat], [-H, H], [-.02, 0], 0x9a9e98, { mat: 'checker' });
    for (let x = .22; x < flat - .05; x += .25) B.box([x, x + .045], [-lane + .03, lane - .03], [-.002, .002], 0x74786f, { mat: 'steel' });
    // Toe: one flat rusted plate, bevelled at the nose, with a worn yellow edge.
    B.slab([[flat, 0], [bevel, 0], [n, nose], [n, -t], [flat, -t]], 'xz', [-H, H], 0x9c6a4a, { mat: 'checker' });
    B.slab([[bevel - .06, .0015], [bevel, .0015], [n - .015, nose + .003], [n - .015, nose], [bevel - .06, 0]], 'xz', [-H + .01, H - .01], C.yellow, { mat: 'steel' });
    for (let y = -1.85; y < 1.9; y += .37) B.box([flat + .06, flat + .11], [y, y + .05], [0, .003], 0x5e4030, { mat: 'steel' });
    // Deep edge girders, painted cream, with stiffeners you can read from the side.
    const taper = [[.06, -.02], [flat, -.02], [flat, -.09], [flat - .85, -R.girder / 1000], [.42, -R.girder / 1000], [.06, -.2]];
    for (const k of [1, -1]) {
      const y = a => a.map(v => v * k).sort((p, q) => p - q);
      B.slab(taper, 'xz', y([H - .03, H - .015]), cream, { shade: [.62, 1] });
      B.box([.42, flat - .85], y([H - .1, H + .03]), [-R.girder / 1000 - .012, -R.girder / 1000 + .012], cream, { shade: [.7, .9] });
      B.box([.03, flat], y([H - .1, H + .03]), [-.05, -.022], cream);
      for (let x = .5; x < flat - .9; x += .62) B.box([x, x + .016], y([H - .02, H + .03]), [-R.girder / 1000, -.05], cream, { shade: [.7, 1] });
      // Kerb and red three-bar handrail.
      B.box([0, bevel], y([lane, lane + R.kerb.w / 1000]), [0, R.kerb.h / 1000], C.yellow, { shade: [.72, 1] });
      for (let x = .1; x < bevel - .3; x += .8) B.box([x, x + .3], y([lane - .002, lane + .004]), [.02, .13], 0x2a2a24, { mat: 'matte' });
      const ry = k * (lane + R.kerb.w / 1000 + R.rail.w / 2000), a = R.rail.x / 1000, b = n - .35 - R.rail.r / 1000, top = (R.rail.h - R.rail.r) / 1000, full = R.rail.full / 1000, low = R.rail.low / 1000;
      B.rod([a, ry, low], [b, ry, low], .021, C.red, { mat: 'gloss' }); B.rod([full, ry, .71], [b, ry, .71], .021, C.red, { mat: 'gloss' });
      // Raked at the hinge, so the raised ramp clears the shut quay gate behind it.
      B.pipe([[a, ry, 0], [a, ry, low], [full, ry, top], [b - .12, ry, top], [b, ry, top - .1], [b, ry, low]], .024, C.red, { mat: 'gloss' }); B.rod([full, ry, 0], [full, ry, top], .023, C.red, { mat: 'gloss' });
      for (let x = a + .92; x < b - .3; x += .92) B.rod([x, ry, 0], [x, ry, top], .023, C.red, { mat: 'gloss' });
      B.box([n * .7 - .09, n * .7 + .09], y([H + .02, H + .12]), [-.16, .2], cream); B.rod([n * .7, k * (H + .02), .12], [n * .7, k * (H + .16), .12], .035, dark, { mat: 'steel' });
    }
    // The ribbed belly you stare at while the ramp is up.
    for (let y = -1.7; y <= 1.71; y += .34) { B.box([.12, flat - .14], [y - .055, y + .055], [-.2, -.02], under, { mat: 'steel', shade: [.72, 1.05] }); }
    for (const x of [.16, n * .3, n * .56, flat - .92]) B.box([x, x + .1], [-H + .05, H - .05], [-.33, -.05], 0x8a9088, { mat: 'steel', shade: [.7, 1] });
    B.box([n * .3 + .02, n * .3 + .5], [-.62, .62], [-.345, -.33], 0x69503c, { mat: 'steel' });
    for (const [x, y] of [[.9, -1.1], [1.9, .7], [2.7, -.4], [3.1, 1.3]]) if (x < flat) B.box([x, x + .55], [y, y + .13], [-.215, -.2], 0x6b706a, { mat: 'steel' });
    // Hinge: barrels carried by the ramp, and its half of the mesh apron.
    for (let y = -1.95; y < 1.9; y += .4) B.rod([0, y, -.05], [0, y + .19, -.05], .046, 0x6f7470, { mat: 'steel', sides: 12 });
    B.quad([0, -lane, .004], [.2, -lane, .004], [.2, lane, .004], [0, lane, .004], 0x8a5a34, { mat: 'mesh' });
    B.into(g); g.visible = false; ramps.set(key, g); return g;
  }

  /* ---- everything bolted to the shore. Moves out with a longer ramp. */
  const sites = new Map();
  function site(L) {
    if (sites.has(L)) return sites.get(L);
    const g = kit.place(kit.group('site ' + L, group), kit.shore), B = new kit.Batch(), n = L / 1000, s0 = n * .52, s1 = s0 + .38, R = G.ramp;
    for (const k of [1, -1]) {
      const y = (a, b) => k > 0 ? [a, b] : [-b, -a], t0 = R.half / 1000 + .25, t1 = t0 + .38, mid = k * (t0 + .19);
      // Tower, exactly the declared box, dressed as a riveted column with a raking back leg.
      B.box([s0, s1], y(t0, t1), [-1, 6.4], C.white, { shade: [.74, 1] });
      for (let z = -.5; z < 6.2; z += .62) B.box([s0 - .012, s1 + .012], y(t0 - .004, t1 + .012), [z, z + .05], cream);
      for (const f of [.09, .24]) B.box([s0 - .02, s0 - .008], y(t0 + f, t0 + f + .05), [-.9, 6.3], 0xc3c6bf);
      B.rod([s0 - .72, mid + k * .52, -1], [s0 + .1, mid + k * .1, 5.9], .09, C.white, { sides: 10 }); B.rod([s0 - .36, mid + k * .33, 2.2], [s0 + .05, mid + k * .05, 2.1], .045, C.white);
      B.rod([s1 + 1.5, mid + k * .5, -1], [s1 - .1, mid + k * .1, 5.6], .085, C.white, { sides: 10 });
      // Red caged ladder on the outside, yellow catwalk from the quay.
      const lx = s1 + .05, ly = mid + k * .3; for (const d of [-.17, .17]) B.rod([lx + d, ly, -.9], [lx + d, ly, 6.6], .018, C.red, { mat: 'gloss' }); for (let z = -.7; z < 6.5; z += .3) B.rod([lx - .17, ly, z], [lx + .17, ly, z], .012, C.red, { mat: 'gloss', sides: 5 });
      B.box([.05, s1 + .35], y(t1 + .16, t1 + .84), [-.05, -.02], 0x8f8a63, { mat: 'steel' }); B.quad([.05, k * (t1 + (k > 0 ? .16 : .84)), -.012], [s1 + .35, k * (t1 + (k > 0 ? .16 : .84)), -.012], [s1 + .35, k * (t1 + (k > 0 ? .84 : .16)), -.012], [.05, k * (t1 + (k > 0 ? .84 : .16)), -.012], 0x4b4a3d, { mat: 'mesh' });
      const cy = k * (t1 + .82); for (const z of [.5, 1.02]) B.rod([.08, cy, z], [s1 + .33, cy, z], .021, C.yellow, { mat: 'gloss' }); for (let x = .08; x <= s1 + .34; x += (s1 + .25) / 4) B.rod([x, cy, -.03], [x, cy, 1.02], .021, C.yellow, { mat: 'gloss' });
      // Concrete pile cap and piles. Open water between them, on purpose.
      B.box([s0 - 1.05, s1 + 1.7], y(R.half / 1000 + .1, R.half / 1000 + 1.5), [-1.36, -1], C.concrete, { mat: 'matte', shade: [.55, 1] });
      for (const [px, py] of [[s0 - .7, .4], [s1 + 1.35, .4], [s0 - .7, 1.2], [s1 + 1.35, 1.2]]) B.rod([px, k * (R.half / 1000 + py), -4.6], [px, k * (R.half / 1000 + py), -1.3], .17, 0x8d7c69, { mat: 'steel', sides: 10 });
      // Sheave block and winch box at the head.
      B.box([s0 + .05, s1 - .05], y(t0 - .22, t0 - .02), [5.62, 5.98], dark, { mat: 'steel' }); B.rod([s0 + .19, k * (t0 - .17), 5.78], [s0 + .19, k * (t0 - .07), 5.78], .15, 0x7a5a42, { mat: 'steel', sides: 14 });
      B.box([s0 - .05, s1 + .25], y(t1, t1 + .34), [3.5, 4.1], 0xa9b0aa, { mat: 'steel' });
      // Blue fender walls cradle the ferry end: pink wear strips on the lips, a white frame behind. Tall enough to see from the cab,
      // because in the footage they are the loudest colour in the picture and they tell a driver where the slot is.
      const top = 1.86;
      const a = [n - 1.3, k * 3.35], b = [n + 4.4, k * 7.2], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), m = new T.Matrix4().makeRotationZ(ang).setPosition(a[0], a[1], 0), back = k > 0 ? [0, .3] : [-.3, 0], face = k > 0 ? [-.06, 0] : [0, .06];
      B.box([0, len], back, [-2.4, .9], cream, { m, shade: [.45, 1] });
      for (let i = 0, w = (len - .7) / 5; i < 5; i++) { B.box([.35 + i * w + .012, .35 + (i + 1) * w - .012], face, [-2.3, top], C.blue, { m, mat: 'gloss', shade: [.5, 1.05] }); for (const u of [.18, .5, .82]) for (const z of [-.95, -.35, .25, .85, 1.45]) B.rod([.35 + i * w + u * w, face[k > 0 ? 0 : 1] * 1.05, z], [.35 + i * w + u * w, face[k > 0 ? 0 : 1] * .9, z], .032, 0x1a2f63, { m, mat: 'matte', sides: 8 }); }
      for (const x of [0, len - .35]) { B.box([x, x + .33], face, [-2.3, top + .03], C.pink, { m, mat: 'gloss', shade: [.5, 1.05] }); for (const u of [.08, .25]) for (const z of [-.95, -.35, .25, .85, 1.45]) B.rod([x + u, face[k > 0 ? 0 : 1] * 1.05, z], [x + u, face[k > 0 ? 0 : 1] * .9, z], .03, 0x6d2a50, { m, mat: 'matte', sides: 8 }); }
      for (let x = .4; x < len; x += 1.55) { B.rod([x, k * .95, -4.6], [x, k * .3, .7], .13, C.white, { m, sides: 9 }); B.box([x - .06, x + .06], k > 0 ? [.3, .95] : [-.95, -.3], [-.15, -.03], C.white, { m }); }
      B.box([-.04, len + .04], k > 0 ? [-.02, .22] : [-.22, .02], [top + .05, top + .23], C.white, { m, shade: [.8, 1] }); for (let x = .08; x < len; x += (len - .16) / 5) B.box([x - .05, x + .05], k > 0 ? [.02, .14] : [-.14, -.02], [.88, top + .06], C.white, { m });
    }
    B.box([s0, s1], [-(R.half / 1000 + .63), R.half / 1000 + .63], [6, 6.4], C.white, { shade: [.82, 1] }); // the declared overhead beam
    for (let y = -2.3; y <= 2.31; y += .46) B.box([s0 - .012, s1 + .012], [y - .02, y + .02], [5.99, 6.41], cream);
    for (const z of [6.75, 7.1]) B.rod([s0 + .05, -2.6, z], [s0 + .05, 2.6, z], .02, C.yellow, { mat: 'gloss' }); for (let y = -2.6; y <= 2.61; y += 1.04) B.rod([s0 + .05, y, 6.4], [s0 + .05, y, 7.1], .02, C.yellow, { mat: 'gloss' });
    B.into(g); g.visible = false; sites.set(L, g); return g;
  }

  /* ---- fixed quay furniture */
  {
    const B = new kit.Batch(), O = G.opening.half / 1000, gs = G.opening.gateS / 1000;
    for (const k of [1, -1]) {
      const y = (a, b) => k > 0 ? [a, b] : [-b, -a];
      B.box([gs - .07, gs + .07], y(O, O + .14), [0, 1.5], C.yellow, { shade: [.6, 1] }); B.box([gs - .09, gs + .09], y(O - .02, O + .16), [1.5, 1.54], 0x2a2a24, { mat: 'matte' });
      // Short fences close the gaps beside the ramp.
      const f0 = (G.ramp.half + 70) / 1000; B.box([-.06, 0], y(f0, f0 + .05), [0, 1.1], C.yellow); B.box([-.06, 0], y(O - .05, O), [0, 1.1], C.yellow); for (const z of [.02, .53, 1.05]) B.box([-.06, 0], y(f0, O), [z, z + .05], C.yellow);
      B.quad([-.03, k * f0, .05], [-.03, k * O, .05], [-.03, k * O, 1.08], [-.03, k * f0, 1.08], 0x4b4a3d, { mat: 'mesh' });
      // Curved lamp standards. Like the signal and the windsock they stand behind the rail, inside its declared box.
      const lp = Array.from({ length: 9 }, (_, i) => { const u = i / 8 * Math.PI * .62; return [.84, k * (4.4 - 1.5 * (1 - Math.cos(u))), 6.1 + 1.55 * Math.sin(u)]; });
      B.rod([.84, k * 4.4, 0], [.84, k * 4.4, 6.1], .07, 0x9aa3a3, { mat: 'steel', r2: .05, sides: 10 }); B.pipe(lp, .045, 0x9aa3a3, { mat: 'steel' });
      const e = lp[8]; B.box([e[0] - .1, e[0] + .1], [Math.min(e[1], e[1] - k * .42), Math.max(e[1], e[1] - k * .42)], [e[2] - .1, e[2]], 0x6f7878, { mat: 'steel' }); B.box([e[0] - .07, e[0] + .07], [Math.min(e[1] - k * .05, e[1] - k * .38), Math.max(e[1] - k * .05, e[1] - k * .38)], [e[2] - .115, e[2] - .1], 0xfff2cf, { mat: 'glow' });
    }
    // Quay half of the hinge and its mesh apron.
    for (let y = -1.75; y < 1.9; y += .4) B.rod([0, y, -.05], [0, y + .19, -.05], .046, 0x565b57, { mat: 'steel', sides: 12 });
    B.box([-.32, -.01], [-2.05, 2.05], [-.06, .001], 0x7a6a55, { mat: 'checker' }); B.quad([-.2, -1.8, .005], [0, -1.8, .005], [0, 1.8, .005], [-.2, 1.8, .005], 0x8a5a34, { mat: 'mesh' });
    B.box([-.36, -.32], [-2.05, 2.05], [0, .0015], C.yellow, { mat: 'steel' });
    // Paint: a stop line, and hatching over exactly the ground the folding leaves sweep.
    { const w = 0xe9ebe2, z = .0022, hx = [gs - G.opening.leaf / 1000 - .03, gs + .03], P = (x, y, c) => B.box(x, y, [-.02, z], c, { mat: 'matte' }); P([-2.52, -2.24], [-1.95, 1.95], w); for (const k of [1, -1]) P([-7.6, -2.24], k > 0 ? [2, 2.12] : [-2.12, -2], w);
      if (!far) { for (const x of hx) P([x - .05, x + .05], [-O, O], C.yellow); for (const k of [1, -1]) P(hx, k > 0 ? [O - .1, O] : [-O, .1 - O], C.yellow);
      for (let y = -O - 1.2; y < O; y += .62) { const a = Math.max(-O, y), b = Math.min(O, y + 1.35), u = v => hx[0] + (v - y) / 1.35 * (hx[1] - hx[0]); if (b - a > .1) B.quad([u(a), a, z], [u(a), a + .13, z], [u(b), Math.min(O, b + .13), z], [u(b), b, z], C.yellow, { mat: 'matte' }); } } }
    // Signal: two lamps. It reports the berth's own release. It has never met a tyre.
    const sy = 3.18, sg = .84; B.rod([sg, sy, 0], [sg, sy, 2.62], .045, 0x2c302e, { mat: 'steel' }); B.box([sg - .1, sg + .07], [sy - .17, sy + .17], [2.05, 2.86], 0x1d2321, { mat: 'matte' });
    for (const z of [2.27, 2.63]) B.slab(Array.from({ length: 9 }, (_, i) => { const u = i / 8 * Math.PI; return [sy + .13 * Math.cos(u), z + .13 * Math.sin(u)]; }).concat(Array.from({ length: 9 }, (_, i) => { const u = Math.PI - i / 8 * Math.PI; return [sy + .115 * Math.cos(u), z + .115 * Math.sin(u)]; })), 'yz', [sg - .24, sg - .1], 0x1d2321, { mat: 'matte' });
    // Windsock mast and a life ring.
    B.rod([.86, -5.6, -.1], [.86, -5.6, 5.4], .04, 0xcfd3cd, { r2: .028 });
    B.into(shore);
  }
  const lamp = (z, on) => { const m = new T.Mesh(new T.CircleGeometry(.105, 20), new T.MeshBasicMaterial({ color: on, toneMapped: false })); m.position.set(.84 - .106, 3.18, z); m.rotation.set(0, -Math.PI / 2, 0); shore.add(m); return m; };
  const red = lamp(2.63, 0xff4a3a), go = lamp(2.27, 0x35e08a), dim = { red: new T.Color(0x3a1512), go: new T.Color(0x0f2c1e) }, lit = { red: new T.Color(0xff5a45), go: new T.Color(0x3df29a) };

  /* ---- folding quay gate: one group per physics leaf */
  const leafMesh = w => {
    const g = kit.group('quay leaf', group), B = new kit.Batch(), x1 = (w - 20) / 1000, bar = (x, z) => B.box(x, [-.03, .03], z, C.yellow, { shade: [.8, 1] });
    bar([0, x1], [1.23, 1.29]); bar([0, x1], [.09, .15]); bar([0, .06], [.09, 1.29]); bar([x1 - .06, x1], [.09, 1.29]); bar([x1 / 2 - .02, x1 / 2 + .02], [.15, 1.23]);
    B.quad([.06, 0, .15], [x1 - .06, 0, .15], [x1 - .06, 0, 1.23], [.06, 0, 1.23], 0x55564c, { mat: 'mesh' });
    B.box([x1 / 2 - .22, x1 / 2 + .22], [-.036, .036], [.62, .84], 0xf4f1e6, { mat: 'matte' }); for (const k of [-.13, 0, .13]) B.box([x1 / 2 + k - .03, x1 / 2 + k + .03], [-.039, .039], [.66, .8], C.red, { mat: 'matte' });
    B.rod([x1 - .1, -.02, .04], [x1 - .1, .02, .04], .04, 0xdadad2, { mat: 'matte', sides: 12 }); B.rod([x1 - .1, 0, .04], [x1 - .1, 0, .1], .012, dark, { mat: 'steel' });
    B.box([x1 - .03, x1 + .02], [-.05, .05], [.95, 1.12], dark, { mat: 'steel' }); return B.into(g);
  };
  const leaves = new Map();

  /* ---- moving bits that follow the ramp: hoist wires, counterweights, windsock */
  const wireMat = new T.MeshStandardMaterial({ color: 0x2b2d2c, roughness: .6, metalness: .5 }), wires = [1, -1].map(() => { const m = new T.Mesh(new T.CylinderGeometry(.014, .014, 1, 6), wireMat); m.castShadow = true; group.add(m); return m; });
  const weights = [1, -1].map(() => { const g = kit.place(kit.group('weight', group), kit.shore), B = new kit.Batch(); B.box([-.15, .15], [-.12, .12], [-.35, .35], 0x3b3f3c, { mat: 'steel', shade: [.8, 1] }); B.box([-.155, .155], [-.125, .125], [-.03, .03], C.yellow); return B.into(g); });
  const sock = kit.group('sock', shore); { const B = new kit.Batch(); for (let i = 0; i < 5; i++) B.rod([-.28 * i, 0, 0], [-.28 * (i + 1), 0, -.03 * i], .16 - .018 * i, i % 2 ? 0xf5efe2 : 0xf0642e, { mat: 'matte', r2: .16 - .018 * (i + 1), sides: 10, open: true }); B.into(sock); sock.position.set(.86, -5.6, 5.25); }
  // Rubber fingers along the toe, on the floors a chair rolls over (core.js, fingers).
  const F = FC.FINGER, wide = G.ramp.lane / F.n / 1000, rubber = new T.InstancedMesh(new T.BoxGeometry(F.reach / 1000, wide - .008, F.tip / 1000).translate(F.reach / 2000, 0, -F.tip / 2000), new T.MeshStandardMaterial({ color: 0x34383a, roughness: .92 }), F.n), slot = new T.Group();
  rubber.name = 'toe fingers'; rubber.receiveShadow = true; rubber.frustumCulled = false; group.add(rubber);
  const lay = (P, D, L) => { for (const [i, { edge, tip }] of FC.fingers(P, D, L).entries()) {
    const mid = ([p, q]) => p.map((v, k) => (v + q[k]) / 2), o = mid(edge), e = mid(tip), n = Math.hypot(...e.map((v, k) => v - o[k])), X = e.map((v, k) => (v - o[k]) / n), w = Math.hypot(...edge[1].map((v, k) => v - edge[0][k])), Y = edge[1].map((v, k) => (v - edge[0][k]) / w);
    rubber.setMatrixAt(i, kit.place(slot, { o, X, Y, Z: [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]] }).matrix); } rubber.instanceMatrix.needsUpdate = true; };
  const a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0, 1, 0), seen = { ramp: null, site: null };

  return {
    group, shore,
    update(S) {
      group.visible = S.set.berth; if (!S.set.berth) return;
      const L = S.set.length, r = ramp(L, S.set.plate), q = site(L); if (seen.ramp !== r) { if (seen.ramp) seen.ramp.visible = false; r.visible = true; seen.ramp = r; } if (seen.site !== q) { if (seen.site) seen.site.visible = false; q.visible = true; seen.site = q; }
      kit.place(r, S.B.P); lay(S.B.P, S.B.D, L);
      for (const o of S.B.obstacles) if (o.frame && o.id.startsWith('quay.gate.')) { let g = leaves.get(o.id); if (!g) leaves.set(o.id, g = leafMesh(o.w)); kit.place(g, o.frame); }
      const s0 = L * .52 + 190, top = 5780; [1, -1].forEach((k, i) => {
        kit.world([s0, k * (G.ramp.half + 130), top], a); kit.world(FC.at(S.B.P, L * .7, k * (G.ramp.half + 110), 120), b); const w = wires[i], n = a.distanceTo(b);
        w.position.copy(a).add(b).multiplyScalar(.5); w.scale.set(1, n, 1); w.quaternion.setFromUnitVectors(up, b.sub(a).divideScalar(n));
        weights[i].matrix.setPosition(k * (G.ramp.half + 250 + 190) / 1000, (top - 700 - (7600 - n * 1000) * .8) / 1000, (L * .52 + 380 + 180) / 1000);
      });
      red.material.color.copy(S.released ? dim.red : lit.red); go.material.color.copy(S.released ? lit.go : dim.go);
      const w = S.still ? 0 : S.time; sock.rotation.set(.12 * Math.sin(w * 1.3), .28 + .07 * Math.sin(w * 2.1), .5 + .16 * Math.sin(w * .7) + .06 * Math.sin(w * 3.1));
    },
  };
};
})(FC, THREE);
/* First Crossing 02 · ferry
 *
 * M.V. NO RUSH: a small double-ended car ferry, her folding gates and one deckhand.
 * Modelled in deck metres: x inboard from the berth end, y left (east), z up from the deck plate.
 *
 * What the truck can touch is drawn at the declared physics faces: wing housings, side bulwarks, casings,
 * bridge underside, far gate and the four gate leaves. Doors, pipes and lamps sit in a 100 mm recess
 * behind those faces, so nothing pokes into the lane. Everything above or outboard of them is scenery.
 */
(function (FC, T) {
'use strict';
FC.ferry = (kit, ctx) => {
const G = FC.GEO.ferry, C = kit.C, LOA = G.loa / 1000, HALF = G.half / 1000, LANE = G.lane / 1000, GX = G.gateX / 1000, GH = G.gateHalf / 1000;
const CAS = G.casing.map(v => v / 1000), BR = G.bridge.map(v => v / 1000), END = G.end.map(p => p.map(v => v / 1000)), WET = (FC.GEO.water - G.endZ) / 1000; // water, seen from the deck plate
const K = { white: 0xeef0eb, shell: 0xe2e5e0, grey: 0x8d9896, deckGrey: 0x5f7470, dark: 0x262d30, trim: 0x0f6f73, trimDark: 0x0b4f56, line: 0xf2c230, glass: 0x22383f, orange: 0xec6a24, silver: 0xc9d0cf, hi: 0xdde23a, navy: 0x25344f, skin: 0xd99a6c };
const group = kit.group('ferry'), deck = kit.group('ferry.deck', group), B = new kit.Batch();
const turn = new T.Matrix4().makeRotationZ(Math.PI).setPosition(LOA, 0, 0), same = new T.Matrix4();
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = k => k * k * (3 - 2 * k);
const table = (t, x) => { for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
const beam = x => table(END, x);

/** The same drawing calls under a fixed matrix, so both ends come from one description. */
const pen = (M, b = B) => {
  const w = (o = {}) => ({ ...o, m: o.m ? M.clone().multiply(o.m) : M });
  const p = {
    M, box: (x, y, z, c, o) => (b.box(x, y, z, c, w(o)), p), rod: (a, d, r, c, o) => (b.rod(a, d, r, c, w(o)), p), pipe: (q, r, c, o) => (b.pipe(q, r, c, w(o)), p),
    ball: (q, r, c, o) => (b.ball(q, r, c, w(o)), p), slab: (q, f, r, c, o) => (b.slab(q, f, r, c, w(o)), p), add: (g, c, o) => (b.add(g, c, w(o)), p),
    /** Flat face turned to look along `to`. Skips faces that have collapsed to nothing. */
    face: (a, d, e, f, c, to, o) => {
      const v = (q, r) => [r[0] - q[0], r[1] - q[1], r[2] - q[2]], u = v(a, e), s = v(d, f), n = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]];
      if (Math.hypot(...n) < 1e-5) return p; if (n[0] * to[0] + n[1] * to[1] + n[2] * to[2] < 0) b.quad(a, f, e, d, c, w(o)); else b.quad(a, d, e, f, c, w(o)); return p;
    },
    /** Posts and bars along a path. */
    rail: (q, h, c, o = {}) => {
      const r = o.r || .024, up = (s, z) => [s[0], s[1], s[2] + z], bars = o.bars || [.5, 1];
      for (let i = 0; i < q.length; i++) {
        p.rod(q[i], up(q[i], h), r, c, { sides: 6 }); if (!i) continue; const a = q[i - 1], d = q[i], n = Math.max(1, Math.round(Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / (o.step || 1.5)));
        for (let j = 1; j < n; j++) { const s = [0, 1, 2].map(k => lerp(a[k], d[k], j / n)); p.rod(s, up(s, h), r * .85, c, { sides: 5 }); }
        for (const k of bars) p.rod(up(a, h * k), up(d, h * k), k === 1 ? r : r * .75, c, { sides: 6 });
      } return p;
    },
    ring: (at, r, axis) => { // life ring, axis 'x' or 'y'
      const m = new T.Matrix4(); if (axis === 'x') m.makeRotationY(Math.PI / 2); else m.makeRotationX(Math.PI / 2); m.setPosition(...at);
      for (let i = 0; i < 4; i++) for (const [a, l, c] of [[0, 1.18, K.orange], [1.18, .39, K.white]]) p.add(new T.TorusGeometry(r, r * .2, 6, a ? 2 : 4, l).rotateZ(i * Math.PI / 2 + a), c, { m, mat: 'matte' }); return p;
    },
  }; return p;
};

/* ---------------------------------------------------------------- painted lettering and worn deck paint */
const flat = (mat, name) => {
  const pos = [], nor = [], uv = [], uv1 = [];
  return {
    quad(p, t, n) { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n); uv.push(...t[i]); uv1.push(p[i][0], p[i][1]); } return this; },
    get count() { return pos.length / 3; },
    into(g) { const b = new T.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['uv1', uv1, 2]]) b.setAttribute(k, new T.Float32BufferAttribute(a, n)); const m = new T.Mesh(b, mat); m.name = name; m.receiveShadow = true; g.add(m); return m; },
  };
};
const AW = 2048, AH = 1024, FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
const R = { big: [0, 0, 1110, 230], name: [0, 240, 560, 240], deck2: [580, 240, 520, 200], hazard: [0, 500, 1024, 64], clear: [1120, 0, 430, 230], brake: [1560, 0, 300, 230], muster: [1120, 240, 230, 230], fire: [1360, 240, 180, 180], draft: [1560, 240, 90, 230], louvre: [1670, 240, 230, 180], streak: [0, 580, 1024, 300], slow: [1120, 500, 560, 170] };
const atlas = kit.sign(AW, AH, g => {
  const at = (k, f) => { const [x, y, w, h] = R[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const text = (s, x, y, px, c, o = {}) => { g.save(); g.font = (o.style || '900') + ' ' + px + 'px ' + FONT; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.fillStyle = c; if (o.space) g.letterSpacing = o.space + 'px'; if (o.max) g.fillText(s, x, y, o.max); else g.fillText(s, x, y); g.restore(); };
  const plate = (w, h, c, edge) => { g.fillStyle = edge; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 16); g.fill(); g.fillStyle = c; g.beginPath(); g.roundRect(13, 13, w - 26, h - 26, 10); g.fill(); };
  at('big', (w, h) => text('NO RUSH', w / 2, h / 2 + 6, 215, '#0d5f66', { style: 'italic 900', space: 8, max: w - 30 }));
  at('name', (w, h) => { text('NO RUSH', w / 2, 82, 122, '#0d5f66', { max: w - 20 }); text('CHESTER', w / 2, 188, 66, '#20414a', { space: 14, max: w - 40 }); });
  at('deck2', (w, h) => { text('DECK 2', w / 2, h / 2 + 6, 150, '#eee6cd', { space: 6, max: w - 20 }); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 6; i++) g.fillRect(44 + i * 84, 0, 7, h); g.fillRect(0, h / 2 + 2, w, 6); });
  at('hazard', (w, h) => { g.fillStyle = '#efbd26'; g.fillRect(0, 0, w, h); g.fillStyle = '#23282a'; for (let x = -h; x < w; x += 128) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 64, h); g.lineTo(x + 64 + h, 0); g.lineTo(x + h, 0); g.fill(); } });
  at('clear', (w, h) => { plate(w, h, '#f2c230', '#22282a'); text('CLEARANCE', w / 2, 58, 46, '#22282a', { max: w - 60 }); text('4.3 m', w / 2, 142, 116, '#22282a', { max: w - 60 }); });
  at('brake', (w, h) => { plate(w, h, '#1f5fae', '#f4f5f0'); text('SET BRAKE', w / 2, 66, 40, '#fff', { max: w - 50 }); text('ENGINE', w / 2, 122, 46, '#fff', { max: w - 50 }); text('OFF', w / 2, 174, 52, '#fff'); });
  at('muster', (w, h) => { plate(w, h, '#1f8a4d', '#f4f5f0'); g.fillStyle = '#fff'; for (const [x, s] of [[78, 1], [115, 1.15], [152, 1]]) { g.beginPath(); g.arc(x, 88, 13 * s, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - 14 * s, 106, 28 * s, 50 * s, 10); g.fill(); } text('MUSTER', w / 2, 188, 34, '#fff', { max: w - 50 }); });
  at('fire', (w, h) => { plate(w, h, '#c22a26', '#f4f5f0'); text('FIRE', w / 2, 66, 50, '#fff'); text('HOSE', w / 2, 118, 50, '#fff', { max: w - 40 }); });
  at('draft', (w, h) => { for (let i = 0; i < 5; i++) { text(String(28 - i * 2), 44, 24 + i * 46, 32, '#2a3438'); g.fillStyle = '#2a3438'; g.fillRect(4, 24 + i * 46, 14, 4); } });
  at('louvre', (w, h) => { g.fillStyle = '#2b3335'; g.fillRect(0, 0, w, h); for (let y = 8; y < h - 8; y += 22) { g.fillStyle = '#cfd5d1'; g.fillRect(8, y, w - 16, 9); g.fillStyle = '#8f9996'; g.fillRect(8, y + 9, w - 16, 4); } });
  at('slow', (w, h) => { plate(w, h, '#f0e7cc', '#0f6f73'); text('PLEASE TAKE', w / 2, 56, 54, '#0f6f73', { max: w - 60 }); text('YOUR TIME', w / 2, 116, 62, '#0f6f73', { max: w - 60 }); });
  at('streak', (w, h) => { const r = kit.rand(907); for (let i = 0; i < 46; i++) { const x = 12 + r() * (w - 24), l = h * (.25 + .7 * r()), t = 3 + 11 * r(), s = g.createLinearGradient(0, 0, 0, l), c = r() > .4 ? '134,72,36' : '92,84,70'; s.addColorStop(0, `rgba(${c},${.34 + .3 * r()})`); s.addColorStop(1, `rgba(${c},0)`); g.fillStyle = s; g.beginPath(); g.moveTo(x - t / 2, 0); g.lineTo(x + t / 2, 0); g.lineTo(x + t * .16, l); g.lineTo(x - t * .16, l); g.fill(); } });
}, { side: T.FrontSide, depthWrite: false });
const signs = flat(atlas, 'signs');
/** Put atlas picture k at centre c, reading along r (unit) with u (unit) up, w by h metres. */
const decal = (M, k, c, r, u, w, h, part) => {
  const [x, y, rw, rh] = R[k], X = x + (part ? part[0] * rw : 0), W = part ? (part[1] - part[0]) * rw : rw, v = new T.Vector3(), n = new T.Vector3(...r).cross(new T.Vector3(...u)).normalize();
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { v.set(...[0, 1, 2].map(i => c[i] + r[i] * a * w / 2 + u[i] * b * h / 2)).addScaledVector(n, .005).applyMatrix4(M); return [v.x, v.y, v.z]; }); n.transformDirection(M);
  signs.quad(p, [[X, y + rh], [X + W, y + rh], [X + W, y], [X, y]].map(([a, b]) => [a / AW, 1 - b / AH]), [n.x, n.y, n.z]);
};

const PX = 9.5, TILE = (LOA - 2 * PX) / 9, checker = kit.mat('checker'); // painted length of one end, and the strip repeated between ends
const worn = kit.sign(2048, 2048, (g, w, h) => {
  const r = kit.rand(4021); g.setTransform(w / PX, 0, 0, -h / 12, 0, h / 2);
  const line = (x0, x1, y, t, c) => { g.fillStyle = c; g.fillRect(x0, y - t / 2, x1 - x0, t); };
  // yellow: nosing at the berth end, and two guide lines the ramp kerbs point straight at
  g.fillStyle = 'rgba(240,190,38,.95)'; g.fillRect(0, -3.1, .34, 6.2); for (const y of [-1.95, 1.95]) line(.34, PX, y, .13, 'rgba(238,190,48,.9)');
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) { const x = r() * PX, y = (r() < .5 ? -1.95 : 1.95) + (r() - .5) * .16, s = .01 + .045 * r() * r(); g.fillStyle = `rgba(0,0,0,${.35 + .6 * r()})`; g.beginPath(); g.ellipse(x, y, s * 2.6, s, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 700; i++) { const tyre = r() < .6, y = tyre ? (r() < .5 ? -.87 : .87) + (r() - .5) * .6 : (r() - .5) * 6, s = .01 + .05 * r() * r(); g.fillStyle = `rgba(0,0,0,${.3 + .65 * r()})`; g.beginPath(); g.ellipse(r() * .4, y, s * 1.8, s, r() * 3, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  // rust creeping in from the edge, scuffed tyre lanes
  for (let i = 0; i < 260; i++) { const y = (r() - .5) * 8, x = r() * r() * 1.6, s = .05 + .22 * r(); g.fillStyle = `rgba(112,58,28,${.05 + .1 * r()})`; g.beginPath(); g.ellipse(x, y, s, s * (1 + r()), 0, 0, 7); g.fill(); }
  for (const y of [-.87, .87]) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(38,36,34,${.025 + .03 * r()})`; g.fillRect(0, y + (r() - .5) * .42 - .05, PX, .06 + .1 * r()); }
  // where the casters run: leaf 1 swings about the post, leaf 2 follows the knee
  const w1 = G.leaf / 1000;
  for (const k of [-1, 1]) for (const [arm, reach] of [[1, 1.3], [2, 1.33]]) for (let pass = 0; pass < 16; pass++) {
    const j = (r() - .5) * (pass < 5 ? .04 : .2); g.strokeStyle = pass % 3 ? `rgba(190,150,86,${.16 + .16 * r()})` : `rgba(92,52,30,${.2 + .15 * r()})`; g.lineWidth = pass < 5 ? .015 + .025 * r() : .008 + .05 * r() * r(); g.beginPath();
    const from = r() * .1, to = 1 - r() * .12; for (let i = 0; i <= 26; i++) { const a = lerp(from, to, i / 26) * 1.536, s = Math.sin(a), c = Math.cos(a), x = arm === 1 ? GX + (reach + j) * s : GX + (w1 - reach - j) * s, y = arm === 1 ? GH - (reach + j) * c : GH - (w1 + reach + j) * c; g[i ? 'lineTo' : 'moveTo'](x, k * y); } g.stroke();
  }
  // tie-down sockets, flush with the plate
  for (const y of [-2.75, -.02, 2.75]) for (const x of [4.75, 6.95, PX - .53]) { g.fillStyle = 'rgba(120,112,98,.9)'; g.beginPath(); g.arc(x, y, .105, 0, 7); g.fill(); g.fillStyle = 'rgba(28,26,24,.95)'; g.beginPath(); g.arc(x, y, .08, 0, 7); g.fill(); g.fillStyle = 'rgba(150,142,126,1)'; g.fillRect(x - .08, y - .014, .16, .028); g.fillRect(x - .014, y - .08, .028, .16); }
}, { depthWrite: false, roughness: 1, metalness: .15 });
for (const k of ['normalMap', 'roughnessMap']) if (checker[k]) { const t = worn[k] = checker[k].clone(); t.channel = 1; t.needsUpdate = true; } worn.normalScale.set(.75, .75);
const paint = flat(worn, 'deck.paint'), UPN = [0, 0, 1], PZ = .004;
// Centre lane loading bay, in the same rigid frame as the deck paint.
const bayMaterial=new T.MeshBasicMaterial({color:0x6cf8cf});
// Landing trim changes only the hull batches. Keep deck markings out of their draw ranges.
const bay=kit.group('deck.loading-bay',deck);
for(const k of [-1,1]){
 const side=new T.Mesh(new T.BoxGeometry(16,.12,.012),bayMaterial);
 side.position.set(23.5,k*1.54,.022);bay.add(side);
 for(const x of [15.5,31.5]){
  const cap=new T.Mesh(new T.BoxGeometry(.13,.94,.012),bayMaterial);
  cap.position.set(x,k*1.13,.022);bay.add(cap);
 }
}
const strip = (M, a, b, w0, w1, u0 = a) => { const v = new T.Vector3(), q = [[a, -w0, u0], [b, -w1, u0 + b - a], [b, w1, u0 + b - a], [a, w0, u0]]; paint.quad(q.map(([x, y]) => { v.set(x, y, PZ).applyMatrix4(M); return [v.x, v.y, v.z]; }), q.map(([, y, u]) => [u / PX, (y + 6) / 12]), UPN); };

/* ---------------------------------------------------------------- hull */
const CUT = 1.5, ST = [0, .35, .7, 1.1, CUT, 2, 3.1, 4.2, 5.6, 7, 12, LOA / 2], BOOT = -WET - .28, LV = [0, .4, BOOT, 1.95, G.depth / 1000];
const depth = x => table([[0, .34], [.7, .44], [2, .92], [4.2, 1.92], [6.5, G.depth / 1000], [99, G.depth / 1000]], x);
const ring = x => { const d = depth(x), w = beam(x), pull = table([[0, .05], [1.2, .55], [3, 1.25], [7, .5], [12, .3], [99, .3]], x); return LV.map(l => { const z = Math.min(l, d), t = z / d; return [x, w - pull * Math.pow(t, 2.2) - (l === LV[4] ? Math.min(.35, d * .2) : 0), -z]; }); };
const shell = (p, a, b, o = {}) => {
  const A = ring(a), D = ring(b);
  for (const k of [1, -1]) for (let j = 1; j < 5; j++) { const q = v => [v[0], k * v[1], v[2]], red = j > 2; p.face(q(A[j - 1]), q(D[j - 1]), q(D[j]), q(A[j]), red ? C.boot : K.shell, [-.2, k, -.3], red ? o : { shade: j === 2 ? [.86, .95] : [.95, 1], ...o }); }
  const m = (A[4][2] + D[4][2]) / 2; p.face([a, A[4][1], A[4][2]], [b, D[4][1], D[4][2]], [b, -D[4][1], D[4][2]], [a, -A[4][1], A[4][2]], m < -BOOT ? C.boot : K.shell, [0, 0, -1]);
  // rubbing strake just under the plate, out to the full moulded beam
  const out = x => { const e = .01, n = [-(beam(Math.min(7, x) + e) - beam(Math.max(0, Math.min(7, x) - e))) / (2 * e), 1], l = Math.hypot(...n), t = x < .01 ? .03 : .12; return [x + n[0] / l * t, beam(x) + n[1] / l * t]; }, E = out(a), F = out(b);
  for (const k of [1, -1]) { const u = [a, k * beam(a)], v = [b, k * beam(b)], e = [Math.max(0, E[0]), k * E[1]], f = [Math.max(0, F[0]), k * F[1]]; const z0 = -.09, z1 = -.33;
    p.face([...e, z0], [...f, z0], [...f, z1], [...e, z1], K.dark, [-.3, k, 0], { mat: 'matte' }); p.face([...u, z0 + .03], [...v, z0 + .03], [...f, z0], [...e, z0], K.grey, [0, 0, 1]); p.face([...u, z1 - .05], [...v, z1 - .05], [...f, z1], [...e, z1], K.dark, [0, 0, -1], { mat: 'matte' }); }
};
const plate = (p, a, b) => p.face([a, -beam(a), 0], [b, -beam(b), 0], [b, beam(b), 0], [a, beam(a), 0], C.deckTan, UPN, { mat: 'checker' });
const near = pen(same), far = pen(turn), n0 = {}, count = () => { const o = {}; for (const [k, l] of B.sets) o[k] = l.reduce((s, g) => s + g.attributes.position.count, 0); return o; };
const front = p => { const A = ring(0); for (let j = 1; j < 5; j++) p.face([0, A[j - 1][1], A[j - 1][2]], [0, -A[j - 1][1], A[j - 1][2]], [0, -A[j][1], A[j][2]], [0, A[j][1], A[j][2]], K.shell, [-1, 0, 0]); p.box([-.004, .05], [-2.6, 2.6], [-.08, -.002], C.rust, { mat: 'steel' }).box([-.008, .05], [-2.63, 2.63], [-.33, -.09], K.dark, { mat: 'matte' }); };
const wedge = p => { for (const k of [1, -1]) p.slab([[.26, k * 2.95], [.26, k * 4.28], [1.2, k * 4.28]], 'xy', [-.09, -.004], K.shell).slab([[.255, k * 2.95], [.255, k * 4.285], [1.2, k * 4.285]], 'xy', [-.33, -.09], K.dark, { mat: 'matte' }); }; // knee under the overhanging corner of each wing housing
// Near end first, up to the declared 1.5 m cut, so a run without that landing can leave it out by draw range.
front(near); wedge(near); for (let i = 1; ST[i] <= CUT; i++) { shell(near, ST[i - 1], ST[i]); plate(near, ST[i - 1], ST[i]); strip(same, ST[i - 1], ST[i], beam(ST[i - 1]), beam(ST[i])); }
Object.assign(n0, count()); const paint0 = paint.count;
for (let i = 1; i < ST.length; i++) { if (ST[i] > CUT) { shell(near, ST[i - 1], ST[i]); plate(near, ST[i - 1], ST[i]); } shell(far, ST[i - 1], ST[i]); plate(far, ST[i - 1], ST[i]); }
front(far); wedge(far);
{ const s = ST.filter(x => x < PX).concat(PX); for (let i = 1; i < s.length; i++) { if (s[i] > CUT) strip(same, s[i - 1], s[i], beam(s[i - 1]), beam(s[i])); strip(turn, s[i - 1], s[i], beam(s[i - 1]), beam(s[i])); } for (let i = 0; i < 9; i++) strip(same, PX + i * TILE, PX + (i + 1) * TILE, 3.6, 3.6, PX - TILE); }

/* ---------------------------------------------------------------- both ends: housings, bulwarks, swept wings */
const cap = (k, a, b) => k > 0 ? [a, b] : [-b, -a];
const wing = [[2.2, 2.75], [1.78, 2.75], [1.55, 2.7], [1.3, 2.55], [1.1, 2.3], [.95, 1.95], [.8, 1.62], [.58, 1.36], [.3, 1.2], [0, 1.13], [0, 1], [2.2, 1]];
for (const p of [near, far]) for (const k of [1, -1]) {
  const Y = (a, b) => cap(k, a, b), east = p === near ? k > 0 : k < 0, M = p.M;
  // wing housing, faces at x .25 to 2.3 and |y| 2.85 to 4.3, 1.15 high
  p.box([.3, 2.25], Y(2.9, 4.25), [0, 1.1], K.shell, { shade: [.72, 1] });
  for (const x of [.25, 1.24, 2.2]) for (const y of [2.85, 4.2]) p.box([x, x + .1], Y(y, y + .1), [0, 1.1], K.white, { shade: [.7, 1] });
  p.box([.25, 2.3], Y(2.85, 4.3), [0, .09], K.grey, { shade: [.7, 1] }).box([.25, 2.3], Y(2.85, 4.3), [1.07, 1.15], K.line);
  for (const z of [.34, .72]) p.box([.36, 2.19], Y(2.85, 2.95), [z, z + .15], K.dark, { mat: 'matte' });
  decal(M, 'hazard', [.295, k * 3.575, .92], [0, -1, 0], [0, 0, 1], 1.24, .17, [0, .5]); decal(M, 'hazard', [2.255, k * 3.62, .92], [0, 1, 0], [0, 0, 1], 1.1, .17, [0, .5]);
  p.box([2.245, 2.27], Y(3.3, 3.95), [.2, .78], K.white, { shade: [.8, 1] }); p.box([2.27, 2.295], Y(3.82, 3.87), [.44, .56], K.dark, { mat: 'matte' });
  // side bulwark, one frame per physics wall: 160 thick, plate outboard, stiffeners filling the rest
  for (let i = 2; i < END.length; i++) {
    const a = [END[i - 1][0], k * END[i - 1][1]], b = [END[i][0], k * END[i][1]], d = Math.atan2(b[1] - a[1], b[0] - a[0]), full = Math.hypot(b[0] - a[0], b[1] - a[1]), n = i === END.length - 1 ? 2.12 : full, n1 = i === 2 ? full * .35 : 0; // the first wall starts inside the housing
    const W = pen(M.clone().multiply(new T.Matrix4().makeRotationZ(d).setPosition(a[0], a[1], 0))), s = (u, v) => cap(-k, u, v);
    W.box([n1, n], s(0, .03), [0, 1.1], K.white, { shade: [.78, 1] }).box([n1 - .01, n], s(0, .16), [1.09, 1.15], K.trim).box([n1, n], s(.02, .16), [0, .07], K.grey, { shade: [.7, 1] });
    const m = Math.max(2, Math.round(n / .62)); for (let j = 0; j <= m; j++) { const x = clamp(j / m * n, .03, n - .03); if (x < n1) continue; W.slab([[0, .05], [.14, .05], [.1, .35], [.1, .85], [.14, 1.1], [0, 1.1]].map(([u, v]) => [-k * (u + .015), v]), 'yz', [x - .015, x + .015], K.white, { shade: [.72, .98] }); }
    for (let j = n1 ? 2 : 0; j < m; j += 2) W.box([(j + .25) / m * n, (j + .75) / m * n], s(-.004, .034), [.1, .2], K.dark, { mat: 'matte' });
    if (i === END.length - 1) { W.slab(wing, 'xz', s(0, .05), K.white, { shade: [.9, 1] }); const yo = k * .02, yi = -k * .17, up = .012, dn = -.055; // teal flange along the sweep
      for (let j = 1; j < 10; j++) { const [x0, z0] = wing[j], [x1, z1] = wing[j - 1]; W.face([x0, yo, z0 + up], [x1, yo, z1 + up], [x1, yi, z1 + up], [x0, yi, z0 + up], K.trim, [-.5, 0, 1]).face([x0, yi, z0 + dn], [x1, yi, z1 + dn], [x1, yo, z1 + dn], [x0, yo, z0 + dn], K.trimDark, [.5, 0, -1]); for (const [y, d] of [[yo, k], [yi, -k]]) W.face([x0, y, z0 + up], [x1, y, z1 + up], [x1, y, z1 + dn], [x0, y, z0 + dn], K.trim, [0, d, 0]); } }
    if (i === 3) decal(W.M, 'name', [full * .52, 0, .62], [-k, 0, 0], [0, 0, 1], 1.75, .75);
    if (i > 2) decal(W.M, 'streak', [n / 2, k * .002, .55], [-k, 0, 0], [0, 0, 1], n * .95, .9, i === 3 ? [0, .4] : [.5, .9]);
    p.rod([b[0], b[1] - k * .085, 0], [b[0], b[1] - k * .085, 1.148], .078, K.white, { shade: [.75, 1], sides: 10 });
  }
  // casing end: corner posts at the physics face, a door and signs in the recess
  const x = CAS[0]; p.box([x, x + .16], Y(LANE, LANE + .16), [0, 2.55], K.line, { shade: [.75, 1] }).box([x, x + .16], Y(5.74, 5.9), [0, 2.55], K.white, { shade: [.75, 1] }).box([x, x + .16], Y(LANE, 5.9), [2.55, 2.68], K.trim).box([x + .02, x + .16], Y(LANE + .16, 5.74), [0, .12], K.grey);
  decal(M, 'hazard', [x, k * (LANE + .08), 1.28], [0, 0, 1], [0, 1, 0], 2.4, .15, [0, 1]);
  p.box([x + .05, x + .12], Y(4.46, 5.34), [.1, 2.12], K.white).box([x + .03, x + .12], Y(4.54, 5.26), [.18, 2.04], K.trim, { shade: [.8, 1] });
  p.rod([x + .012, k * 4.9, 1.56], [x + .06, k * 4.9, 1.56], .17, K.silver, { mat: 'steel', sides: 14 }).rod([x + .008, k * 4.9, 1.56], [x + .02, k * 4.9, 1.56], .125, K.glass, { mat: 'glass', sides: 14 }).box([x + .005, x + .03], Y(4.62, 4.66), [.95, 1.2], K.silver, { mat: 'steel' });
  if (east) { p.ring([x + .06, k * 4.05, 1.95], .28, 'x'); decal(M, 'muster', [x + .1, k * 4.05, 1.3], [0, -1, 0], [0, 0, 1], .5, .5); p.box([x + .01, x + .1], Y(3.76, 4.34), [.3, .95], C.red, { mat: 'paint' }); decal(M, 'fire', [x + .008, k * 4.05, .63], [0, -1, 0], [0, 0, 1], .4, .4); }
  else { decal(M, 'brake', [x + .1, k * 4.05, 1.75], [0, -1, 0], [0, 0, 1], .72, .55); p.box([x + .02, x + .1], Y(3.8, 4.3), [.5, 1.2], K.grey, { shade: [.8, 1] }); }
  p.box([x + .02, x + .1], Y(4.72, 5.08), [2.26, 2.42], K.dark, { mat: 'matte' }).box([x + .005, x + .025], Y(4.76, 5.04), [2.29, 2.39], 0xfff0c8, { mat: 'glow' });
  // gate posts
  p.rod([GX, k * GH, 0], [GX, k * GH, 1.36], .036, K.silver, { mat: 'steel' }).rod([GX, k * GH, 1.36], [GX, k * GH, 1.4], .055, K.line);
  if (!east || p === far) { // mooring bitts on the other housings
    for (const v of [.85, 1.45]) p.rod([v, k * 3.55, 1.15], [v, k * 3.55, 1.62], .1, K.trimDark, { sides: 12 }).rod([v, k * 3.55, 1.62], [v, k * 3.55, 1.67], .135, K.trimDark, { sides: 12 });
    for (let j = 0; j < 4; j++) p.pipe([[.72, k * 3.55, 1.24 + j * .07], [.85, k * 3.41, 1.25 + j * .07], [1.45, k * 3.69, 1.27 + j * .07], [1.6, k * 3.55, 1.28 + j * .07], [1.45, k * 3.41, 1.28 + j * .07], [.85, k * 3.69, 1.26 + j * .07], [.72, k * 3.55, 1.26 + j * .07]], .034, 0xe9dfc2, { mat: 'matte', sides: 5, sharp: true });
    p.rail([[.36, k * 4.2, 1.15], [2.2, k * 4.2, 1.15], [2.2, k * 3, 1.15]], .8, K.line);
  }
}

/* deckhand's perch, on top of the east housing only */
near.box([.29, 2.26], [2.9, 4.26], [1.15, 1.2], K.grey, { mat: 'steel' });
near.rail([[1.55, 2.93, 1.2], [.33, 2.93, 1.2], [.33, 4.22, 1.2], [2.22, 4.22, 1.2], [2.22, 2.93, 1.2]], .95, K.line, { step: .95, r: .026 });
near.pipe([[2.285, 3.72, 0.1], [2.285, 3.72, 2.05]], .02, K.line, { sharp: true }).pipe([[2.285, 4.1, .1], [2.285, 4.1, 2.05]], .02, K.line, { sharp: true }); for (let z = .25; z < 1.2; z += .27) near.rod([2.285, 3.72, z], [2.285, 4.1, z], .015, K.line, { sides: 5 });

/* wheel chocks, stowed behind the gate where no truck fits */
for (const [x, y, a] of [[2.62, 3.42, .22], [2.92, 3.98, -.5]]) {
  const m = new T.Matrix4().makeRotationZ(a).setPosition(x, y, 0), q = pen(m);
  q.slab([[-.2, 0], [.2, 0], [.2, .1], [.13, .2], [.03, .27], [-.09, .3], [-.2, .3]], 'xz', [-.14, .14], C.orange, { mat: 'paint', shade: [.75, 1.1] });
  for (let j = 0; j < 4; j++) q.box([-.206, -.198], [-.12 + j * .068, -.08 + j * .068], [.06, .24], 0x8a4a1c, { mat: 'paint' });
  q.slab([[-.215, 0], [-.205, 0], [-.205, .305], [-.09, .305], [.035, .275], [.135, .205], [.205, .105], [.205, 0], [.215, 0], [.215, .112], [.142, .216], [.04, .288], [-.09, .318], [-.215, .318]], 'xz', [-.045, .045], 0xb7d99a, { mat: 'matte' });
  q.pipe([[-.1, 0, .31], [-.05, .02, .4], [.05, .03, .4], [.08, 0, .27]], .016, 0xb7d99a, { mat: 'matte', sides: 5 });
}

/* ---------------------------------------------------------------- casings */
const BAY = (CAS[1] - CAS[0]) / 12, plan = { 1: 'vent door ring glass glass door glass glass hose door ring vent'.split(' '), '-1': 'vent hose door slow glass door glass glass ring door vent hose'.split(' ') };
for (const k of [1, -1]) {
  const p = near, Y = (a, b) => cap(k, a, b), x0 = CAS[0], x1 = CAS[1], IN = LANE + .1, read = [k > 0 ? 1 : -1, 0, 0], out = [k > 0 ? -1 : 1, 0, 0], U = [0, 0, 1];
  p.box([x0 + .1, x1 - .1], Y(IN, 5.9), [0, 2.74], K.white, { shade: [.86, 1] }).box([x0, x1], Y(LANE, 5.9), [2.68, 2.75], K.trim).box([x0 + .2, x1 - .2], Y(LANE + .2, 5.75), [2.75, 2.765], K.deckGrey, { mat: 'checker' });
  p.box([x0 + .1, x1 - .1], Y(IN - .012, IN), [.09, 1.02], K.trim, { shade: [.72, 1] }).box([x0 + .1, x1 - .1], Y(LANE, IN), [0, .09], K.dark, { mat: 'matte' });
  p.pipe([[x0 + .3, k * (LANE + .06), 2.6], [x1 - .3, k * (LANE + .06), 2.6]], .035, C.red, { sharp: true }).pipe([[x0 + .3, k * (LANE + .07), 2.5], [x1 - .3, k * (LANE + .07), 2.5]], .022, K.grey, { sharp: true });
  for (let i = 0; i <= 12; i++) { const x = clamp(x0 + i * BAY, x0 + .16, x1 - .16); if (i && i < 12) p.box([x - .045, x + .045], Y(LANE, IN), [0, 2.68], K.white, { shade: [.7, 1] }); }
  plan[k].forEach((what, i) => {
    const a = x0 + i * BAY + .05, b = a + BAY - .1, m = (a + b) / 2, door = what === 'door', gaps = door ? [[a, m - .55], [m + .55, b]] : [[a, b]];
    for (const [u, v] of gaps) p.box([u, v], Y(LANE, IN), [.4, .54], K.line, { shade: [.85, 1] }).box([u, v], Y(LANE, IN), [1.02, 1.12], K.silver, { mat: 'steel' });
    if (door) {
      p.box([m - .52, m + .52], Y(LANE + .04, IN), [.09, 2.2], K.white, { shade: [.8, 1] }).box([m - .42, m + .42], Y(LANE + .02, IN), [.2, 2.1], K.line, { shade: [.82, 1] }).box([m - .5, m + .5], Y(LANE, IN), [.09, .19], K.line);
      p.rod([m, k * (LANE + .005), 1.58], [m, k * (LANE + .05), 1.58], .18, K.silver, { mat: 'steel', sides: 14 }).rod([m, k * (LANE + .001), 1.58], [m, k * (LANE + .02), 1.58], .13, K.glass, { mat: 'glass', sides: 14 }).box([m + .3, m + .34], Y(LANE, LANE + .03), [.95, 1.22], K.dark, { mat: 'matte' });
      // Heavy jambs, hinges and a return grip on the deck side.
      for(const side of [-1,1]){
        const u=m+side*.49;
        p.box([u-.035,u+.035],Y(LANE,IN),[.16,2.23],K.trim);
      }
      p.box([m-.52,m+.52],Y(LANE,IN),[2.15,2.24],K.trim);
      for(const z of [.39,1.84])p.box([m-.461,m-.366],Y(LANE,LANE+.04),[z,z+.094],K.silver,{mat:'steel'});
      p.box([m+.16,m+.34],Y(LANE-.011,LANE+.011),[1.06,1.102],K.silver,{mat:'steel'});
    } else if (what === 'glass') {
      p.box([m-1.02,m+1.02],Y(LANE+.084,IN),[1.3,2.2],K.dark);
      for(const u of [m-.998,m,m+.998])p.box([u-.037,u+.037],Y(LANE,IN),[1.3,2.2],K.silver,{mat:'steel'});
      for(const z of [1.3,2.137])p.box([m-1.03,m+1.03],Y(LANE,IN),[z,z+.063],K.silver,{mat:'steel'});
      for(const u of [m-.50,m+.50]){
        p.box([u-.436,u+.436],Y(LANE+.073,IN),[1.387,2.111],0x336276);
        p.box([u-.436,u+.436],Y(LANE+.07,IN),[1.714,2.111],0x71aabb);
        p.box([u-.436,u+.436],Y(LANE+.05,IN),[1.913,1.945],K.trimDark);
        p.box([u-.365,u-.301],Y(LANE+.067,IN),[1.466,2.09],0xc5e3e0);
        p.box([u-.246,u-.223],Y(LANE+.067,IN),[1.717,2.09],K.white);
      }
    }
    else if (what === 'ring') { p.ring([m, k * (LANE + .06), 1.72], .3, 'y'); decal(same, 'deck2', [m, k * (IN - .013), .77], read, U, 1.35, .46); }
    else if (what === 'hose') { p.box([m - .4, m + .4], Y(LANE + .01, IN), [1.2, 2.0], C.red, { mat: 'paint' }).box([m - .33, m + .33], Y(LANE + .005, IN), [1.27, 1.93], 0xc9342f, { mat: 'paint' }); decal(same, 'fire', [m, k * (LANE + .006), 1.6], read, U, .46, .46); }
    else if (what === 'slow') decal(same, 'slow', [m, k * IN, 1.72], read, U, 2.1, .65);
    else decal(same, 'louvre', [m, k * IN, 1.7], read, U, 1.3, .95);
    if (i % 2) p.box([a + .03, a + .27], Y(LANE + .02, IN), [2.24, 2.4], K.dark, { mat: 'matte' }).box([a + .06, a + .24], Y(LANE + .005, LANE + .03), [2.27, 2.37], 0xfff0c8, { mat: 'glow' });
  });
  decal(same, 'deck2', [CAS[0] + BAY * .5, k * (LANE + .083), .77], read, U, 1.35, .46);
  // outside: ports, openings, stripe, name, rust
  const O = 5.9, ox = (a, b) => Y(a, b);
  p.box([x0 + .02, x1 - .02], ox(O, O + .02), [2.3, 2.56], K.trim).box([x0 + .02, x1 - .02], ox(O, O + .02), [2.2, 2.25], K.line).box([x0, x1], ox(O - .01, O + .05), [0, .07], K.grey, { shade: [.8, 1] });
  for (const x of [8.1, 9.7, 11.3, 15.6, 32.2, 33.8, 37.6, 39.2]) p.rod([x, k * (O - .01), 1.5], [x, k * (O + .035), 1.5], .24, K.silver, { mat: 'steel', sides: 14 }).rod([x, k * O, 1.5], [x, k * (O + .045), 1.5], .18, K.glass, { mat: 'glass', sides: 14 });
  for (const x of [17.6, 29.2]) p.slab(round(x - 1.1, x + 1.1, .85, 1.95, .2), 'xz', ox(O - .01, O + .025), K.silver, { mat: 'steel' }).slab(round(x - 1.02, x + 1.02, .93, 1.87, .15), 'xz', ox(O, O + .04), K.glass, { mat: 'glass' });
  for (const x of [13.4, 35.6]) p.box([x - .48, x + .48], ox(O, O + .03), [.12, 2.1], K.white, { shade: [.8, 1] }).box([x - .4, x + .4], ox(O, O + .05), [.2, 2.02], K.trim, { shade: [.8, 1] }).rod([x, k * O, 1.52], [x, k * (O + .065), 1.52], .13, K.glass, { mat: 'glass', sides: 12 });
  decal(same, 'big', [23.6, k * (O + .002), 1.2], out, U, 7.6, 1.55); for (const x of [10, 21, 27, 37]) decal(same, 'streak', [x, k * (O + .001), 1.55], out, U, 6.2, 1.2, x % 2 ? [.45, 1] : [0, .55]);
  for (const x of [9, 16, 23, 30, 37]) decal(same, 'streak', [x, k * (beam(x) - .002), -.62], out, U, 7, .55, x % 2 ? [.3, .8] : [0, .5]);
  // boat deck: rails, rafts, vents
  for (const [a, b] of [[6.5, 17.2], [30.4, 41.05]]) for (const y of [LANE + .1, 5.8]) p.rail([[a, k * y, 2.75], [b, k * y, 2.75]], 1.02, K.white, { step: 1.55 }); p.rail([[6.5, k * (LANE + .1), 2.75], [6.5, k * 5.8, 2.75]], 1.02, K.white).rail([[41.05, k * (LANE + .1), 2.75], [41.05, k * 5.8, 2.75]], 1.02, K.white);
  for (const x of k > 0 ? [9.4, 11.2, 13] : [34.6, 36.4, 38.2]) { p.rod([x - .62, k * 5.1, 3.2], [x + .62, k * 5.1, 3.2], .33, K.white, { mat: 'paint', sides: 12 }); for (const u of [-.4, 0, .4]) p.rod([x + u - .03, k * 5.1, 3.2], [x + u + .03, k * 5.1, 3.2], .345, u ? K.dark : K.orange, { mat: 'matte', sides: 12 }); for (const u of [-.4, .4]) p.box([x + u - .05, x + u + .05], Y(4.8, 5.4), [2.76, 2.98], K.grey); }
  for (const x of k > 0 ? [15.4, 36.6, 39] : [8, 10.3, 38.5]) p.rod([x, k * 4.4, 2.75], [x, k * 4.4, 3.35], .14, K.white, { sides: 10 }).rod([x, k * 4.4, 3.35], [x, k * 4.4, 3.5], .3, K.white, { r2: .18, sides: 10 });
  for (const x of k > 0 ? [31.45] : [15.9]) p.box([x - .8, x + .8], Y(3.95, 4.5), [2.76, 3.3], K.white, { shade: [.85, 1] }).box([x - .83, x + .83], Y(3.92, 4.53), [3.3, 3.36], K.orange);
}
function round(x0, x1, z0, z1, r) { const q = []; for (const [x, z, a] of [[x1 - r, z0 + r, -1.571], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1.571], [x0 + r, z0 + r, 3.142]]) for (let i = 0; i < 4; i++) q.push([x + r * Math.cos(a + i * .5236), z + r * Math.sin(a + i * .5236)]); return q; }

/* ---------------------------------------------------------------- bridge over the lane, wheelhouse, mast */
{
  const p = near, mid = (BR[0] + BR[1]) / 2, [bx0, bx1, bz] = BR, U = [0, 0, 1];
  // underside is a grid of beams whose bottoms are the declared 4.3 m; the plate sits 100 mm higher
  p.box([bx0, bx1], [-HALF, HALF], [bz + .1, bz + .3], K.white, { shade: [.8, 1] }); for (let i = 0; i <= 8; i++) { const x = clamp(lerp(bx0, bx1, i / 8), bx0 + .1, bx1 - .1), t = i % 8 ? .05 : .1; p.box([x - t, x + t], [-HALF, HALF], [bz, bz + .1], K.white); }
  for (const y of [-2.2, 0, 2.2]) p.box([bx0 + .2, bx1 - .2], [y - .05, y + .05], [bz + .02, bz + .1], K.white); for (const i of [1, 4, 6]) for (const y of [-1.1, 1.1]) { const x = lerp(bx0, bx1, (i + .5) / 8); p.box([x - .12, x + .12], [y - .6, y + .6], [bz + .03, bz + .1], K.grey).box([x - .08, x + .08], [y - .55, y + .55], [bz + .02, bz + .035], 0xfff0c8, { mat: 'glow' }); }
  p.box([bx0 - .02, bx1 + .02], [-HALF - .01, HALF + .01], [bz + .2, bz + .3], K.trim).box([bx0 + .1, bx1 - .1], [-HALF + .1, HALF - .1], [bz + .3, bz + .312], K.deckGrey, { mat: 'checker' });
  for (const [x, r] of [[bx0, -1], [bx1, 1]]) { decal(same, 'hazard', [x, 0, bz + .1], [0, r, 0], U, 7, .19); decal(same, 'clear', [x + r * .02, 0, bz + .62], [0, r, 0], U, 1.7, .9); p.box(r < 0 ? [x - .015, x + .03] : [x - .03, x + .015], [-.88, .88], [bz + .15, bz + 1.1], K.dark, { mat: 'matte' }); }
  for (const k of [1, -1]) {
    const Y = (a, b) => cap(k, a, b);
    p.slab([[bx0 - 2.2, 2.75], [bx1 + 2.2, 2.75], [bx1, bz + .01], [bx0, bz + .01]], 'xz', Y(LANE + .06, 5.9), K.white, { shade: [.88, 1] });
    for (const x of [mid - 1.7, mid + 1.7]) for (const y of [[5.89, 5.93], [LANE + .02, LANE + .07]]) p.slab(round(x - 1.5, x + 1.5, 3.0, 4.05, .25), 'xz', Y(...y), K.silver, { mat: 'steel' }).slab(round(x - 1.4, x + 1.4, 3.1, 3.95, .2), 'xz', Y(y[0] > 5 ? 5.9 : LANE + .008, y[0] > 5 ? 5.945 : LANE + .07), K.glass, { mat: 'glass' });
    for (const x of [bx0 + .3, bx1 - .9]) p.box([x, x + .6], Y(LANE + .01, LANE + .06), [4.12, 4.24], 0xfff0c8, { mat: 'glow' });
    for (const [a, b] of [[bx0 - 2.1, bx0], [bx1 + 2.1, bx1]]) for (const y of [LANE + .1, 5.8]) p.rail([[a, k * y, 2.82], [b, k * y, bz + .3]], 1, K.white, { step: 1.2 });
    p.rail([[bx0 + .06, k * .95, bz + .3], [bx0 + .06, k * (HALF - .07), bz + .3], [bx1 - .06, k * (HALF - .07), bz + .3], [bx1 - .06, k * .95, bz + .3]], 1.05, K.white, { step: 1.35 });
    p.ring([bx0 + .02, k * 4.2, bz + .85], .28, 'x').ring([bx1 - .02, k * 4.2, bz + .85], .28, 'x').ring([mid, k * (HALF - .03), bz + .85], .28, 'y');
  }
  // wheelhouse: straight sides, windows raked outward, heavy brow
  const hx = 2.9, hy = 2.75, z0 = bz + .3, z1 = z0 + 1, z2 = z1 + 1.25, k0 = .1, k1 = .42;
  p.box([mid - hx, mid + hx], [-hy, hy], [z0, z1], K.white, { shade: [.86, 1] }).box([mid - hx - .02, mid + hx + .02], [-hy - .02, hy + .02], [z1 - .3, z1 - .1], K.trim);
  const lo = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]], at = (i, j, z, grow) => { const a = lo[i], b = lo[(i + 1) % 4], u = [lerp(a[0], b[0], j), lerp(a[1], b[1], j)], s = 1; return [mid + u[0] + Math.sign(u[0]) * (Math.abs(u[0]) > hx - .01 ? grow : grow * Math.abs(u[0]) / hx), u[1] + Math.sign(u[1]) * (Math.abs(u[1]) > hy - .01 ? grow : grow * Math.abs(u[1]) / hy), z]; };
  p.box([mid - hx - .06, mid + hx + .06], [-hy - .06, hy + .06], [z1 - .02, z1 + .06], K.white);
  for (let i = 0; i < 4; i++) {
    const n = i % 2 ? 5 : 4, dir = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]][i];
    p.face(at(i, 0, z1, 0), at(i, 1, z1, 0), at(i, 1, z2, k1 - k0), at(i, 0, z2, k1 - k0), K.glass, dir, { mat: 'glass' });
    for (let j = 0; j <= n; j++) p.rod(at(i, j / n, z1, .02), at(i, j / n, z2, k1 - k0 + .02), j % n ? .05 : .085, K.white, { sides: 6 });
    p.rod(at(i, 0, z1 + .06, .03), at(i, 1, z1 + .06, .03), .055, K.white, { sides: 6 });
  }
  const e = k1 + .16; p.box([mid - hx - e, mid + hx + e], [-hy - e, hy + e], [z2 - .06, z2 + .2], K.white).box([mid - hx - e - .02, mid + hx + e + .02], [-hy - e - .02, hy + e + .02], [z2 + .04, z2 + .16], K.trim).box([mid - hx, mid + hx], [-hy, hy], [z2 + .2, z2 + .24], K.deckGrey);
  const zr = z2 + .2; p.rail([[mid - 2.6, -2.5, zr], [mid + 2.6, -2.5, zr], [mid + 2.6, 2.5, zr], [mid - 2.6, 2.5, zr], [mid - 2.6, -2.5, zr]], .85, K.white, { step: 1.3 });
  for (const [r, y] of [[-1, 1.5], [-1, -1.5], [1, 1.5], [1, -1.5]]) p.rod([mid + r * 3.1, y, zr], [mid + r * 3.1, y, zr + .22], .04, K.dark, { mat: 'matte' }).rod([mid + r * 3.02, y, zr + .3], [mid + r * 3.3, y, zr + .3], .16, K.dark, { mat: 'matte', sides: 12 }).rod([mid + r * 3.29, y, zr + .3], [mid + r * 3.31, y, zr + .3], .135, 0xfff4d2, { mat: 'glow', sides: 12 });
  for (const r of [-1, 1]) for (const [y, l] of [[.28, .85], [-.05, .65]]) p.rod([mid + r * 1.7, y, zr + .22], [mid + r * (1.9 + l), y, zr + .22], .035, C.amber, { mat: 'paint', r2: .13, sides: 10 }).rod([mid + r * 1.7, y, zr], [mid + r * 1.7, y, zr + .3], .05, K.grey);
  // mast
  const mz = zr + 5.6, leg = (sx, sy, z) => { const k = 1 - .74 * (z - zr) / (mz - zr); return [mid + sx * .85 * k, sy * .5 * k, z]; };
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.rod(leg(sx, sy, zr), leg(sx, sy, mz), .055, K.white);
  for (let j = 0; j < 7; j++) { const a = lerp(zr, mz, j / 7), b = lerp(zr, mz, (j + 1) / 7); for (const s of [-1, 1]) { p.rod(leg(-1, s, b), leg(1, s, b), .025, K.white, { sides: 5 }).rod(leg(s, -1, b), leg(s, 1, b), .025, K.white, { sides: 5 }); p.rod(leg(j % 2 ? -1 : 1, s, a), leg(j % 2 ? 1 : -1, s, b), .022, K.white, { sides: 5 }); } }
  p.box([mid - .3, mid + .3], [-.22, .22], [mz - .02, mz + .05], K.white).rod([mid, 0, mz], [mid, 0, mz + 1.5], .05, K.white).box([mid - .06, mid + .06], [-1.9, 1.9], [mz - .5, mz - .4], K.white);
  for (const [z, c] of [[mz + .3, 0xfff6de], [mz + .75, 0xff4a3a], [mz + 1.2, 0xfff6de]]) p.rod([mid, 0, z - .09], [mid, 0, z + .09], .085, c, { mat: 'glow', sides: 10 }).rod([mid, 0, z + .09], [mid, 0, z + .13], .11, K.dark, { mat: 'matte', sides: 10 }).rod([mid, 0, z - .13], [mid, 0, z - .09], .11, K.dark, { mat: 'matte', sides: 10 });
  for (const s of [-1, 1]) p.rod([mid, s * 1.85, mz - .45], [mid, s * 2.4, zr + .1], .008, K.dark, { mat: 'matte', sides: 4 }).rod([mid, s * 1.75, mz - .4], [mid, s * 1.75, mz + .65], .018, K.silver, { sides: 5 });
  p.box([mid - 1.75, mid - .5], [-.4, .4], [zr + 2.15, zr + 2.22], K.white).rod([mid - 1.6, 0, zr + 2.15], [mid - .75, 0, zr + 1.4], .04, K.white).rod([mid - 1.25, 0, zr + 2.2], [mid - 1.25, 0, zr + 2.55], .16, K.white, { sides: 12 });
  p.box([mid + .45, mid + 1.6], [-.4, .4], [zr + 3.1, zr + 3.17], K.white).rod([mid + 1.5, 0, zr + 3.1], [mid + .6, 0, zr + 2.4], .04, K.white).rod([mid + 1.15, 0, zr + 3.17], [mid + 1.15, 0, zr + 3.4], .1, K.white).ball([mid + 1.15, 0, zr + 3.62], .34, K.white, { sides: 14, mat: 'paint' });
  // house flag, from the yard
  p.slab([[mid - .02, mz - 1.5], [mid - .02, mz - .7], [mid + 1.15, mz - .98], [mid + .85, mz - 1.12], [mid + 1.15, mz - 1.28]], 'xz', [1.36, 1.38], C.yellow, { mat: 'matte' }).slab([[mid - .02, mz - 1.22], [mid - .02, mz - .98], [mid + .9, mz - 1.05], [mid + .86, mz - 1.16]], 'xz', [1.35, 1.39], K.trim, { mat: 'matte' }).rod([mid, 1.37, mz - .45], [mid, 1.37, mz - 1.6], .01, K.dark, { mat: 'matte', sides: 4 });
}
/* twin stacks and two tall lamp posts, one pair turned end for end */
for (const p of [near, far]) {
  const y = 4.9, x = 33.6; p.box([x + .7, x + 2.1], [y - .45, y + .45], [2.75, 3.75], K.white, { shade: [.86, 1] }).box([x + .7, x + 2.14], [y - .49, y + .49], [3.75, 3.81], K.grey).slab([[x - .75, 2.75], [x + .75, 2.75], [x + .55, 5.6], [x - .62, 5.6]], 'xz', [y - .5, y + .5], K.white, { shade: [.86, 1] }).slab([[x - .72, 4.55], [x + .67, 4.55], [x + .62, 5.15], [x - .69, 5.15]], 'xz', [y - .515, y + .515], K.trim).box([x - .66, x + .59], [y - .54, y + .54], [5.58, 5.72], K.dark, { mat: 'matte' });
  for (const u of [-.3, .2]) p.pipe([[x + u, y, 5.6], [x + u, y, 6.05], [x + u + .22, y, 6.25]], .11, 0x35393a, { mat: 'matte', sides: 10 });
  const lx = CAS[0] + .55, ly = 5.45; p.box([lx - .16, lx + .16], [ly - .16, ly + .16], [2.75, 2.8], K.grey).rod([lx, ly, 2.78], [lx - .12, ly, 8.7], .085, K.white, { r2: .05, sides: 10 }).pipe([[lx - .12, ly, 8.7], [lx - .3, ly - .12, 8.95], [lx - .85, ly - .5, 9.02]], .04, K.white, { sides: 8 });
  p.box([lx - 1.2, lx - .72], [ly - .66, ly - .4], [8.95, 9.08], K.grey).box([lx - 1.16, lx - .76], [ly - .63, ly - .43], [8.935, 8.96], 0xfff4d8, { mat: 'glow' }); for (const z of [7.5, 7.15]) p.box([lx - .3, lx - .16], [ly - .13, ly + .13], [z, z + .22], K.dark, { mat: 'matte' }).box([lx - .315, lx - .295], [ly - .1, ly + .1], [z + .03, z + .19], 0xfff4d8, { mat: 'glow' });
}

/* ---------------------------------------------------------------- gates */
/** One leaf, drawn inside its physics box. side shifts the 40 mm frame so folded leaves lie side by side. */
const leaf = (p, w, side, latch) => {
  const y = side > 0 ? [-.01, .03] : [-.03, .01], c = 0x565d5c, L = w - .02, a = .045, t = .055, o = { mat: 'paint' }, m = (a + L) / 2, my = (y[0] + y[1]) / 2;
  p.box([a, L], y, [1.225, 1.29], c, o).box([a, L], y, [.09, .165], c, o).box([a, a + t], y, [.165, 1.225], c, o).box([L - t, L], y, [.165, 1.225], c, o).box([m - .025, m + .025], y, [.165, 1.225], c, o);
  p.face([a + t, my, .16], [L - t, my, .16], [L - t, my, 1.23], [a + t, my, 1.23], 0x59605f, [0, 1, 0], { mat: 'mesh' });
  for (const z of [.3, 1.08]) p.box([-.03, a + .1], [my - .028, my + .028], [z, z + .07], 0x687070, o); // hinge straps back to the pin
  const cx = L - .16; p.box([cx - .035, cx + .035], [my - .03, my + .03], [.062, .1], 0x687070, o).rod([cx + .012, my - .02, .04], [cx + .012, my + .02, .04], .04, K.white, { sides: 10 });
  p.box([L - .17, L - .1], y[0] < -.02 ? [-.036, -.028] : [.028, .036], [.93, 1.2], 0x596160, o);
  p.rod([L - .135, side * .036, .13], [L - .135, side * .036, 1.24], .009, K.silver, { sides: 5 }); if (latch) p.pipe([[L - .1, side * .034, 1.12], [L - .02, side * .034, 1.12], [L - .02, side * .034, 1.04]], .012, K.line, { sides: 5 });
};
if (!(ctx && ctx.landing)) for (const k of [1, -1]) for (const n of [0, 1]) { // far gate, fixed shut: four of the same panels between |y| 3.0. With the landing it opens, and leafMesh draws it
  const m = new T.Matrix4().makeRotationZ(-k * Math.PI / 2).setPosition(LOA - GX - .03, k * (GH - n * 1.5), 0); leaf(pen(m), 1.52, 1, n); near.rod([LOA - GX - .03, k * (GH - n * 1.5), 0], [LOA - GX - .03, k * (GH - n * 1.5), 1.32], .03, K.silver, { mat: 'steel' });
}
const leafMesh = o => {
  const g = kit.group(o.id, group), b = new kit.Batch(), east = o.id.includes('.E'), one = o.id.endsWith('1'), p = pen(same, b); leaf(p, o.w / 1000, east ? 1 : -1, !one);
  const pin = o.id.includes('fargate') ? (east ? .03 : -.03) : 0; // Gate 07: off the middle, on the ramp side
  if (one) for (const z of [.26, 1.04, 1.18]) p.rod([o.w / 1000, pin, z], [o.w / 1000, pin, z + .13], .024, K.silver, { sides: 8 }); // knee pin
  return b.into(g);
};

/* ---------------------------------------------------------------- merge, then the end that can be missing */
const before = count(), paintN = paint.count;
{ const A = ring(CUT), p = near; // bare frames where the landing was: only drawn when a run declares it gone
  for (let j = 1; j < 5; j++) p.face(A[j - 1], [CUT, -A[j - 1][1], A[j - 1][2]], [CUT, -A[j][1], A[j][2]], A[j], 0x3a2a22, [-1, 0, 0], { mat: 'steel' });
  for (let i = -6; i <= 6; i++) p.box([CUT - .05, CUT + .02], [i * .68 - .03, i * .68 + .03], [-.62, -.03], C.rust, { mat: 'steel' }); p.box([CUT - .06, CUT + .02], [-4.5, 4.5], [-.06, -.006], C.rust, { mat: 'steel' });
  for (const y of [-4.2, -2.95, 2.95, 4.2]) p.box([.3, 2], [y - .05, y + .05], [-.22, -.004], C.rust, { mat: 'steel' });
}
const all = count(); B.into(deck);
const parts = deck.children.filter(m => m.isMesh).map(m => ({ geo: m.geometry, lead: n0[m.name] || 0, body: before[m.name] || 0, all: all[m.name] })); { const m = paint.into(deck); m.renderOrder = 1; parts.push({ geo: m.geometry, lead: paint0, body: paintN, all: paintN }); } signs.into(deck).renderOrder = 2;
let whole = null; const landing = ok => { if (ok === whole) return; whole = ok; for (const p of parts) ok ? p.geo.setDrawRange(0, p.body) : p.geo.setDrawRange(p.lead, p.all - p.lead); };

/* radar */
const radar = kit.group('radar', deck), rz = BR[2] + .3 + 1 + 1.25 + .2; { const b = new kit.Batch(); b.box([-.09, .09], [-.95, .95], [.02, .2], K.white).box([-.095, -.08], [-.9, .9], [.06, .16], K.dark); b.into(radar, { shadow: false }); radar.position.set((BR[0] + BR[1]) / 2 - 1.25, 0, rz + 2.56); }

/* ---------------------------------------------------------------- deckhand. Local frame: x the way he faces, y his left, z up. */
const hand = kit.group('deckhand', deck); hand.position.set(1.28, 3.62, 1.2); hand.rotation.z = Math.PI + .38;
const SH = [.02, .25, 1.36], REACH = .56;
{
  const b = new kit.Batch(), o = { mat: 'matte' }, lathe = (q, c, sx = .82) => { const m = new T.Matrix4().makeScale(sx, 1, 1).multiply(new T.Matrix4().makeRotationX(Math.PI / 2)); b.add(new T.LatheGeometry(q.map(([r, z]) => new T.Vector2(r, z)), 14), c, { ...o, m }); };
  for (const s of [-1, 1]) { b.rod([0, s * .105, .1], [0, s * .11, .82], .092, K.navy, { ...o, r2: .115, sides: 10 }); b.box([-.09, .19], [s * .11 - .075, s * .11 + .075], [0, .11], 0x2a2320, o); b.box([-.1, .2], [s * .11 - .08, s * .11 + .08], [0, .03], 0x9a6436, o); b.rod([0, s * .105, .3], [0, s * .106, .35], .104, K.silver, { ...o, sides: 10 }); }
  lathe([[0, .74], [.2, .75], [.245, .82], [.262, .98], [.268, 1.15], [.25, 1.33], [.19, 1.45], [.09, 1.5], [0, 1.5]], K.hi); for (const [z, r] of [[.9, .262], [1.13, .275]]) lathe([[r - .02, z], [r, z], [r, z + .055], [r - .02, z + .055]], K.silver, .83);
  for (const s of [-1, 1]) b.ball([0, s * .24, 1.36], .092, K.hi, { ...o, sides: 10 }); b.box([.212, .224], [-.008, .008], [.8, 1.4], 0x6d7022, o); lathe([[.09, 1.47], [.115, 1.5], [.1, 1.56], [0, 1.56]], K.navy, .95);
  // right arm resting on the hip
  b.pipe([[.0, -.25, 1.36], [-.06, -.44, 1.13], [.09, -.3, .92]], .075, K.hi, { ...o, sides: 9 }).ball([.1, -.29, .91], .07, K.orange, { ...o, sides: 9 }); b.rod([-.045, -.395, 1.18], [-.058, -.435, 1.135], .083, K.silver, { ...o, sides: 9 }).box([.14, .2], [-.2, -.12], [.93, 1.1], K.dark, o);
  b.into(hand);
}
const head = kit.group('head', hand); head.position.set(.01, 0, 1.68);
{
  const b = new kit.Batch(), o = { mat: 'matte' }; b.ball([0, 0, 0], .15, K.skin, { ...o, sides: 14, squash: [.95, .92, 1.06] }).ball([.145, 0, -.02], .032, 0xc98256, { ...o, sides: 7 }); for (const s of [-1, 1]) b.ball([.128, s * .055, .022], .018, 0x1c1c1c, { ...o, sides: 7 }).ball([0, s * .138, -.01], .032, 0xc98256, { ...o, sides: 7 });
  b.ball([.122, 0, -.066], .05, 0x7a4a2a, { ...o, sides: 9, squash: [.55, 1.25, .5] }); // moustache
  const dome = new T.SphereGeometry(.162, 14, 6, 0, Math.PI * 2, 0, Math.PI * .5).rotateX(Math.PI / 2); b.add(dome, K.navy, { ...o, m: new T.Matrix4().makeScale(1, .95, .85).setPosition(0, 0, .055) }).rod([0, 0, .05], [0, 0, .08], .165, K.line, { ...o, sides: 14 }); b.slab([[.1, -.13], [.2, -.11], [.265, -.05], [.265, .05], [.2, .11], [.1, .13]], 'xy', [.05, .068], K.navy, o);
  b.into(head);
}
const arm = kit.group('arm', hand); arm.position.set(...SH);
{ const b = new kit.Batch(), o = { mat: 'matte', sides: 9 }; b.ball([0, 0, 0], .085, K.hi, o).rod([0, 0, 0], [REACH - .08, 0, 0], .08, K.hi, { ...o, r2: .066 }).rod([REACH - .22, 0, 0], [REACH - .165, 0, 0], .078, K.silver, o).ball([REACH, 0, 0], .072, K.orange, o); b.into(arm); }
const paddle = kit.group('paddle', arm); paddle.position.set(REACH, 0, 0);
const faces = [[C.red, 8], [C.green, 20]].map(([c, n], i) => {
  const b = new kit.Batch(), o = { mat: 'matte' }, g = kit.group(i ? 'go' : 'hold', paddle), z = .39, spin = new T.Matrix4().makeRotationX(Math.PI / 8);
  b.rod([0, 0, -.12], [0, 0, .2], .017, C.timber, { ...o, sides: 7 }); const disc = (x0, x1, r, col, sides) => { const c2 = new T.CylinderGeometry(r, r, x1 - x0, sides).rotateZ(Math.PI / 2); b.add(c2, col, { ...o, m: new T.Matrix4().makeTranslation((x0 + x1) / 2, 0, z).multiply(sides === 8 ? spin : same) }); };
  disc(-.012, .012, .225, K.white, n); disc(-.016, .016, .2, c, n);
  for (const s of [-1, 1]) if (i) for (const k of [-1, 1]) b.box([s > 0 ? .016 : -.021, s > 0 ? .021 : -.016], [k * .052 - .078, k * .052 + .078], [z + .002, z + .042], K.white, { ...o, turn: [k * -.8, 0, 0] }).box([s > 0 ? .016 : -.021, s > 0 ? .021 : -.016], [-.02, .02], [z - .11, z + .06], K.white, o); else b.box([s > 0 ? .016 : -.021, s > 0 ? .021 : -.016], [-.125, .125], [z - .032, z + .032], K.white, o);
  return b.into(g);
});
/** 0 = hold, 1 = go. Read from the event log, so scrubbing back shows the same frame. */
const signal = S => { let e = null; for (const v of S.run && S.run.events || []) if (v.tick <= S.tick && (v.id === 'released' || v.id === 'release.withdrawn')) e = v; if (!e) return S.released ? 1 : 0; const k = clamp((S.tick - e.tick) / 20); return e.id === 'released' ? ease(k) : 1 - ease(k); };

/* ---------------------------------------------------------------- every frame */
const doors = new Map(), v = new T.Vector3();
return { group, deck, update(S) {
  group.visible = S.set.berth; if (!S.set.berth) return;
  kit.place(deck, S.B.D); landing(!(S.set && S.set.landing === false));
  for (const o of S.B.obstacles) if (o.frame && /^deck\.(far)?gate\./.test(o.id)) { let g = doors.get(o.id); if (!g) doors.set(o.id, g = leafMesh(o)); kit.place(g, o.frame); }
  radar.rotation.z = S.still ? .5 : S.time * 1.9 % (Math.PI * 2);
  const k = signal(S), breath = S.still ? 0 : Math.sin(S.time * 1.7), lift = lerp(-.95, 1.32, k); arm.rotation.y = -lift; paddle.rotation.set(0, lift, 0); faces[0].visible = k < .5; faces[1].visible = !faces[0].visible;
  paddle.children.forEach(g => { g.rotation.z = Math.PI * k; }); arm.scale.y = 1; hand.scale.z = 1 + .004 * breath;
  // he watches the truck
  if (S.m && S.m.F) { const F = S.m.F, D = S.B.D, d = [0, 1, 2].map(i => F.o[i] + F.X[i] * 5000 - D.o[i]), x = d[0] * D.X[0] + d[1] * D.X[1] + d[2] * D.X[2] - 1280, y = d[0] * D.Y[0] + d[1] * D.Y[1] + d[2] * D.Y[2] - 3620; let a = Math.atan2(y, x) - hand.rotation.z; a = Math.atan2(Math.sin(a), Math.cos(a)); head.rotation.z = clamp(a, -1.25, 1.25); }
} };
};
})(FC, THREE);
export function mountKlitsa(scene,surface){
 const {landing}=surface,root=new THREE.Group(), shore=FC.berth(FC.kit), boat=FC.ferry(FC.kit,{landing}), far=landing&&FC.berth(FC.kit,true);
 root.name="Klitsa";root.position.set(500,-4.5,549);root.add(shore.group,boat.group);scene.add(root);
 // Malahat's ramp and towers are the same drawing after a half turn about the far hinge, on the pose the tyres stand on.
 if(far){const {SITE}=Malahat;far.group.name="Malahat ramp";far.group.rotation.y=Math.PI;far.group.position.set(0,SITE.level/1000,SITE.hinge/1000);root.add(far.group)}
 scene.userData.klitsaDraw=()=>{
 const r=surface.run;
 const state={run:r,set:r.set,B:r.B,tick:r.tick,time:r.tick/60,released:r.released,m:surface.current};
 shore.update(state);boat.update(state);
 if(far)far.update({...state,set:Malahat.RAMP,B:{P:r.B.terminal.P,D:Malahat.drop(Malahat.M,Malahat.farDeck(r.B.D)),obstacles:[]},released:surface.far.gear.released});
 };
 scene.userData.klitsaDraw();
 // The lamps she and both ramps already carry, for hour.ts to light after dark. Each rides in the frame it is bolted to.
 const hung=[],fix=(frame,x,y,z,colour,reach=0,size)=>{const l=hang(0,0,0,colour,reach);if(size)l.size=size;hung.push([frame,l,new THREE.Vector3(x,y,z)]);return l};
 const signals=[shore,far].filter(Boolean).map(b=>{for(const k of [1,-1])fix(b.shore,.84,k*2.13,7.36,0xfff2cf,17);return [fix(b.shore,.7,3.18,2.63,0xff4632,3.5,.9),fix(b.shore,.7,3.18,2.27,0x3df29a,3.5,.9)]});
 {const {loa,casing:[c0,c1],lane,bridge:[b0,b1,bz]}=FC.GEO.ferry,m=v=>v/1000,mid=m(b0+b1)/2,mast=m(bz)+8.35,step=m(c1-c0)/12,d=boat.deck;
  fix(d,m(c0)-.41,4.92,8.9,0xfff4d8,20);fix(d,m(loa-c0)+.41,-4.92,8.9,0xfff4d8,20);
  for(const x of [m(b0)+1.6,m(b1)-1.6])fix(d,x,0,m(bz)-.12,0xffe9c0,9);
  // A small light over each clearance board. It has no glow of its own.
  for(const x of [m(b0)-.75,m(b1)+.75])fix(d,x,0,m(bz)+1.3,0xffe9c0,3).size=0;
  for(const k of [1,-1])for(let i=1;i<12;i+=2)fix(d,m(c0)+i*step+.2,k*(m(lane)-.02),2.32,0xffe2b0,i%4===1?5:0,.42);
  for(const [z,c] of [[.3,0xfff6de],[.75,0xff4a3a],[1.2,0xfff6de]])fix(d,mid,0,mast+z,c,0,1);
  // No rain falls under the bridge. She sails due south, so its sides stay square to the map.
  const wide=m(FC.GEO.ferry.half),long=m(b1-b0)/2;hung.push([d,roof(-wide,-long,wide,long,0),new THREE.Vector3(mid,0,m(bz)+.1)]);}
 const draw=scene.userData.klitsaDraw;
 scene.userData.klitsaDraw=()=>{
  draw();if(clock.hour==="day"&&!clock.rain)return;
  for(const f of new Set(hung.map(h=>h[0])))f.updateWorldMatrix(true,false);
  for(const [f,l,p] of hung)l.at.copy(p).applyMatrix4(f.matrixWorld);
  signals.forEach(([stop,go],i)=>{go.lit=i?surface.far.gear.released:surface.run.released;stop.lit=!go.lit});
 };
}
