/*! MutinyBIM · Copyright 2026 PermitZIP · Apache-2.0 · Adapted for Tideglass. See NOTICE.txt & LICENSE.txt. */
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// vendor/geometry.ts
function rotatePlanVector(v, degrees) {
  switch (degrees % 360) {
    case 0:
      return { x: v.x, y: v.y };
    case 90:
    case -270:
      return { x: -v.y, y: v.x };
    case 180:
    case -180:
      return { x: -v.x, y: -v.y };
    case 270:
    case -90:
      return { x: v.y, y: -v.x };
  }
  const angle = degrees * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

// vendor/convex.ts
var p3 = (x, y, z) => ({ x, y, z });
var sub = (a, b) => p3(a.x - b.x, a.y - b.y, a.z - b.z);
var scale = (a, k) => p3(a.x * k, a.y * k, a.z * k);
var dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
var cross = (a, b) => p3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
var len = (a) => Math.hypot(a.x, a.y, a.z);
function unit(a) {
  const l = len(a);
  return l > 1e-9 ? scale(a, 1 / l) : null;
}
function addDirection(list, d) {
  if (!d) return;
  for (const e of list) if (Math.abs(Math.abs(dot(e, d)) - 1) < 1e-9) return;
  list.push(d);
}
function loftConvex(r0, r1) {
  const n = r0.length;
  const normals = [];
  const edges = [];
  if (n >= 3) {
    addDirection(normals, unit(cross(sub(r0[1], r0[0]), sub(r0[2], r0[0]))));
    addDirection(normals, unit(cross(sub(r1[1], r1[0]), sub(r1[2], r1[0]))));
  }
  for (let i = 0; i < n; i++) {
    const a0 = r0[i];
    const b0 = r0[(i + 1) % n];
    const a1 = r1[i];
    const b1 = r1[(i + 1) % n];
    const e0 = sub(b0, a0);
    const along = sub(a1, a0);
    addDirection(normals, unit(cross(e0, along)) ?? unit(cross(sub(b1, a1), sub(b1, b0))));
    addDirection(edges, unit(e0));
    addDirection(edges, unit(sub(b1, a1)));
    addDirection(edges, unit(along));
  }
  return { points: [...r0, ...r1], normals, edges };
}
function prismConvex(outline, z0, z1) {
  return loftConvex(
    outline.map((q) => p3(q.x, q.y, z0)),
    outline.map((q) => p3(q.x, q.y, z1))
  );
}
function boxConvex(b) {
  const { min, max } = b;
  return prismConvex(
    [
      { x: min.x, y: min.y },
      { x: max.x, y: min.y },
      { x: max.x, y: max.y },
      { x: min.x, y: max.y }
    ],
    min.z,
    max.z
  );
}
function aabbOfPoints(points) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const p of points) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.z < z0) z0 = p.z;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
    if (p.z > z1) z1 = p.z;
  }
  return { min: p3(x0, y0, z0), max: p3(x1, y1, z1) };
}
function aabbOverlap(a, b) {
  return a.min.x <= b.max.x && a.max.x >= b.min.x && a.min.y <= b.max.y && a.max.y >= b.min.y && a.min.z <= b.max.z && a.max.z >= b.min.z;
}
function penetration(a, b) {
  const ap = a.points;
  const bp = b.points;
  let least = Infinity;
  for (const n of a.normals) {
    const overlap = axisOverlap(ap, bp, n.x, n.y, n.z);
    if (overlap < least) least = overlap;
    if (!(overlap > 0)) return least;
  }
  for (const n of b.normals) {
    const overlap = axisOverlap(ap, bp, n.x, n.y, n.z);
    if (overlap < least) least = overlap;
    if (!(overlap > 0)) return least;
  }
  for (const ea of a.edges) {
    for (const eb of b.edges) {
      const cx = ea.y * eb.z - ea.z * eb.y;
      const cy = ea.z * eb.x - ea.x * eb.z;
      const cz = ea.x * eb.y - ea.y * eb.x;
      const l = Math.hypot(cx, cy, cz);
      if (!(l > 1e-9)) continue;
      const k = 1 / l;
      const overlap = axisOverlap(ap, bp, cx * k, cy * k, cz * k);
      if (overlap < least) least = overlap;
      if (!(overlap > 0)) return least;
    }
  }
  return least;
}
function axisOverlap(ap, bp, x, y, z) {
  let a0 = Infinity;
  let a1 = -Infinity;
  for (const p of ap) {
    const d = p.x * x + p.y * y + p.z * z;
    if (d < a0) a0 = d;
    if (d > a1) a1 = d;
  }
  let b0 = Infinity;
  let b1 = -Infinity;
  for (const p of bp) {
    const d = p.x * x + p.y * y + p.z * z;
    if (d < b0) b0 = d;
    if (d > b1) b1 = d;
  }
  return Math.min(a1, b1) - Math.max(a0, b0);
}
function slideContactInterval(a, b, d, stroke) {
  let lo = 0, hi = stroke;
  const on = (n) => {
    const l = len(n);
    if (l === 0) return true;
    const axis = p3(n.x / l, n.y / l, n.z / l);
    const origin = a.points[0];
    const range = (points) => {
      let min = Infinity, max = -Infinity;
      for (const p of points) {
        const v2 = dot(sub(p, origin), axis);
        min = Math.min(min, v2);
        max = Math.max(max, v2);
      }
      return [min, max];
    };
    const [amin, amax] = range(a.points), [bmin, bmax] = range(b.points);
    const v = dot(d, axis);
    if (v === 0) return amax >= bmin && bmax >= amin;
    const u = (bmin - amax) / v, w = (bmax - amin) / v;
    lo = Math.max(lo, Math.min(u, w));
    hi = Math.min(hi, Math.max(u, w));
    return lo <= hi;
  };
  for (const n of [...a.normals, ...b.normals]) if (!on(n)) return null;
  for (const u of a.edges) for (const v of b.edges) if (!on(cross(u, v))) return null;
  return [lo, hi];
}

// vendor/part-mount.ts
var PART_MOUNTS = ["turned_over", "on_side"];
function mountPoint(mount, p) {
  switch (mount) {
    case "turned_over":
      return [p[0], -p[1], -p[2]];
    case "on_side":
      return [-p[2], p[1], p[0]];
    default:
      return p;
  }
}
function mountExtent(mount, s) {
  return mount === "on_side" ? [s[2], s[1], s[0]] : s;
}
function mountAxis(mount, axis) {
  if (mount !== "on_side") return axis;
  return axis === "x" ? "z" : axis === "z" ? "x" : "y";
}
function mountedGeometry(prims, mount) {
  if (!mount) return [...prims];
  return prims.map((p) => {
    const mat = p.material !== void 0 ? { material: p.material } : {};
    switch (p.kind) {
      case "box":
        return { kind: "box", center: mountPoint(mount, p.center), size: mountExtent(mount, p.size), ...mat };
      case "cylinder":
        return { kind: "cylinder", center: mountPoint(mount, p.center), radius: p.radius, height: p.height, axis: mountAxis(mount, p.axis), ...mat };
      case "extrusion": {
        if (mount === "turned_over") return { kind: "extrusion", profile: p.profile.map((q) => ({ x: q.x, y: -q.y })), z: -(p.z + p.height), height: p.height, ...mat };
        const xs = p.profile.map((q) => q.x);
        const ys = p.profile.map((q) => q.y);
        const min = [Math.min(...xs), Math.min(...ys), p.z];
        const max = [Math.max(...xs), Math.max(...ys), p.z + p.height];
        const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
        return { kind: "box", center: mountPoint(mount, center), size: mountExtent(mount, [max[0] - min[0], max[1] - min[1], max[2] - min[2]]), ...mat };
      }
    }
  });
}

// vendor/canonical.ts
function canonicalJson(value) {
  return JSON.stringify(sortKeys(value));
}
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
    return Object.fromEntries(entries.map(([k, v]) => [k, sortKeys(v)]));
  }
  return value;
}

// vendor/digest.ts
var encoder = new TextEncoder();
function utf8Bytes(text) {
  return encoder.encode(text);
}
var K = new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);
var W = new Uint32Array(64);
function sha256(bytes) {
  const bitLength = bytes.length * 8;
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64);
  padded.set(bytes);
  padded[bytes.length] = 128;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLength / 2 ** 32));
  view.setUint32(padded.length - 4, bitLength >>> 0);
  let h0 = 1779033703, h1 = 3144134277, h2 = 1013904242, h3 = 2773480762, h4 = 1359893119, h5 = 2600822924, h6 = 528734635, h7 = 1541459225;
  const w = W;
  const k = K;
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const s0 = (w15 >>> 7 | w15 << 25) ^ (w15 >>> 18 | w15 << 14) ^ w15 >>> 3;
      const s1 = (w2 >>> 17 | w2 << 15) ^ (w2 >>> 19 | w2 << 13) ^ w2 >>> 10;
      w[i] = w[i - 16] + s0 + w[i - 7] + s1 >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, hh = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
      const t1 = hh + S1 + (e & f ^ ~e & g) + k[i] + w[i] >>> 0;
      const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
      const t2 = S0 + (a & b ^ a & c ^ b & c) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = d + t1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 >>> 0;
    }
    h0 = h0 + a >>> 0;
    h1 = h1 + b >>> 0;
    h2 = h2 + c >>> 0;
    h3 = h3 + d >>> 0;
    h4 = h4 + e >>> 0;
    h5 = h5 + f >>> 0;
    h6 = h6 + g >>> 0;
    h7 = h7 + hh >>> 0;
  }
  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0);
  outView.setUint32(4, h1);
  outView.setUint32(8, h2);
  outView.setUint32(12, h3);
  outView.setUint32(16, h4);
  outView.setUint32(20, h5);
  outView.setUint32(24, h6);
  outView.setUint32(28, h7);
  return out;
}
var HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));
function toHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += HEX[bytes[i]];
  return out;
}
function sha256HexOf(input) {
  return toHex(sha256(typeof input === "string" ? utf8Bytes(input) : input));
}

// vendor/units/codes.ts
var KIND_IDS = [
  "dimensionless",
  "ratio",
  "slope",
  "count",
  "occupants",
  "length",
  "area",
  "volume",
  "mass",
  "time",
  "angle",
  "force",
  "moment",
  "stress",
  "pressure",
  "area_load",
  "line_load",
  "density",
  "velocity",
  "flow_air",
  "flow_liquid",
  "flow_gas_volume",
  "mass_flow",
  "power_real",
  "power_mechanical",
  "power_apparent",
  "power_reactive",
  "thermal_power",
  "flow_gas_energy",
  "energy",
  "current",
  "voltage",
  "resistance",
  "resistance_per_length",
  "frequency",
  "temperature",
  "temperature_delta",
  "luminous_flux",
  "illuminance",
  "luminous_intensity",
  "density_sprinkler",
  "k_factor",
  "fixture_units_supply",
  "fixture_units_drainage",
  "pressure_gradient",
  "rainfall_intensity",
  "area_per_occupant",
  "money",
  // density rates: a load per unit of floor area or per person (space uses, area loads)
  "power_per_area",
  "airflow_per_area",
  "airflow_per_person",
  // section properties: how a member's cross-section resists bending (beams, columns, joists, deck)
  "section_modulus",
  "second_moment_of_area",
  "thermal_resistance",
  "thermal_resistance_area",
  "specific_heat",
  "thermal_transmittance",
  "thermal_conductivity",
  "humidity_ratio",
  "specific_enthalpy",
  "specific_volume",
  "energy_use_intensity",
  "air_change_rate"
];
var UNIT_CODES = [
  // dimensionless, ratio, slope, counts
  "1",
  "%",
  "in/ft",
  "ft/ft",
  "ea",
  "ls",
  "occ",
  // length
  "m",
  "mm",
  "cm",
  "km",
  "in",
  "ft",
  "yd",
  "mi",
  "ftUS",
  // area
  "m2",
  "mm2",
  "cm2",
  "ha",
  "in2",
  "ft2",
  "yd2",
  "acre",
  "cmil",
  // volume
  "m3",
  "L",
  "in3",
  "ft3",
  "yd3",
  "gal",
  "ac_ft",
  // mass
  "kg",
  "g",
  "t",
  "lb",
  // time
  "s",
  "min",
  "h",
  "d",
  "wk",
  // angle
  "rad",
  "deg",
  // force, moment
  "N",
  "kN",
  "lbf",
  "kip",
  "N.m",
  "kN.m",
  "lbf.in",
  "lbf.ft",
  "kip.in",
  "kip.ft",
  // stress, pressure, loads
  "Pa",
  "kPa",
  "MPa",
  "bar",
  "psi",
  "ksi",
  "psf",
  "ksf",
  "in_wc",
  "ft_wc",
  "inHg",
  "N/m",
  "kN/m",
  "plf",
  "klf",
  "kg/m3",
  "lb/ft3",
  // velocity
  "m/s",
  "km/h",
  "ft/s",
  "ft/min",
  "mph",
  // flows
  "m3/s",
  "m3/h",
  "L/s",
  "L/min",
  "cfm",
  "cfs",
  "gpm",
  "gph",
  "gpd",
  "mgd",
  "cfh",
  "kg/s",
  "kg/h",
  "lb/h",
  // power, energy
  "W",
  "kW",
  "MW",
  "hp",
  "VA",
  "kVA",
  "MVA",
  "var",
  "kvar",
  "Btu/h",
  "MBH",
  "ton_r",
  "therm/h",
  "J",
  "kJ",
  "kWh",
  "Btu",
  "MBtu",
  "therm",
  // electrical
  "A",
  "mA",
  "kA",
  "V",
  "kV",
  "ohm",
  "ohm/kft",
  "ohm/km",
  "Hz",
  // temperature
  "K",
  "degC",
  "degF",
  "delta_degC",
  "delta_degF",
  // lighting
  "lm",
  "lx",
  "fc",
  "cd",
  // fire protection
  "gpm/ft2",
  "mm/min",
  "gpm/psi^0.5",
  "L/min/bar^0.5",
  // plumbing
  "WSFU",
  "DFU",
  "in/h",
  "mm/h",
  // friction rates
  "Pa/m",
  "in_wc/100ft",
  "ft_wc/100ft",
  "psi/100ft",
  // architecture
  "ft2/occ",
  "m2/occ",
  // money (no exchange rates: one currency per kind)
  "USD",
  // density rates
  "W/m2",
  "W/ft2",
  "VA/m2",
  "VA/ft2",
  "L/s/m2",
  "cfm/ft2",
  "L/s/occ",
  "cfm/occ",
  // section properties
  "mm3",
  "cm3",
  "mm4",
  "cm4",
  "in4",
  // thermal resistance, insulation R-value and specific heat
  "K/W",
  "h.degF/Btu",
  "m2.K/W",
  "h.ft2.degF/Btu",
  "J/kg.K",
  "kJ/kg.K",
  "Btu/lb.degF",
  // thermal transmittance (U-value) and thermal conductivity (k-value)
  "W/m2.K",
  "Btu/h.ft2.degF",
  "W/m.K",
  "Btu.in/h.ft2.degF",
  "Btu/h.ft.degF",
  // psychrometrics, building energy use intensity, and air change rate
  "kg/kg",
  "g/kg",
  "lb/lb",
  "gr/lb",
  "J/kg",
  "kJ/kg",
  "Btu/lb",
  "m3/kg",
  "ft3/lb",
  "J/m2.yr",
  "kWh/m2.yr",
  "kBtu/ft2.yr",
  "ACH",
  "1/s"
];
var KIND_UNITS = {
  dimensionless: ["1", "%"],
  ratio: ["1", "%"],
  slope: ["1", "%", "in/ft", "ft/ft"],
  count: ["ea", "ls"],
  occupants: ["occ"],
  length: ["m", "mm", "cm", "km", "in", "ft", "yd", "mi", "ftUS"],
  area: ["m2", "mm2", "cm2", "ha", "in2", "ft2", "yd2", "acre", "cmil"],
  volume: ["m3", "L", "in3", "ft3", "yd3", "gal", "ac_ft"],
  mass: ["kg", "g", "t", "lb"],
  time: ["s", "min", "h", "d", "wk"],
  angle: ["rad", "deg"],
  force: ["N", "kN", "lbf", "kip"],
  moment: ["N.m", "kN.m", "lbf.in", "lbf.ft", "kip.in", "kip.ft"],
  stress: ["Pa", "kPa", "MPa", "psi", "ksi"],
  pressure: ["Pa", "kPa", "MPa", "bar", "psi", "in_wc", "ft_wc", "inHg"],
  area_load: ["Pa", "kPa", "psf", "ksf"],
  line_load: ["N/m", "kN/m", "plf", "klf"],
  density: ["kg/m3", "lb/ft3"],
  velocity: ["m/s", "km/h", "ft/s", "ft/min", "mph"],
  flow_air: ["m3/s", "m3/h", "L/s", "cfm"],
  flow_liquid: ["m3/s", "m3/h", "L/s", "L/min", "gpm", "gph", "gpd", "mgd", "cfs"],
  flow_gas_volume: ["m3/s", "m3/h", "cfh"],
  mass_flow: ["kg/s", "kg/h", "lb/h"],
  power_real: ["W", "kW", "MW"],
  power_mechanical: ["W", "kW", "hp"],
  power_apparent: ["VA", "kVA", "MVA"],
  power_reactive: ["var", "kvar"],
  thermal_power: ["W", "kW", "MW", "Btu/h", "MBH", "ton_r"],
  flow_gas_energy: ["W", "kW", "Btu/h", "MBH", "therm/h"],
  energy: ["J", "kJ", "kWh", "Btu", "MBtu", "therm"],
  current: ["A", "mA", "kA"],
  voltage: ["V", "kV"],
  resistance: ["ohm"],
  resistance_per_length: ["ohm/km", "ohm/kft"],
  frequency: ["Hz"],
  temperature: ["K", "degC", "degF"],
  temperature_delta: ["K", "delta_degC", "delta_degF"],
  luminous_flux: ["lm"],
  illuminance: ["lx", "fc"],
  luminous_intensity: ["cd"],
  density_sprinkler: ["mm/min", "gpm/ft2"],
  k_factor: ["L/min/bar^0.5", "gpm/psi^0.5"],
  fixture_units_supply: ["WSFU"],
  fixture_units_drainage: ["DFU"],
  pressure_gradient: ["Pa/m", "in_wc/100ft", "ft_wc/100ft", "psi/100ft"],
  rainfall_intensity: ["mm/h", "in/h"],
  area_per_occupant: ["m2/occ", "ft2/occ"],
  money: ["USD"],
  power_per_area: ["W/m2", "W/ft2", "VA/m2", "VA/ft2"],
  airflow_per_area: ["L/s/m2", "cfm/ft2"],
  airflow_per_person: ["L/s/occ", "cfm/occ"],
  section_modulus: ["mm3", "cm3", "in3"],
  second_moment_of_area: ["mm4", "cm4", "in4"],
  thermal_resistance: ["K/W", "h.degF/Btu"],
  thermal_resistance_area: ["m2.K/W", "h.ft2.degF/Btu"],
  specific_heat: ["J/kg.K", "kJ/kg.K", "Btu/lb.degF"],
  thermal_transmittance: ["W/m2.K", "Btu/h.ft2.degF"],
  thermal_conductivity: ["W/m.K", "Btu.in/h.ft2.degF", "Btu/h.ft.degF"],
  humidity_ratio: ["kg/kg", "g/kg", "lb/lb", "gr/lb"],
  specific_enthalpy: ["J/kg", "kJ/kg", "Btu/lb"],
  specific_volume: ["m3/kg", "ft3/lb"],
  energy_use_intensity: ["J/m2.yr", "kWh/m2.yr", "kBtu/ft2.yr"],
  air_change_rate: ["ACH", "1/s"]
};

// vendor/units/types.ts
var BASE_DIMENSIONS = ["L", "M", "T", "I", "Th", "N", "J", "A", "C", "$"];

// vendor/units/dimension.ts
var DIMENSIONLESS = Object.freeze({ L: 0, M: 0, T: 0, I: 0, Th: 0, N: 0, J: 0, A: 0, C: 0, $: 0 });
function dim(exponents) {
  return Object.freeze({ ...DIMENSIONLESS, ...exponents });
}
function sameDimension(a, b) {
  for (const d of BASE_DIMENSIONS) if (a[d] !== b[d]) return false;
  return true;
}
function describeDimension(a) {
  const parts2 = [];
  for (const d of BASE_DIMENSIONS) if (a[d] !== 0) parts2.push(a[d] === 1 ? d : `${d}^${a[d]}`);
  return parts2.length > 0 ? parts2.join("·") : "1";
}

// vendor/units/errors.ts
var UnitError = class extends Error {
  constructor(code, message) {
    super(message);
    __publicField(this, "code");
    this.name = "UnitError";
    this.code = code;
  }
};

// vendor/units/kinds.ts
var ALL = ["sum", "max", "min", "none"];
var EXTREMES = ["max", "min", "none"];
var additive = (demand) => ({ default: "sum", allowed: ALL, ...demand ? { demand } : {} });
var intensive = { default: "none", allowed: EXTREMES };
var optional = { default: "none", allowed: ALL };
var ALL_TRADES = ["architecture", "structural", "civil", "mechanical", "electrical", "plumbing", "fire_protection", "general"];
function kind(id, label, dimension, aggregation, disciplines) {
  return Object.freeze({ id, label, dimension, aggregation: Object.freeze(aggregation), disciplines: Object.freeze([...disciplines]) });
}
var LIST = [
  kind("dimensionless", "Number", DIMENSIONLESS, optional, ALL_TRADES),
  kind("ratio", "Ratio", DIMENSIONLESS, intensive, ALL_TRADES),
  kind("slope", "Slope", DIMENSIONLESS, intensive, ["civil", "plumbing", "architecture"]),
  kind("count", "Count", dim({ C: 1 }), additive(), ALL_TRADES),
  kind("occupants", "Occupant load", dim({ C: 1 }), additive(), ["architecture", "plumbing", "fire_protection"]),
  kind("length", "Length", dim({ L: 1 }), additive(), ALL_TRADES),
  kind("area", "Area", dim({ L: 2 }), additive(), ALL_TRADES),
  kind("volume", "Volume", dim({ L: 3 }), additive(), ["civil", "plumbing", "general", "structural"]),
  kind("mass", "Weight", dim({ M: 1 }), additive(), ALL_TRADES),
  kind("time", "Duration", dim({ T: 1 }), additive(), ["general"]),
  kind("angle", "Angle", dim({ A: 1 }), intensive, ALL_TRADES),
  kind("force", "Force", dim({ M: 1, L: 1, T: -2 }), additive(), ["structural"]),
  kind("moment", "Moment", dim({ M: 1, L: 2, T: -2 }), optional, ["structural"]),
  kind("stress", "Stress", dim({ M: 1, L: -1, T: -2 }), intensive, ["structural"]),
  kind("pressure", "Pressure", dim({ M: 1, L: -1, T: -2 }), intensive, ["mechanical", "plumbing", "fire_protection", "civil"]),
  kind("area_load", "Area load", dim({ M: 1, L: -1, T: -2 }), optional, ["structural"]),
  kind("line_load", "Line load", dim({ M: 1, T: -2 }), optional, ["structural"]),
  kind("density", "Density", dim({ M: 1, L: -3 }), intensive, ["structural", "civil", "mechanical"]),
  kind("velocity", "Velocity", dim({ L: 1, T: -1 }), intensive, ["mechanical", "plumbing", "civil", "fire_protection"]),
  kind("flow_air", "Airflow", dim({ L: 3, T: -1 }), additive(), ["mechanical"]),
  kind("flow_liquid", "Liquid flow", dim({ L: 3, T: -1 }), additive(), ["plumbing", "mechanical", "fire_protection", "civil"]),
  kind("flow_gas_volume", "Gas flow", dim({ L: 3, T: -1 }), additive(), ["plumbing", "mechanical"]),
  kind("mass_flow", "Mass flow", dim({ M: 1, T: -1 }), additive(), ["mechanical"]),
  kind("power_real", "Real power", dim({ M: 1, L: 2, T: -3 }), additive(), ["electrical", "mechanical"]),
  kind("power_mechanical", "Motor power", dim({ M: 1, L: 2, T: -3 }), additive(), ["mechanical", "electrical", "plumbing", "fire_protection"]),
  kind("power_apparent", "Apparent power", dim({ M: 1, L: 2, T: -3 }), additive(), ["electrical"]),
  kind("power_reactive", "Reactive power", dim({ M: 1, L: 2, T: -3 }), additive(), ["electrical"]),
  kind("thermal_power", "Heating or cooling capacity", dim({ M: 1, L: 2, T: -3 }), additive(), ["mechanical", "plumbing"]),
  kind("flow_gas_energy", "Gas input", dim({ M: 1, L: 2, T: -3 }), additive(), ["plumbing", "mechanical"]),
  kind("energy", "Energy", dim({ M: 1, L: 2, T: -2 }), additive(), ["mechanical", "electrical", "plumbing"]),
  kind("current", "Current", dim({ I: 1 }), additive(), ["electrical"]),
  kind("voltage", "Voltage", dim({ M: 1, L: 2, T: -3, I: -1 }), intensive, ["electrical"]),
  kind("resistance", "Resistance", dim({ M: 1, L: 2, T: -3, I: -2 }), optional, ["electrical"]),
  kind("resistance_per_length", "Resistance per length", dim({ M: 1, L: 1, T: -3, I: -2 }), intensive, ["electrical"]),
  kind("frequency", "Frequency", dim({ T: -1 }), intensive, ["electrical"]),
  kind("temperature", "Temperature", dim({ Th: 1 }), intensive, ["mechanical", "plumbing", "fire_protection"]),
  kind("temperature_delta", "Temperature difference", dim({ Th: 1 }), optional, ["mechanical", "plumbing"]),
  kind("luminous_flux", "Light output", dim({ J: 1 }), additive(), ["electrical"]),
  kind("illuminance", "Illuminance", dim({ J: 1, L: -2 }), intensive, ["electrical", "architecture"]),
  kind("luminous_intensity", "Luminous intensity", dim({ J: 1 }), intensive, ["electrical"]),
  kind("density_sprinkler", "Sprinkler density", dim({ L: 1, T: -1 }), intensive, ["fire_protection"]),
  kind("k_factor", "K-factor", dim({ L: 3.5, M: -0.5 }), intensive, ["fire_protection"]),
  kind("fixture_units_supply", "Water supply fixture units", DIMENSIONLESS, additive("water_supply"), ["plumbing"]),
  kind("fixture_units_drainage", "Drainage fixture units", DIMENSIONLESS, additive("drainage"), ["plumbing"]),
  kind("pressure_gradient", "Friction rate", dim({ M: 1, L: -2, T: -2 }), intensive, ["mechanical", "plumbing", "fire_protection"]),
  kind("rainfall_intensity", "Rainfall intensity", dim({ L: 1, T: -1 }), intensive, ["plumbing", "civil"]),
  kind("area_per_occupant", "Occupant load factor", dim({ L: 2, C: -1 }), intensive, ["architecture", "fire_protection"]),
  kind("money", "Cost", dim({ $: 1 }), additive(), ["general"]),
  /** Lighting and receptacle densities (NEC 220.12 VA/ft², ASHRAE 90.1 W/ft²). Real and apparent power share the dimension; the unit says which. */
  kind("power_per_area", "Power density", dim({ M: 1, T: -3 }), intensive, ["electrical", "mechanical", "architecture"]),
  /** Ventilation per floor area (ASHRAE 62.1 Ra, IMC Table 403.3.1.1 area rate). */
  kind("airflow_per_area", "Airflow per area", dim({ L: 1, T: -1 }), intensive, ["mechanical"]),
  /** Ventilation per person (ASHRAE 62.1 Rp, IMC Table 403.3.1.1 people rate). */
  kind("airflow_per_person", "Airflow per person", dim({ L: 3, T: -1, C: -1 }), intensive, ["mechanical"]),
  /** Elastic section modulus S = I / c (AISC Manual Part 1 tables list Sx, Sy in in³). Same dimension as volume; never added to one. */
  kind("section_modulus", "Section modulus", dim({ L: 3 }), intensive, ["structural"]),
  /** Second moment of area I (AISC Manual Part 1 lists Ix, Iy in in⁴). */
  kind("second_moment_of_area", "Moment of inertia", dim({ L: 4 }), intensive, ["structural"]),
  kind("thermal_resistance", "Thermal resistance", dim({ M: -1, L: -2, T: 3, Th: 1 }), optional, ["mechanical", "architecture"]),
  kind("thermal_resistance_area", "Thermal insulance (R-value)", dim({ M: -1, T: 3, Th: 1 }), optional, ["mechanical", "architecture"]),
  kind("specific_heat", "Specific heat capacity", dim({ L: 2, T: -2, Th: -1 }), intensive, ["mechanical", "architecture"]),
  kind("thermal_transmittance", "Thermal transmittance (U-value)", dim({ M: 1, T: -3, Th: -1 }), intensive, ["mechanical", "architecture"]),
  kind("thermal_conductivity", "Thermal conductivity", dim({ M: 1, L: 1, T: -3, Th: -1 }), intensive, ["mechanical", "architecture"]),
  kind("humidity_ratio", "Humidity ratio", DIMENSIONLESS, intensive, ["mechanical"]),
  kind("specific_enthalpy", "Specific enthalpy", dim({ L: 2, T: -2 }), intensive, ["mechanical"]),
  kind("specific_volume", "Specific volume", dim({ L: 3, M: -1 }), intensive, ["mechanical"]),
  kind("energy_use_intensity", "Energy use intensity (EUI)", dim({ M: 1, T: -2 }), intensive, ["mechanical", "architecture"]),
  kind("air_change_rate", "Air change rate", dim({ T: -1 }), intensive, ["mechanical"])
];
var KINDS = Object.freeze(Object.fromEntries(LIST.map((k) => [k.id, k])));

// vendor/units/units.ts
var FT = 0.3048;
var FT_US = 1200 / 3937;
var IN = 0.0254;
var LB = 0.45359237;
var LBF = 4.4482216152605;
var PSI = LBF / (IN * IN);
var GAL = 0.003785411784;
var FT2 = FT * FT;
var FT3 = FT * FT * FT;
var BTU = 1055.05585262;
var IN_WC = 249.0889;
var BAR = 1e5;
var LENGTH = dim({ L: 1 });
var AREA = dim({ L: 2 });
var VOLUME = dim({ L: 3 });
var SECOND_MOMENT = dim({ L: 4 });
var MASS = dim({ M: 1 });
var TIME = dim({ T: 1 });
var ANGLE = dim({ A: 1 });
var FORCE = dim({ M: 1, L: 1, T: -2 });
var TORQUE = dim({ M: 1, L: 2, T: -2 });
var PRESSURE = dim({ M: 1, L: -1, T: -2 });
var LINE_LOAD = dim({ M: 1, T: -2 });
var DENSITY = dim({ M: 1, L: -3 });
var VELOCITY = dim({ L: 1, T: -1 });
var FLOW = dim({ L: 3, T: -1 });
var MASS_FLOW = dim({ M: 1, T: -1 });
var POWER = dim({ M: 1, L: 2, T: -3 });
var CURRENT = dim({ I: 1 });
var VOLTAGE = dim({ M: 1, L: 2, T: -3, I: -1 });
var RESISTANCE = dim({ M: 1, L: 2, T: -3, I: -2 });
var RESISTANCE_PER_LENGTH = dim({ M: 1, L: 1, T: -3, I: -2 });
var FREQUENCY = dim({ T: -1 });
var TEMPERATURE = dim({ Th: 1 });
var LUMINOUS = dim({ J: 1 });
var ILLUMINANCE = dim({ J: 1, L: -2 });
var K_FACTOR = dim({ L: 3.5, M: -0.5 });
var PRESSURE_GRADIENT = dim({ M: 1, L: -2, T: -2 });
var COUNT = dim({ C: 1 });
var AREA_PER_COUNT = dim({ L: 2, C: -1 });
var CURRENCY = dim({ $: 1 });
var POWER_PER_AREA = dim({ M: 1, T: -3 });
var THERMAL_RESISTANCE = dim({ M: -1, L: -2, T: 3, Th: 1 });
var THERMAL_RESISTANCE_AREA = dim({ M: -1, T: 3, Th: 1 });
var THERMAL_TRANSMITTANCE = dim({ M: 1, T: -3, Th: -1 });
var THERMAL_CONDUCTIVITY = dim({ M: 1, L: 1, T: -3, Th: -1 });
var SPECIFIC_HEAT = dim({ L: 2, T: -2, Th: -1 });
var SPECIFIC_ENTHALPY = dim({ L: 2, T: -2 });
var SPECIFIC_VOLUME = dim({ L: 3, M: -1 });
var ENERGY_PER_AREA = dim({ M: 1, T: -2 });
var FLOW_PER_COUNT = dim({ L: 3, T: -1, C: -1 });
function unit2(code, label, dimension, factor, symbol, options = {}) {
  const ifc = options.ifc ? { type: options.ifc[0], name: options.ifc[1] } : void 0;
  return Object.freeze({
    code,
    label,
    dimension,
    factor,
    offset: options.offset ?? 0,
    symbol,
    aliases: Object.freeze([...options.aliases ?? []]),
    ...options.ucum !== void 0 ? { ucum: options.ucum } : {},
    ...ifc ? { ifc } : {}
  });
}
var LIST2 = [
  unit2("1", "Unitless", DIMENSIONLESS, 1, "", { ucum: "1", aliases: ["none", "ratio"] }),
  unit2("%", "Percent", DIMENSIONLESS, 0.01, "%", { ucum: "%", aliases: ["pct", "percent"] }),
  unit2("in/ft", "Inches per foot", DIMENSIONLESS, 1 / 12, "in/ft", { aliases: ["in per ft", '"/ft', "in_per_ft"] }),
  unit2("ft/ft", "Feet per foot", DIMENSIONLESS, 1, "ft/ft", { ucum: "[ft_i]/[ft_i]", aliases: ["ft per ft", "ft_per_ft", "m/m"] }),
  unit2("ea", "Each", COUNT, 1, "ea", { ucum: "{each}", ifc: ["COUNTUNIT", "EACH"], aliases: ["EA", "each", "count", "no."] }),
  unit2("ls", "Lump sum", COUNT, 1, "LS", { aliases: ["LS", "lump sum"] }),
  unit2("occ", "Occupants", COUNT, 1, "occ", { aliases: ["occupants", "persons", "people"] }),
  unit2("m", "Metres", LENGTH, 1, "m", { ucum: "m", ifc: ["LENGTHUNIT", "METRE"], aliases: ["meter", "meters", "metre", "metres"] }),
  unit2("mm", "Millimetres", LENGTH, 1e-3, "mm", { ucum: "mm", ifc: ["LENGTHUNIT", "MILLI METRE"], aliases: ["millimeter", "millimeters", "millimetre", "millimetres"] }),
  unit2("cm", "Centimetres", LENGTH, 0.01, "cm", { ucum: "cm", ifc: ["LENGTHUNIT", "CENTI METRE"] }),
  unit2("km", "Kilometres", LENGTH, 1e3, "km", { ucum: "km", ifc: ["LENGTHUNIT", "KILO METRE"] }),
  unit2("in", "Inches", LENGTH, IN, "in", { ucum: "[in_i]", ifc: ["LENGTHUNIT", "INCH"], aliases: ['"', "inch", "inches", "in."] }),
  unit2("ft", "Feet", LENGTH, FT, "ft", { ucum: "[ft_i]", ifc: ["LENGTHUNIT", "FOOT"], aliases: ["'", "foot", "feet", "ft."] }),
  unit2("yd", "Yards", LENGTH, 0.9144, "yd", { ucum: "[yd_i]", ifc: ["LENGTHUNIT", "YARD"], aliases: ["yard", "yards"] }),
  unit2("mi", "Miles", LENGTH, 1609.344, "mi", { ucum: "[mi_i]", ifc: ["LENGTHUNIT", "MILE"], aliases: ["mile", "miles"] }),
  unit2("ftUS", "US survey feet", LENGTH, FT_US, "ftUS", { ucum: "[ft_us]", ifc: ["LENGTHUNIT", "US SURVEY FOOT"], aliases: ["usft", "US ft", "survey ft", "survey foot", "survey feet", "ft_us", "ft_survey", "USSurveyFoot"] }),
  unit2("m2", "Square metres", AREA, 1, "m²", { ucum: "m2", ifc: ["AREAUNIT", "SQUARE_METRE"], aliases: ["m^2", "m²", "sq m", "sqm"] }),
  unit2("mm2", "Square millimetres", AREA, 1e-6, "mm²", { ucum: "mm2", ifc: ["AREAUNIT", "MILLI SQUARE_METRE"], aliases: ["mm^2", "mm²"] }),
  unit2("cm2", "Square centimetres", AREA, 1e-4, "cm²", { ucum: "cm2", aliases: ["cm^2", "cm²"] }),
  unit2("ha", "Hectares", AREA, 1e4, "ha", { ucum: "har", aliases: ["hectare", "hectares"] }),
  unit2("in2", "Square inches", AREA, IN * IN, "in²", { ucum: "[sin_i]", ifc: ["AREAUNIT", "SQUARE INCH"], aliases: ["in^2", "in²", "sq in"] }),
  unit2("ft2", "Square feet", AREA, FT2, "ft²", { ucum: "[sft_i]", ifc: ["AREAUNIT", "SQUARE FOOT"], aliases: ["ft^2", "ft²", "sf", "SF", "sq ft", "sqft"] }),
  unit2("yd2", "Square yards", AREA, 0.9144 * 0.9144, "yd²", { ucum: "[syd_i]", aliases: ["yd^2", "yd²", "sy", "SY", "sq yd"] }),
  unit2("acre", "Acres", AREA, 4046.8564224, "ac", { ifc: ["AREAUNIT", "ACRE"], aliases: ["ac", "acres"] }),
  unit2("cmil", "Circular mils", AREA, Math.PI / 4 * (IN / 1e3) ** 2, "cmil", { ucum: "[cml_i]", aliases: ["circular mils"] }),
  unit2("m3", "Cubic metres", VOLUME, 1, "m³", { ucum: "m3", ifc: ["VOLUMEUNIT", "CUBIC_METRE"], aliases: ["m^3", "m³", "cu m"] }),
  unit2("L", "Litres", VOLUME, 1e-3, "L", { ucum: "L", ifc: ["VOLUMEUNIT", "LITRE"], aliases: ["l", "liter", "liters", "litre", "litres"] }),
  unit2("in3", "Cubic inches", VOLUME, IN * IN * IN, "in³", { ucum: "[cin_i]", aliases: ["in^3", "in³", "cu in"] }),
  unit2("ft3", "Cubic feet", VOLUME, FT3, "ft³", { ucum: "[cft_i]", ifc: ["VOLUMEUNIT", "CUBIC FOOT"], aliases: ["ft^3", "ft³", "cf", "CF", "cu ft"] }),
  unit2("yd3", "Cubic yards", VOLUME, 0.9144 ** 3, "CY", { ucum: "[cyd_i]", ifc: ["VOLUMEUNIT", "CUBIC YARD"], aliases: ["yd^3", "yd³", "cy", "CY", "cu yd"] }),
  unit2("gal", "US gallons", VOLUME, GAL, "gal", { ucum: "[gal_us]", ifc: ["VOLUMEUNIT", "US GALLON"], aliases: ["gallon", "gallons", "gals"] }),
  unit2("ac_ft", "Acre-feet", VOLUME, 43560 * FT3, "ac-ft", { ucum: "[acr_us].[ft_i]", aliases: ["ac-ft", "acft", "af", "acre-ft", "acre-foot", "acre-feet", "acre ft", "acre foot", "acre feet"] }),
  unit2("mm3", "Cubic millimetres", VOLUME, 1e-9, "mm³", { ucum: "mm3", aliases: ["mm^3", "mm³"] }),
  unit2("cm3", "Cubic centimetres", VOLUME, 1e-6, "cm³", { ucum: "cm3", aliases: ["cm^3", "cm³", "cc"] }),
  unit2("mm4", "Millimetres to the fourth", SECOND_MOMENT, 1e-12, "mm⁴", { ucum: "mm4", aliases: ["mm^4", "mm⁴"] }),
  unit2("cm4", "Centimetres to the fourth", SECOND_MOMENT, 1e-8, "cm⁴", { ucum: "cm4", aliases: ["cm^4", "cm⁴"] }),
  unit2("in4", "Inches to the fourth", SECOND_MOMENT, IN ** 4, "in⁴", { ucum: "[in_i]4", aliases: ["in^4", "in⁴"] }),
  unit2("kg", "Kilograms", MASS, 1, "kg", { ucum: "kg", ifc: ["MASSUNIT", "KILO GRAM"] }),
  unit2("g", "Grams", MASS, 1e-3, "g", { ucum: "g", ifc: ["MASSUNIT", "GRAM"] }),
  unit2("t", "Tonnes", MASS, 1e3, "t", { ucum: "t", ifc: ["MASSUNIT", "TONNE"], aliases: ["tonne", "tonnes"] }),
  unit2("lb", "Pounds", MASS, LB, "lb", { ucum: "[lb_av]", ifc: ["MASSUNIT", "POUND"], aliases: ["lbs", "pound", "pounds", "#"] }),
  unit2("s", "Seconds", TIME, 1, "s", { ucum: "s", ifc: ["TIMEUNIT", "SECOND"], aliases: ["sec", "second", "seconds"] }),
  unit2("min", "Minutes", TIME, 60, "min", { ucum: "min", ifc: ["TIMEUNIT", "MINUTE"], aliases: ["minute", "minutes"] }),
  unit2("h", "Hours", TIME, 3600, "hr", { ucum: "h", ifc: ["TIMEUNIT", "HOUR"], aliases: ["hr", "hrs", "hour", "hours"] }),
  unit2("d", "Days", TIME, 86400, "d", { ucum: "d", ifc: ["TIMEUNIT", "DAY"], aliases: ["day", "days"] }),
  unit2("wk", "Weeks", TIME, 604800, "wk", { ucum: "wk", aliases: ["week", "weeks"] }),
  unit2("rad", "Radians", ANGLE, 1, "rad", { ucum: "rad", ifc: ["PLANEANGLEUNIT", "RADIAN"], aliases: ["radian", "radians"] }),
  unit2("deg", "Degrees", ANGLE, Math.PI / 180, "°", { ucum: "deg", ifc: ["PLANEANGLEUNIT", "DEGREE"], aliases: ["°", "degree", "degrees"] }),
  unit2("N", "Newtons", FORCE, 1, "N", { ucum: "N", ifc: ["FORCEUNIT", "NEWTON"], aliases: ["newton", "newtons"] }),
  unit2("kN", "Kilonewtons", FORCE, 1e3, "kN", { ucum: "kN", ifc: ["FORCEUNIT", "KILO NEWTON"] }),
  unit2("lbf", "Pounds force", FORCE, LBF, "lbf", { ucum: "[lbf_av]", ifc: ["FORCEUNIT", "POUND-FORCE"], aliases: ["lb-f", "pound force"] }),
  unit2("kip", "Kips", FORCE, 1e3 * LBF, "kip", { ifc: ["FORCEUNIT", "KIP"], aliases: ["kips", "k"] }),
  unit2("N.m", "Newton metres", TORQUE, 1, "N·m", { ucum: "N.m", ifc: ["TORQUEUNIT", "NEWTON METRE"], aliases: ["N·m", "Nm", "N-m"] }),
  unit2("kN.m", "Kilonewton metres", TORQUE, 1e3, "kN·m", { ucum: "kN.m", aliases: ["kN·m", "kNm", "kN-m"] }),
  unit2("lbf.in", "Pound-force inches", TORQUE, LBF * IN, "lb-in", { ucum: "[lbf_av].[in_i]", aliases: ["lb-in", "in-lb", "lbf-in"] }),
  unit2("lbf.ft", "Pound-force feet", TORQUE, LBF * FT, "lb-ft", { ucum: "[lbf_av].[ft_i]", aliases: ["lb-ft", "ft-lb", "lbf-ft"] }),
  unit2("kip.in", "Kip inches", TORQUE, 1e3 * LBF * IN, "kip-in", { aliases: ["kip-in", "k-in", "in-kip"] }),
  unit2("kip.ft", "Kip feet", TORQUE, 1e3 * LBF * FT, "kip-ft", { aliases: ["kip-ft", "k-ft", "ft-kip"] }),
  unit2("Pa", "Pascals", PRESSURE, 1, "Pa", { ucum: "Pa", ifc: ["PRESSUREUNIT", "PASCAL"], aliases: ["pascal", "pascals"] }),
  unit2("kPa", "Kilopascals", PRESSURE, 1e3, "kPa", { ucum: "kPa", ifc: ["PRESSUREUNIT", "KILO PASCAL"], aliases: ["kN/m2", "kN/m²"] }),
  unit2("MPa", "Megapascals", PRESSURE, 1e6, "MPa", { ucum: "MPa", ifc: ["PRESSUREUNIT", "MEGA PASCAL"], aliases: ["N/mm2", "N/mm²"] }),
  unit2("bar", "Bar", PRESSURE, BAR, "bar", { ucum: "bar", ifc: ["PRESSUREUNIT", "BAR"] }),
  unit2("psi", "Pounds per square inch", PRESSURE, PSI, "psi", { ucum: "[psi]", ifc: ["PRESSUREUNIT", "PSI"], aliases: ["PSI", "psig", "lb/in2"] }),
  unit2("ksi", "Kips per square inch", PRESSURE, 1e3 * PSI, "ksi", { aliases: ["KSI"] }),
  unit2("psf", "Pounds per square foot", PRESSURE, LBF / FT2, "psf", { aliases: ["PSF", "lb/ft2", "lb/sf"] }),
  unit2("ksf", "Kips per square foot", PRESSURE, 1e3 * LBF / FT2, "ksf", { aliases: ["KSF"] }),
  unit2("in_wc", "Inches of water column", PRESSURE, IN_WC, "in. w.c.", { ucum: "[in_i'H2O]", aliases: ["in w.c.", "in. w.c.", "in wc", "in. wc", "inwc", '"wc', '" w.c.', "inH2O", "in_wc_gas"] }),
  unit2("ft_wc", "Feet of water column", PRESSURE, 12 * IN_WC, "ft w.c.", { aliases: ["ft w.c.", "ft wc", "ft hd", "ft head", "ftH2O"] }),
  unit2("inHg", "Inches of mercury", PRESSURE, 3386.389, "in. Hg", { ucum: "[in_i'Hg]", aliases: ["in Hg", "in. Hg", '"Hg'] }),
  unit2("N/m", "Newtons per metre", LINE_LOAD, 1, "N/m", { ucum: "N/m", ifc: ["LINEARFORCEUNIT", "NEWTON PER METRE"] }),
  unit2("kN/m", "Kilonewtons per metre", LINE_LOAD, 1e3, "kN/m", { ucum: "kN/m" }),
  unit2("plf", "Pounds per linear foot", LINE_LOAD, LBF / FT, "plf", { aliases: ["PLF", "lb/ft", "lb/lf"] }),
  unit2("klf", "Kips per linear foot", LINE_LOAD, 1e3 * LBF / FT, "klf", { aliases: ["KLF", "kip/ft"] }),
  unit2("kg/m3", "Kilograms per cubic metre", DENSITY, 1, "kg/m³", { ucum: "kg/m3", ifc: ["MASSDENSITYUNIT", "KILOGRAM PER CUBIC METRE"], aliases: ["kg/m^3", "kg/m³"] }),
  unit2("lb/ft3", "Pounds per cubic foot", DENSITY, LB / FT3, "pcf", { aliases: ["pcf", "PCF", "lb/ft^3", "lb/cf"] }),
  unit2("m/s", "Metres per second", VELOCITY, 1, "m/s", { ucum: "m/s", ifc: ["LINEARVELOCITYUNIT", "METRE PER SECOND"] }),
  unit2("km/h", "Kilometres per hour", VELOCITY, 1 / 3.6, "km/h", { ucum: "km/h", aliases: ["kph"] }),
  unit2("ft/s", "Feet per second", VELOCITY, FT, "fps", { ucum: "[ft_i]/s", aliases: ["fps", "FPS", "ft/sec"] }),
  unit2("ft/min", "Feet per minute", VELOCITY, FT / 60, "fpm", { ucum: "[ft_i]/min", aliases: ["fpm", "FPM"] }),
  unit2("mph", "Miles per hour", VELOCITY, 1609.344 / 3600, "mph", { ucum: "[mi_i]/h", aliases: ["MPH", "mi/h"] }),
  unit2("m3/s", "Cubic metres per second", FLOW, 1, "m³/s", { ucum: "m3/s", ifc: ["VOLUMETRICFLOWRATEUNIT", "CUBIC_METRE PER SECOND"], aliases: ["m^3/s", "m³/s"] }),
  unit2("m3/h", "Cubic metres per hour", FLOW, 1 / 3600, "m³/h", { ucum: "m3/h", aliases: ["m^3/h", "m³/h", "cmh"] }),
  unit2("L/s", "Litres per second", FLOW, 1e-3, "L/s", { ucum: "L/s", aliases: ["l/s", "lps"] }),
  unit2("L/min", "Litres per minute", FLOW, 1e-3 / 60, "L/min", { ucum: "L/min", aliases: ["l/min", "lpm"] }),
  unit2("cfm", "Cubic feet per minute", FLOW, FT3 / 60, "CFM", { ucum: "[cft_i]/min", ifc: ["VOLUMETRICFLOWRATEUNIT", "CUBIC FOOT PER MINUTE"], aliases: ["CFM", "ft3/min", "ft³/min"] }),
  unit2("cfs", "Cubic feet per second", FLOW, FT3, "cfs", { ucum: "[cft_i]/s", aliases: ["CFS", "ft3/s", "ft³/s"] }),
  unit2("gpm", "US gallons per minute", FLOW, GAL / 60, "gpm", { ucum: "[gal_us]/min", ifc: ["VOLUMETRICFLOWRATEUNIT", "US GALLON PER MINUTE"], aliases: ["GPM", "gal/min"] }),
  unit2("gph", "US gallons per hour", FLOW, GAL / 3600, "gal/h", { ucum: "[gal_us]/h", aliases: ["GPH", "gal/h", "gal/hr"] }),
  unit2("gpd", "US gallons per day", FLOW, GAL / 86400, "gpd", { ucum: "[gal_us]/d", aliases: ["GPD", "gal/d", "gal/day"] }),
  unit2("mgd", "Million US gallons per day", FLOW, 1e6 * GAL / 86400, "MGD", { aliases: ["MGD"] }),
  unit2("cfh", "Cubic feet per hour", FLOW, FT3 / 3600, "CFH", { ucum: "[cft_i]/h", aliases: ["CFH", "ft3/h", "ft³/h"] }),
  unit2("kg/s", "Kilograms per second", MASS_FLOW, 1, "kg/s", { ucum: "kg/s", ifc: ["MASSFLOWRATEUNIT", "KILOGRAM PER SECOND"] }),
  unit2("kg/h", "Kilograms per hour", MASS_FLOW, 1 / 3600, "kg/h", { ucum: "kg/h" }),
  unit2("lb/h", "Pounds per hour", MASS_FLOW, LB / 3600, "lb/h", { ucum: "[lb_av]/h", aliases: ["lb/hr", "pph", "PPH"] }),
  unit2("W", "Watts", POWER, 1, "W", { ucum: "W", ifc: ["POWERUNIT", "WATT"], aliases: ["w", "watt", "watts"] }),
  unit2("kW", "Kilowatts", POWER, 1e3, "kW", { ucum: "kW", ifc: ["POWERUNIT", "KILO WATT"], aliases: ["kw", "KW"] }),
  unit2("MW", "Megawatts", POWER, 1e6, "MW", { ucum: "MW", ifc: ["POWERUNIT", "MEGA WATT"] }),
  unit2("hp", "Horsepower", POWER, 745.69987158227, "hp", { ucum: "[HP]", ifc: ["POWERUNIT", "HORSEPOWER"], aliases: ["HP", "horsepower"] }),
  unit2("VA", "Volt-amperes", POWER, 1, "VA", { ucum: "V.A", aliases: ["va", "V·A"] }),
  unit2("kVA", "Kilovolt-amperes", POWER, 1e3, "kVA", { ucum: "kV.A", aliases: ["kva", "KVA"] }),
  unit2("MVA", "Megavolt-amperes", POWER, 1e6, "MVA", { ucum: "MV.A" }),
  unit2("var", "Volt-amperes reactive", POWER, 1, "var", { aliases: ["VAR", "VAr"] }),
  unit2("kvar", "Kilovolt-amperes reactive", POWER, 1e3, "kvar", { aliases: ["kVAR", "KVAR", "kVAr"] }),
  unit2("Btu/h", "Btu per hour", POWER, BTU / 3600, "Btu/h", { ucum: "[Btu_IT]/h", ifc: ["POWERUNIT", "BTU PER HOUR"], aliases: ["btuh", "Btuh", "BTUH", "BTU/H", "Btu/hr", "BTU/hr", "btu/h"] }),
  unit2("MBH", "Thousand Btu per hour", POWER, 1e3 * BTU / 3600, "MBH", { aliases: ["mbh", "kBtu/h", "kBtuh", "MBtuh"] }),
  unit2("ton_r", "Tons of refrigeration", POWER, 12e3 * BTU / 3600, "tons", { aliases: ["tons", "ton", "TR", "RT"] }),
  unit2("therm/h", "Therms per hour", POWER, 1e5 * BTU / 3600, "therm/h", { aliases: ["thm/h", "therms/h"] }),
  unit2("J", "Joules", TORQUE, 1, "J", { ucum: "J", ifc: ["ENERGYUNIT", "JOULE"], aliases: ["joule", "joules"] }),
  unit2("kJ", "Kilojoules", TORQUE, 1e3, "kJ", { ucum: "kJ", ifc: ["ENERGYUNIT", "KILO JOULE"] }),
  unit2("kWh", "Kilowatt-hours", TORQUE, 36e5, "kWh", { ucum: "kW.h", aliases: ["kwh", "KWH"] }),
  unit2("Btu", "Btu", TORQUE, BTU, "Btu", { ucum: "[Btu_IT]", ifc: ["ENERGYUNIT", "BTU"], aliases: ["BTU", "btu"] }),
  unit2("MBtu", "Thousand Btu", TORQUE, 1e3 * BTU, "MBtu", { aliases: ["kBtu", "MBTU"] }),
  unit2("therm", "Therms", TORQUE, 1e5 * BTU, "therm", { aliases: ["therms", "thm"] }),
  unit2("A", "Amperes", CURRENT, 1, "A", { ucum: "A", ifc: ["ELECTRICCURRENTUNIT", "AMPERE"], aliases: ["amp", "amps", "ampere", "amperes"] }),
  unit2("mA", "Milliamperes", CURRENT, 1e-3, "mA", { ucum: "mA", ifc: ["ELECTRICCURRENTUNIT", "MILLI AMPERE"] }),
  unit2("kA", "Kiloamperes", CURRENT, 1e3, "kA", { ucum: "kA", ifc: ["ELECTRICCURRENTUNIT", "KILO AMPERE"], aliases: ["KA"] }),
  unit2("V", "Volts", VOLTAGE, 1, "V", { ucum: "V", ifc: ["ELECTRICVOLTAGEUNIT", "VOLT"], aliases: ["v", "volt", "volts"] }),
  unit2("kV", "Kilovolts", VOLTAGE, 1e3, "kV", { ucum: "kV", ifc: ["ELECTRICVOLTAGEUNIT", "KILO VOLT"], aliases: ["kv", "KV"] }),
  unit2("ohm", "Ohms", RESISTANCE, 1, "Ω", { ucum: "Ohm", ifc: ["ELECTRICRESISTANCEUNIT", "OHM"], aliases: ["Ω", "ohms", "Ohm"] }),
  unit2("ohm/kft", "Ohms per 1,000 ft", RESISTANCE_PER_LENGTH, 1 / (1e3 * FT), "Ω/kft", { aliases: ["Ω/kft", "ohm_per_kft", "ohms/kft", "ohm/1000ft"] }),
  unit2("ohm/km", "Ohms per kilometre", RESISTANCE_PER_LENGTH, 1e-3, "Ω/km", { ucum: "Ohm/km", aliases: ["Ω/km", "ohms/km"] }),
  unit2("Hz", "Hertz", FREQUENCY, 1, "Hz", { ucum: "Hz", ifc: ["FREQUENCYUNIT", "HERTZ"], aliases: ["hz", "hertz"] }),
  unit2("K", "Kelvin", TEMPERATURE, 1, "K", { ucum: "K", ifc: ["THERMODYNAMICTEMPERATUREUNIT", "KELVIN"], aliases: ["kelvin"] }),
  unit2("degC", "Degrees Celsius", TEMPERATURE, 1, "°C", { offset: 273.15, ucum: "Cel", ifc: ["THERMODYNAMICTEMPERATUREUNIT", "DEGREE_CELSIUS"], aliases: ["°C", "C", "celsius"] }),
  unit2("degF", "Degrees Fahrenheit", TEMPERATURE, 5 / 9, "°F", { offset: 273.15 - 32 * 5 / 9, ucum: "[degF]", ifc: ["THERMODYNAMICTEMPERATUREUNIT", "DEGREE FAHRENHEIT"], aliases: ["°F", "F", "fahrenheit"] }),
  unit2("delta_degC", "Celsius degrees (difference)", TEMPERATURE, 1, "°C", { aliases: ["Δ°C", "delta °C"] }),
  unit2("delta_degF", "Fahrenheit degrees (difference)", TEMPERATURE, 5 / 9, "°F", { aliases: ["Δ°F", "delta °F"] }),
  unit2("lm", "Lumens", LUMINOUS, 1, "lm", { ucum: "lm", ifc: ["LUMINOUSFLUXUNIT", "LUMEN"], aliases: ["lumen", "lumens"] }),
  unit2("lx", "Lux", ILLUMINANCE, 1, "lx", { ucum: "lx", ifc: ["ILLUMINANCEUNIT", "LUX"], aliases: ["lux"] }),
  unit2("fc", "Foot-candles", ILLUMINANCE, 1 / FT2, "fc", { aliases: ["FC", "footcandles", "foot-candles"] }),
  unit2("cd", "Candelas", LUMINOUS, 1, "cd", { ucum: "cd", ifc: ["LUMINOUSINTENSITYUNIT", "CANDELA"], aliases: ["candela", "candelas"] }),
  unit2("gpm/ft2", "gpm per square foot", VELOCITY, GAL / 60 / FT2, "gpm/ft²", { aliases: ["gpm/sf", "gpm/ft^2", "gpm/ft²"] }),
  unit2("mm/min", "Millimetres per minute", VELOCITY, 1e-3 / 60, "mm/min", { ucum: "mm/min", aliases: ["L/min/m2", "L/min·m²"] }),
  unit2("gpm/psi^0.5", "gpm per root psi", K_FACTOR, GAL / 60 / Math.sqrt(PSI), "gpm/psi½", { aliases: ["gpm/psi½", "gpm/psi^1/2"] }),
  unit2("L/min/bar^0.5", "L/min per root bar", K_FACTOR, 1e-3 / 60 / Math.sqrt(BAR), "L/min/bar½", { aliases: ["L/min/bar½", "lpm/bar^0.5"] }),
  unit2("WSFU", "Water supply fixture units", DIMENSIONLESS, 1, "WSFU", { ucum: "{WSFU}", aliases: ["wsfu", "WFU", "SFU"] }),
  unit2("DFU", "Drainage fixture units", DIMENSIONLESS, 1, "DFU", { ucum: "{DFU}", aliases: ["dfu"] }),
  unit2("in/h", "Inches per hour", VELOCITY, IN / 3600, "in/h", { ucum: "[in_i]/h", aliases: ["in/hr", "iph"] }),
  unit2("mm/h", "Millimetres per hour", VELOCITY, 1e-3 / 3600, "mm/h", { ucum: "mm/h", aliases: ["mm/hr"] }),
  unit2("Pa/m", "Pascals per metre", PRESSURE_GRADIENT, 1, "Pa/m", { ucum: "Pa/m" }),
  unit2("in_wc/100ft", "Inches of water per 100 ft", PRESSURE_GRADIENT, IN_WC / (100 * FT), "in. w.c./100 ft", { aliases: ["in w.c./100 ft", "in. w.c./100 ft", "in wc/100ft", "in_wc_per_100ft"] }),
  unit2("ft_wc/100ft", "Feet of head per 100 ft", PRESSURE_GRADIENT, 12 * IN_WC / (100 * FT), "ft/100 ft", { aliases: ["ft/100ft", "ft/100 ft", "ft hd/100 ft"] }),
  unit2("psi/100ft", "psi per 100 ft", PRESSURE_GRADIENT, PSI / (100 * FT), "psi/100 ft", { aliases: ["psi/100 ft", "psi_per_100ft"] }),
  unit2("ft2/occ", "Square feet per occupant", AREA_PER_COUNT, FT2, "ft²/occ", { aliases: ["sf/occ", "SF/occ", "sf/person", "ft2/person"] }),
  unit2("m2/occ", "Square metres per occupant", AREA_PER_COUNT, 1, "m²/occ", { aliases: ["m2/person"] }),
  unit2("USD", "US dollars", CURRENCY, 1, "$", { aliases: ["$", "usd", "dollars"] }),
  unit2("W/m2", "Watts per square metre", POWER_PER_AREA, 1, "W/m²", { ucum: "W/m2", aliases: ["W/m²"] }),
  unit2("W/ft2", "Watts per square foot", POWER_PER_AREA, 1 / FT2, "W/ft²", { aliases: ["W/sf", "W/SF", "W/ft²", "watts/sf"] }),
  unit2("VA/m2", "Volt-amperes per square metre", POWER_PER_AREA, 1, "VA/m²", { aliases: ["VA/m²"] }),
  unit2("VA/ft2", "Volt-amperes per square foot", POWER_PER_AREA, 1 / FT2, "VA/ft²", { aliases: ["VA/sf", "VA/SF", "VA/ft²", "va/sf"] }),
  unit2("L/s/m2", "Litres per second per square metre", VELOCITY, 1e-3, "L/s·m²", { aliases: ["L/s·m²", "l/s/m2"] }),
  unit2("cfm/ft2", "cfm per square foot", VELOCITY, FT3 / 60 / FT2, "cfm/ft²", { aliases: ["cfm/sf", "CFM/SF", "cfm/ft²"] }),
  unit2("L/s/occ", "Litres per second per person", FLOW_PER_COUNT, 1e-3, "L/s/person", { aliases: ["L/s/person", "l/s/person"] }),
  unit2("cfm/occ", "cfm per person", FLOW_PER_COUNT, FT3 / 60, "cfm/person", { aliases: ["cfm/person", "CFM/person", "cfm/p"] }),
  // Temperature factors here are intervals, not absolute temperatures. IT Btu,
  // international foot and pound follow the definitions used above (NIST SP 811).
  unit2("K/W", "Kelvin per watt", THERMAL_RESISTANCE, 1, "K/W", { aliases: ["K per W"] }),
  unit2("h.degF/Btu", "Fahrenheit degree hours per Btu", THERMAL_RESISTANCE, 3600 * 5 / 9 / BTU, "h·°F/Btu", { aliases: ["h*F/BTU", "h F/Btu"] }),
  unit2("m2.K/W", "Square metre kelvin per watt", THERMAL_RESISTANCE_AREA, 1, "m²·K/W", { aliases: ["m2*K/W", "m2 K/W"] }),
  unit2("h.ft2.degF/Btu", "Square foot Fahrenheit degree hours per Btu", THERMAL_RESISTANCE_AREA, 3600 * FT2 * 5 / 9 / BTU, "h·ft²·°F/Btu", { aliases: ["h*ft2*F/BTU", "h ft2 F/Btu"] }),
  unit2("J/kg.K", "Joules per kilogram kelvin", SPECIFIC_HEAT, 1, "J/(kg·K)", { aliases: ["J/(kg*K)", "J/kg/K", "J/kgK"] }),
  unit2("kJ/kg.K", "Kilojoules per kilogram kelvin", SPECIFIC_HEAT, 1e3, "kJ/(kg·K)", { aliases: ["kJ/(kg*K)", "kJ/kg/K", "kJ/kgK"] }),
  unit2("Btu/lb.degF", "Btu per pound Fahrenheit degree", SPECIFIC_HEAT, BTU / (LB * 5 / 9), "Btu/(lb·°F)", { aliases: ["Btu/(lb*F)", "BTU/lb/F", "Btu/lbF"] }),
  unit2("W/m2.K", "Watts per square metre kelvin", THERMAL_TRANSMITTANCE, 1, "W/(m²·K)", { ucum: "W/(m2.K)", ifc: ["THERMALTRANSMITTANCEUNIT", "WATT PER SQUARE_METRE KELVIN"], aliases: ["W/(m2*K)", "W/m2K", "W/(m2.K)", "W/m²·K", "W/(m²*K)"] }),
  unit2("Btu/h.ft2.degF", "Btu per hour square foot Fahrenheit degree", THERMAL_TRANSMITTANCE, BTU / (3600 * FT2 * 5 / 9), "Btu/(h·ft²·°F)", { aliases: ["Btu/(hr*ft2*F)", "BTU/h/ft2/F", "Btu/(h*ft2*F)", "Btu/hr.ft2.degF"] }),
  unit2("W/m.K", "Watts per metre kelvin", THERMAL_CONDUCTIVITY, 1, "W/(m·K)", { ucum: "W/(m.K)", aliases: ["W/(m*K)", "W/mK", "W/(m.K)", "W/m·K"] }),
  unit2("Btu.in/h.ft2.degF", "Btu inch per hour square foot Fahrenheit degree", THERMAL_CONDUCTIVITY, BTU * IN / (3600 * FT2 * 5 / 9), "Btu·in/(h·ft²·°F)", { aliases: ["Btu*in/(h*ft2*F)", "BTU.in/hr.ft2.F", "Btu.in/(h.ft2.F)"] }),
  unit2("Btu/h.ft.degF", "Btu per hour foot Fahrenheit degree", THERMAL_CONDUCTIVITY, BTU / (3600 * FT * 5 / 9), "Btu/(h·ft·°F)", { aliases: ["Btu/(h*ft*F)", "BTU/h/ft/F", "Btu/hr.ft.degF"] }),
  // psychrometrics: humidity ratio (kg_w/kg_da), specific enthalpy, specific volume
  unit2("kg/kg", "Kilograms water per kilogram dry air", DIMENSIONLESS, 1, "kg/kg", { ucum: "kg/kg", aliases: ["kg_w/kg_da"] }),
  unit2("g/kg", "Grams water per kilogram dry air", DIMENSIONLESS, 1e-3, "g/kg", { ucum: "g/kg", aliases: ["g_w/kg_da"] }),
  unit2("lb/lb", "Pounds water per pound dry air", DIMENSIONLESS, 1, "lb/lb", { aliases: ["lb_w/lb_da"] }),
  unit2("gr/lb", "Grains water per pound dry air", DIMENSIONLESS, 1 / 7e3, "gr/lb", { aliases: ["grains/lb", "gr/lb_da"] }),
  unit2("J/kg", "Joules per kilogram", SPECIFIC_ENTHALPY, 1, "J/kg", { ucum: "J/kg" }),
  unit2("kJ/kg", "Kilojoules per kilogram", SPECIFIC_ENTHALPY, 1e3, "kJ/kg", { ucum: "kJ/kg" }),
  unit2("Btu/lb", "Btu per pound", SPECIFIC_ENTHALPY, BTU / LB, "Btu/lb", { aliases: ["BTU/lb", "Btu/lb_da"] }),
  unit2("m3/kg", "Cubic metres per kilogram", SPECIFIC_VOLUME, 1, "m³/kg", { ucum: "m3/kg", aliases: ["m³/kg"] }),
  unit2("ft3/lb", "Cubic feet per pound", SPECIFIC_VOLUME, FT3 / LB, "ft³/lb", { aliases: ["ft³/lb", "cf/lb"] }),
  // building energy use intensity (annual energy per floor area, coherent SI = J/m² per year)
  unit2("J/m2.yr", "Joules per square metre per year", ENERGY_PER_AREA, 1, "J/(m²·yr)", { aliases: ["J/(m2*yr)"] }),
  unit2("kWh/m2.yr", "Kilowatt-hours per square metre per year", ENERGY_PER_AREA, 36e5, "kWh/(m²·yr)", { aliases: ["kWh/(m2*yr)", "kWh/m²·yr"] }),
  unit2("kBtu/ft2.yr", "Thousand Btu per square foot per year", ENERGY_PER_AREA, 1e3 * BTU / FT2, "kBtu/(ft²·yr)", { aliases: ["kBtu/(ft2*yr)", "kBtu/ft²·yr", "kBtu/sf/yr"] }),
  // air change rate (1/s coherent SI; 1 ACH = 1/3600 s⁻¹)
  unit2("ACH", "Air changes per hour", FREQUENCY, 1 / 3600, "ACH", { aliases: ["ach", "1/h", "1/hr"] }),
  unit2("1/s", "Reciprocal seconds", FREQUENCY, 1, "1/s", { ucum: "s-1", aliases: ["s-1"] })
];
var UNITS = Object.freeze(Object.fromEntries(LIST2.map((u) => [u.code, u])));

// vendor/units/quantity.ts
var KIND_SET = new Set(KIND_IDS);
var UNIT_SET = new Set(UNIT_CODES);
var UNITS_BY_KIND = new Map(KIND_IDS.map((k) => [k, new Set(KIND_UNITS[k])]));
var KINDS_BY_UNIT = (() => {
  const out = /* @__PURE__ */ new Map();
  for (const k of KIND_IDS) for (const u of KIND_UNITS[k]) out.set(u, [...out.get(u) ?? [], k]);
  return out;
})();
function kindsOfUnit(unit3) {
  return KINDS_BY_UNIT.get(unit3) ?? [];
}
function assertFinite(value, what) {
  if (!Number.isFinite(value)) throw new UnitError("not_finite", `${what} must be a finite number, got ${value}.`);
}
function fromSI(si, unit3) {
  const u = UNITS[unit3];
  return (si - u.offset) / u.factor;
}
function convert(value, from, to2) {
  if (from === to2) return value;
  const a = UNITS[from];
  const b = UNITS[to2];
  if (!a) throw new UnitError("unknown_unit", `"${from}" is not a known unit.`);
  if (!b) throw new UnitError("unknown_unit", `"${to2}" is not a known unit.`);
  if (!sameDimension(a.dimension, b.dimension)) {
    throw new UnitError("dimension_mismatch", `${a.label} can't be converted to ${b.label.toLowerCase()} (${describeDimension(a.dimension)} vs ${describeDimension(b.dimension)}).`);
  }
  const shared = kindsOfUnit(from).some((k) => UNITS_BY_KIND.get(k)?.has(to2));
  if (!shared) throw new UnitError("kind_mismatch", `${a.label} and ${b.label.toLowerCase()} measure different things, so one can't be converted to the other.`);
  return (value * a.factor + a.offset - b.offset) / b.factor;
}
function fromCanonical(kind2, si) {
  assertFinite(si, KINDS[kind2].label);
  return si;
}
function to(quantity, unit3) {
  return fromSI(quantity, unit3);
}

// vendor/formula.ts
var FUNCTIONS = {
  if: 3,
  min: -1,
  max: -1,
  abs: 1,
  sqrt: 1,
  round: 1,
  floor: 1,
  ceil: 1,
  sin: 1,
  cos: 1,
  tan: 1,
  asin: 1,
  acos: 1,
  atan: 1,
  atan2: 2
};
var UNIT_MM = { mm: convert(1, "mm", "mm"), in: convert(1, "in", "mm"), ft: convert(1, "ft", "mm") };
var FormulaError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "FormulaError";
  }
};
function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i] ?? "";
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(src.slice(i));
      if (!m) throw new FormulaError(`"${src.slice(i, i + 8)}" is not a number`);
      i += m[0].length;
      let v = Number(m[0]);
      const unit3 = /^\s*(mm|in|ft)\b/.exec(src.slice(i));
      if (unit3) {
        v *= UNIT_MM[unit3[1] ?? "mm"] ?? 1;
        i += unit3[0].length;
      }
      out.push({ t: "num", v });
      continue;
    }
    if (/[a-z_]/i.test(c)) {
      const m = /^[a-z_][a-z0-9_]*/i.exec(src.slice(i));
      const word = m?.[0] ?? c;
      i += word.length;
      out.push(word === "and" || word === "or" || word === "not" ? { t: "op", v: word } : { t: "name", v: word });
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "<=" || two === ">=" || two === "==" || two === "!=") {
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if ("+-*/^()<>=,".includes(c)) {
      out.push({ t: "op", v: c === "=" ? "==" : c });
      i++;
      continue;
    }
    throw new FormulaError(`"${c}" can't be used in a formula`);
  }
  return out;
}
var Parser = class {
  constructor(tokens) {
    __publicField(this, "tokens", tokens);
    __publicField(this, "i", 0);
  }
  parse() {
    if (this.tokens.length === 0) throw new FormulaError("The formula is empty");
    const node = this.or();
    if (this.i < this.tokens.length) throw new FormulaError(`Unexpected "${this.tokens[this.i]?.v}"`);
    return node;
  }
  peek(v) {
    const t = this.tokens[this.i];
    return t?.t === "op" && t.v === v;
  }
  take(v) {
    if (!this.peek(v)) return false;
    this.i++;
    return true;
  }
  or() {
    let left = this.and();
    while (this.take("or")) left = { kind: "binary", op: "or", left, right: this.and() };
    return left;
  }
  and() {
    let left = this.not();
    while (this.take("and")) left = { kind: "binary", op: "and", left, right: this.not() };
    return left;
  }
  not() {
    if (this.take("not")) return { kind: "unary", op: "not", arg: this.not() };
    return this.compare();
  }
  compare() {
    const left = this.add();
    for (const op of ["<=", ">=", "==", "!=", "<", ">"]) {
      if (this.take(op)) return { kind: "binary", op, left, right: this.add() };
    }
    return left;
  }
  add() {
    let left = this.mul();
    for (; ; ) {
      if (this.take("+")) left = { kind: "binary", op: "+", left, right: this.mul() };
      else if (this.take("-")) left = { kind: "binary", op: "-", left, right: this.mul() };
      else return left;
    }
  }
  mul() {
    let left = this.unary();
    for (; ; ) {
      if (this.take("*")) left = { kind: "binary", op: "*", left, right: this.unary() };
      else if (this.take("/")) left = { kind: "binary", op: "/", left, right: this.unary() };
      else return left;
    }
  }
  unary() {
    if (this.take("-")) return { kind: "unary", op: "-", arg: this.unary() };
    if (this.take("+")) return this.unary();
    return this.pow();
  }
  pow() {
    const base = this.primary();
    if (this.take("^")) return { kind: "binary", op: "^", left: base, right: this.unary() };
    return base;
  }
  primary() {
    const t = this.tokens[this.i];
    if (!t) throw new FormulaError("The formula ends too soon");
    if (t.t === "num") {
      this.i++;
      return { kind: "num", value: t.v };
    }
    if (t.t === "name") {
      this.i++;
      if (t.v === "true") return { kind: "num", value: 1 };
      if (t.v === "false") return { kind: "num", value: 0 };
      if (this.take("(")) {
        if (!(t.v in FUNCTIONS)) throw new FormulaError(`${t.v}() is not a formula function (use ${Object.keys(FUNCTIONS).join(", ")})`);
        const fn = t.v;
        const args = [];
        if (!this.peek(")")) {
          do
            args.push(this.or());
          while (this.take(","));
        }
        if (!this.take(")")) throw new FormulaError(`${fn}( is missing its closing bracket`);
        const arity = FUNCTIONS[fn];
        if (arity >= 0 && args.length !== arity) throw new FormulaError(`${fn}() takes ${arity} value${arity === 1 ? "" : "s"}`);
        if (arity < 0 && args.length === 0) throw new FormulaError(`${fn}() needs at least one value`);
        return { kind: "call", fn, args };
      }
      return { kind: "name", name: t.v };
    }
    if (this.take("(")) {
      const inner = this.or();
      if (!this.take(")")) throw new FormulaError("A bracket is not closed");
      return inner;
    }
    throw new FormulaError(`Unexpected "${t.v}"`);
  }
};
var parsed = /* @__PURE__ */ new Map();
function parseFormula(src) {
  const hit = parsed.get(src);
  if (hit) return hit;
  const node = new Parser(tokenize(src)).parse();
  if (parsed.size > 5e3) parsed.clear();
  parsed.set(src, node);
  return node;
}
var RAD = Math.PI / 180;

// vendor/parts.ts
var elementValues = Object.values;
function typicalOfGroup(elements, groupId) {
  if (!groupId) return null;
  const record = elements[groupId];
  if (record?.kind !== "organization" || record.deleted || record.entry.type !== "group") return null;
  const spec = record.entry.typical;
  return spec ? { groupId, spec } : null;
}
function typicalOf(elements, el) {
  return el ? typicalOfGroup(elements, el.groupId) : null;
}
function copyPoint(spec, copy, p) {
  const v = copyVector(copy, { x: p.x - spec.basePoint.x, y: p.y - spec.basePoint.y });
  return { x: spec.basePoint.x + v.x + copy.offset.x, y: spec.basePoint.y + v.y + copy.offset.y };
}
function copyVector(copy, v) {
  return rotatePlanVector({
    x: copy.mirror?.axis === "x" ? -v.x : v.x,
    y: copy.mirror?.axis === "y" ? -v.y : v.y
  }, copy.rotationDeg);
}
function virtualCopyId(groupId, instance, elementId) {
  return instance.copy ? `${groupId}#${instance.mark}/${elementId}` : elementId;
}
function partBaseMm(model, part) {
  const level = model.elements[part.levelId];
  return (level?.kind === "level" ? level.elevationMm : 0) + part.offsetMm;
}
function partDefinition(groupName, fields) {
  return { ...fields, familyName: groupName };
}
function partToWorld(part, local) {
  const q = rotatePlanVector(local, part.rotationDeg);
  return { x: part.position.x + q.x, y: part.position.y + q.y };
}
function resolveDim(def, values, d) {
  if (typeof d === "number") return d;
  throw new Error("Only literal millimetres accepted in Tideglass box parts");
}
function resolveGeometry(def, values = {}) {
  if (def.model) throw new Error("Only authored box parts supported");
  const r = (d) => resolveDim(def, values, d);
  const v3 = (t) => [r(t[0]), r(t[1]), r(t[2])];
  return def.geometry.map((p) => {
    const mat = p.material !== void 0 ? { material: p.material } : {};
    if (p.kind === "box") return { kind: "box", center: v3(p.center), size: v3(p.size), ...mat };
    throw new Error("Only authored boxes supported");
  });
}
function partPrimitives(type, part) {
  try {
    return { prims: resolveGeometry(type.definition, part.values) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
function partPieces(el, drawn, z, mount) {
  const world = (x, y) => partToWorld(el, { x, y });
  const pieces = [];
  const prims = [];
  for (const prim of drawn) {
    if (prim.kind !== "box") throw new Error("Only authored boxes supported");
    prims.push(...mountedGeometry([prim], mount));
  }
  for (const prim of prims) {
    if (prim.kind === "box") {
      const [cx, cy, cz] = prim.center;
      const [sx, sy, sz] = prim.size;
      if (!(sx > 0 && sy > 0 && sz > 0)) continue;
      const outline = [world(cx - sx / 2, cy - sy / 2), world(cx + sx / 2, cy - sy / 2), world(cx + sx / 2, cy + sy / 2), world(cx - sx / 2, cy + sy / 2)];
      pieces.push(prismConvex(outline, z + cz - sz / 2, z + cz + sz / 2));
    }
  }
  return pieces;
}

// vendor/moves.ts
function linkedMoveBounds(sources, complete = false) {
  const rows = [];
  for (const source of sources) for (const item of source.elements) {
    const b = item.box;
    const row = { id: source.modelId + "/" + item.globalId, revision: source.revision ?? source.version };
    rows.push(Array.isArray(b) && b.length === 6 && b.every(Number.isFinite) ? { ...row, bound: { min: p3(b[0], b[1], b[2]), max: p3(b[3], b[4], b[5]) } } : row);
  }
  if (complete) {
    for (const s of sources) if (!s.elements.length) {
      rows.push(s.verifiedEmpty ? { id: s.modelId, revision: s.revision ?? s.version, emptySource: true } : { id: s.modelId + "/$unloaded", revision: s.revision ?? s.version });
    }
  } else {
    const empty = sources.filter((s) => s.elements.length === 0).map((s) => [s.modelId, s.revision ?? s.version ?? null]);
    rows.push({ id: "$linked-inventory", ...empty.length ? { revision: sha256HexOf(canonicalJson(empty)) } : {} });
  }
  return rows;
}
var byCodePoint = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function isMoveAnswerCurrent(a, b) {
  return a.basis.modelId === b.basis.modelId && a.basis.revision === b.basis.revision && a.basis.moveKey === b.basis.moveKey && a.basis.geometryKey === b.basis.geometryKey;
}
var unknown = (reason, residency) => ({ pieces: [], grade: "unknown", reason, residency });
var finite = (v) => [v.x, v.y, v.z].every(Number.isFinite);
var valid = (c) => c.points.length >= 4 && c.normals.length >= 3 && c.edges.length >= 3 && [...c.points, ...c.normals, ...c.edges].every(finite);
function parts(pieces, grade, reason) {
  return pieces.length && pieces.every(valid) ? { pieces, grade, reason } : unknown("invalid-or-empty-solid");
}
function translate(c, direction, s) {
  return { ...c, points: c.points.map((p) => p3(p.x + s * direction.x, p.y + s * direction.y, p.z + s * direction.z)) };
}
function axisOf(part, local) {
  const [a, b, c] = mountPoint(part.mount, local), n = Math.hypot(a, b, c);
  if (!Number.isFinite(n) || n === 0) return null;
  const xy = partToWorld({ position: { x: 0, y: 0 }, rotationDeg: part.rotationDeg }, { x: a / n, y: b / n });
  return p3(xy.x, xy.y, c / n);
}
var nonphysical = /* @__PURE__ */ new Set([
  "level",
  "part_type",
  "element_type",
  "view",
  "view_template",
  "sheet",
  "tag",
  "dimension",
  "viewport",
  "drawing_item",
  "grid",
  "room",
  "space",
  "zone",
  "space_separator",
  "reference_plane",
  "mounting_plane",
  "mep_system",
  "service_link",
  // Typed model metadata: service sizing records/demand anchors, project coordinate datums,
  // records of decisions/lifecycle, and an underlay drawn as a 2-D reference only. No
  // inference from an id, missing body, or class prefix (an electrical panel is a Part).
  "service_catalog",
  "load_point",
  "site",
  "organization",
  "determination",
  "rule",
  "divergence",
  "construction_stage",
  "issued_artifact",
  "submittal",
  "question",
  "drawing_underlay"
]);
function outerCylinder(p) {
  const n = p.points.length / 2;
  const points = [];
  for (let k = 0; k < 2; k++) {
    const ring = p.points.slice(n * k, n * (k + 1));
    const center = p3(0, 0, 0);
    const sum = ring.reduce((s, q) => p3(s.x + q.x, s.y + q.y, s.z + q.z), center);
    const c = p3(sum.x / n, sum.y / n, sum.z / n), f = (1 + 1e-12) / Math.cos(Math.PI / n);
    for (const q of ring) points.push(p3(c.x + (q.x - c.x) * f, c.y + (q.y - c.y) * f, c.z + (q.z - c.z) * f));
  }
  return { ...p, points };
}
function body(m, e, byName, obstacle, levels) {
  const els = m.elements;
  if (e.kind === "part") {
    const t = els[e.typeId];
    if (e.planned || t?.kind !== "part_type" || els[e.levelId]?.kind !== "level") return unknown("part-placement-or-type-missing");
    const def = t.definition;
    if (e.curbMm !== void 0 && e.curbMm !== 0) return unknown("part-curb-not-bounded");
    if (e.mount !== void 0 && !PART_MOUNTS.includes(e.mount)) return unknown("unknown-part-mount");
    const intake = e.intakes || def.connectors?.some((c) => c.intake);
    if (def.model || intake) return unknown("unsupported-modeled-or-intake-body");
    const r = partPrimitives(t, e);
    if ("error" in r || !r.prims.length) return unknown("unresolved-primitives");
    let exact = true;
    const pieces = [];
    for (const prim of r.prims) {
      const [piece] = partPieces(e, [prim], partBaseMm(m, e), e.mount);
      if (!piece) return unknown("invalid-native-primitive");
      if (prim.kind !== "box") exact = false;
      pieces.push(prim.kind === "cylinder" ? outerCylinder(piece) : piece);
    }
    return parts(pieces, exact ? "exact" : "outer", exact ? "placed-boxes" : "circumscribed-or-hulled-primitive");
  }
  return unknown("unsupported-game-record");
}
function copiedBody(source, spec, copy) {
  if (!source.pieces.length) return source;
  const point = (p) => ({ ...copyPoint(spec, copy, p), z: p.z });
  const vector = (p) => ({ ...copyVector(copy, p), z: p.z });
  const pieces = source.pieces.map((c) => ({
    points: c.points.map(point),
    normals: c.normals.map(vector),
    edges: c.edges.map(vector)
  }));
  return pieces.every(valid) ? { ...source, pieces } : unknown("invalid-typical-transform");
}
function checkStraightMove(model, spec, links) {
  return checkTravel(model, spec, links, model.elements[spec.partId]);
}
function checkTravel(model, spec, links, movers) {
  const obstacleBodies = [];
  const native = elementValues(model.elements).sort((a, b) => byCodePoint(a.id, b.id));
  const levels = native.filter((e) => e.kind === "level");
  const elevations = /* @__PURE__ */ new Map();
  for (const level of levels) elevations.set(level.name, elevations.has(level.name) ? null : level.elevationMm);
  const byName = (name) => elevations.get(name) ?? null;
  const read = (e, obstacle) => {
    try {
      return body(model, e, byName, obstacle, levels);
    } catch {
      return unknown("geometry-unavailable");
    }
  };
  const moving = movers?.kind === "part" ? read(movers, false) : unknown("missing-moving-part");
  for (const e of native) {
    if (nonphysical.has(e.kind)) continue;
    const typical = typicalOf(model.elements, e);
    if (e.id === spec.partId && !typical?.spec.copies.length) continue;
    const original = read(e, true);
    if (e.id !== spec.partId) obstacleBodies.push([e.id, original]);
    if (!typical) continue;
    for (const copy of typical.spec.copies) {
      const id = virtualCopyId(typical.groupId, { mark: copy.mark, copy }, e.id);
      obstacleBodies.push([id, copiedBody(original, typical.spec, copy)]);
    }
  }
  for (const l of links) {
    if (l.emptySource && !l.bound) continue;
    const b = l.bound;
    const ok = b && finite(b.min) && finite(b.max) && b.max.x > b.min.x && b.max.y > b.min.y && b.max.z > b.min.z;
    obstacleBodies.push([l.id, ok ? parts([boxConvex(b)], "outer", "host-world-outer-bound") : unknown("no-trusted-link-bound")]);
  }
  const hash = (v) => sha256HexOf(canonicalJson(v));
  const basis = {
    modelId: model.modelId,
    revision: Number(model.revision),
    moveKey: hash(spec),
    geometryKey: hash([moving, obstacleBodies, links]),
    contact: "closed",
    toleranceMm: 0
  };
  const note = (id, reason) => {
    const e = model.elements[id], t = e?.kind === "part" ? model.elements[e.typeId] : void 0;
    return t?.kind === "part_type" && t.definition.visualAsset ? reason + "; render-asset-not-swept" : reason;
  };
  const massing = native.filter((e) => e.kind === "site" && e.visualContext?.surroundingMassing?.length).map((e) => ({ id: e.id + "/context-massing", grade: "reference", reason: "site-context-massing-not-swept" }));
  const coverage = [{ id: spec.partId, grade: moving.grade, reason: note(spec.partId, moving.reason) }];
  const fail = (reason) => ({
    state: "not-proven",
    contacts: [],
    unresolved: [spec.partId],
    unresolvedEvidence: [{ obstacleId: spec.partId, reason, earliestPossibleMm: 0, possibleSpanMm: null }],
    prefix: { distanceMm: 0, includesLimit: false, limits: [{ kind: "uncertainty", obstacleId: spec.partId }] },
    firstContactMm: null,
    clearBeforeMm: 0,
    coverage: [...coverage, { id: spec.partId, grade: "unknown", reason }],
    basis
  });
  if (spec.kind !== "slide") return fail("unsupported-path");
  const dir = movers?.kind === "part" ? axisOf(movers, spec.localAxis) : null;
  const length = Math.abs(spec.toMm - spec.fromMm);
  if (!dir || !finite(dir) || !Number.isFinite(length) || moving.grade === "unknown") return fail("invalid-or-unresolved-move");
  const delta = spec.toMm >= spec.fromMm ? dir : p3(-dir.x, -dir.y, -dir.z);
  const start = moving.pieces.map((c) => translate(c, dir, spec.fromMm));
  const swept = aabbOfPoints(start.flatMap((c) => [...c.points, ...translate(c, delta, length).points]));
  const contacts = [], unresolved = [];
  const unresolvedEvidence = [];
  for (const [id, o] of obstacleBodies) {
    coverage.push({ id, grade: o.grade, reason: note(id, o.reason) });
    if (o.grade === "reference") continue;
    if (o.grade === "unknown") {
      unresolved.push(id);
      unresolvedEvidence.push({ obstacleId: id, reason: o.reason, earliestPossibleMm: 0, possibleSpanMm: null });
      continue;
    }
    const spans = [];
    for (const b of o.pieces) {
      const box = aabbOfPoints(b.points);
      if (!aabbOverlap(box, swept)) continue;
      for (const a of start) {
        const span = slideContactInterval(a, b, delta, length);
        if (span) spans.push(span);
      }
    }
    if (!spans.length) continue;
    spans.sort((a, b) => a[0] - b[0]);
    if (o.grade !== "exact" || moving.grade !== "exact") {
      const span = spans[0];
      unresolved.push(id);
      unresolvedEvidence.push({
        obstacleId: id,
        reason: o.grade !== "exact" ? o.reason : "moving-body-is-outer",
        earliestPossibleMm: span[0],
        possibleSpanMm: span
      });
      continue;
    }
    const merged = [];
    for (const [lo, hi] of spans) {
      const last = merged.at(-1);
      if (last && lo <= last[1]) last[1] = Math.max(last[1], hi);
      else merged.push([lo, hi]);
    }
    for (const [enterMm, exitMm] of merged) contacts.push({ obstacleId: id, enterMm, exitMm });
  }
  contacts.sort((a, b) => a.enterMm - b.enterMm || byCodePoint(a.obstacleId, b.obstacleId));
  const first = contacts[0]?.enterMm;
  unresolvedEvidence.sort((a, b) => a.earliestPossibleMm - b.earliestPossibleMm || byCodePoint(a.obstacleId, b.obstacleId));
  const uncertainty = unresolvedEvidence[0]?.earliestPossibleMm ?? Infinity;
  const distanceMm = Math.min(first ?? length, uncertainty);
  const witnessIds = [...new Set(contacts.filter((c) => c.enterMm === distanceMm).map((c) => c.obstacleId))];
  const uncertaintyIds = [...new Set(unresolvedEvidence.filter((o) => o.earliestPossibleMm === distanceMm).map((o) => o.obstacleId))];
  const limits = [
    ...witnessIds.map((obstacleId) => ({ kind: "witness", obstacleId })),
    ...uncertaintyIds.map((obstacleId) => ({ kind: "uncertainty", obstacleId }))
  ];
  return {
    state: first !== void 0 ? "blocked" : unresolved.length ? "not-proven" : "clear",
    contacts,
    unresolved,
    unresolvedEvidence,
    prefix: { distanceMm, includesLimit: limits.length === 0, limits },
    firstContactMm: first !== void 0 && first <= uncertainty ? first : null,
    clearBeforeMm: distanceMm,
    coverage: [...coverage, ...massing],
    basis
  };
}

// vendor/simple-beam.ts
var SimpleBeamInputError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "SimpleBeamInputError";
  }
};
function simpleBeam(input) {
  const L = input.span;
  const w = input.uniform;
  const loads = [...input.pointLoads ?? []].sort((a, b) => a.at - b.at);
  if (!(L > 0)) throw new SimpleBeamInputError("A simple beam needs a span longer than zero");
  const E = input.elasticModulus;
  const I = input.momentOfInertia;
  if (E === void 0 !== (I === void 0)) {
    throw new SimpleBeamInputError(E === void 0 ? "Deflection needs the modulus of elasticity (E) as well as the moment of inertia (I). Give both, or neither to skip deflection" : "Deflection needs the moment of inertia (I) as well as the modulus of elasticity (E). Give both, or neither to skip deflection");
  }
  if (E !== void 0 && !(Number.isFinite(E) && E > 0)) throw new SimpleBeamInputError("The modulus of elasticity (E) must be a finite number greater than zero");
  if (I !== void 0 && !(Number.isFinite(I) && I > 0)) throw new SimpleBeamInputError("The moment of inertia (I) must be a finite number greater than zero");
  const EI = E !== void 0 && I !== void 0 ? E * I : void 0;
  if (EI !== void 0 && !(Number.isFinite(EI) && EI > 0)) throw new SimpleBeamInputError("The flexural rigidity (E·I) must be finite and greater than zero");
  for (const p of loads) {
    if (p.at < 0 || p.at > L) throw new SimpleBeamInputError(`A point load${p.label ? ` (${p.label})` : ""} sits ${to(p.at, "ft").toFixed(2)} ft from the start, outside the ${to(L, "ft").toFixed(2)} ft span`);
  }
  let rEnd = w * L / 2;
  let rStart = w * L / 2;
  for (const p of loads) {
    rStart += p.load * (L - p.at) / L;
    rEnd += p.load * p.at / L;
  }
  const momentAt = (x) => {
    let m = rStart * x - w * x * x / 2;
    for (const p of loads) if (p.at < x) m -= p.load * (x - p.at);
    return m;
  };
  const breaks = [0, ...loads.map((p) => p.at), L];
  let best = { m: 0, x: 0 };
  const consider = (x) => {
    const m = momentAt(x);
    if (Math.abs(m) > Math.abs(best.m)) best = { m, x };
  };
  for (let i = 0; i < breaks.length - 1; i++) {
    const x0 = breaks[i] ?? 0;
    const x1 = breaks[i + 1] ?? L;
    consider(x0);
    let applied = 0;
    for (const p of loads) if (p.at <= x0) applied += p.load;
    const v0 = rStart - w * x0 - applied;
    if (w !== 0) {
      const xs = x0 + v0 / w;
      if (xs > x0 && xs < x1) consider(xs);
    }
  }
  consider(L);
  const deflection = EI !== void 0 ? peakDeflection(L, w, loads, EI, rStart) : null;
  return {
    startReaction: fromCanonical("force", rStart),
    endReaction: fromCanonical("force", rEnd),
    maxMoment: fromCanonical("moment", best.m),
    maxMomentAt: fromCanonical("length", best.x),
    utilisation: input.allowableMoment !== void 0 && input.allowableMoment > 0 ? Math.abs(best.m) / input.allowableMoment : null,
    ...deflection ? { maxDeflection: fromCanonical("length", deflection.v), maxDeflectionAt: fromCanonical("length", deflection.x) } : {}
  };
}
function peakDeflection(L, w, loads, EI, rStart) {
  const deflectionAt = (x) => {
    let v = w * x * (L ** 3 - 2 * L * x * x + x ** 3) / 24;
    for (const p of loads) {
      const a = p.at;
      const b = L - a;
      if (x <= a) v += p.load * b * x * (L * L - b * b - x * x) / (6 * L);
      else {
        const u = L - x;
        v += p.load * a * u * (L * L - a * a - u * u) / (6 * L);
      }
    }
    const result = v / EI;
    if (!Number.isFinite(result)) throw new SimpleBeamInputError("The calculated deflection is not representable as a finite number");
    return result;
  };
  const slopeAt = (x) => {
    let t = w * (L ** 3 - 6 * L * x * x + 4 * x ** 3) / 24;
    for (const p of loads) {
      const a = p.at;
      const b = L - a;
      if (x <= a) t += p.load * b * (L * L - b * b - 3 * x * x) / (6 * L);
      else {
        const u = L - x;
        t -= p.load * a * (L * L - a * a - 3 * u * u) / (6 * L);
      }
    }
    return t;
  };
  let best = { v: 0, x: 0 };
  const consider = (x) => {
    const v = deflectionAt(x);
    if (Math.abs(v) > Math.abs(best.v)) best = { v, x };
  };
  const breaks = [0, ...loads.map((p) => p.at), L];
  for (let i = 0; i < breaks.length - 1; i++) {
    const x0 = breaks[i] ?? 0;
    const x1 = breaks[i + 1] ?? L;
    consider(x0);
    if (!(x1 > x0)) continue;
    let sumP = 0;
    let sumPa = 0;
    for (const p of loads) {
      if (p.at <= x0) {
        sumP += p.load;
        sumPa += p.load * p.at;
      }
    }
    const qa = -w / 2;
    const qb = rStart - sumP;
    const qc = sumPa;
    const zeros = quadraticRoots(qa, qb, qc);
    const knots = [x0, ...zeros.filter((z) => z > x0 && z < x1).sort((p, q) => p - q), x1];
    for (let k = 0; k < knots.length - 1; k++) {
      let lo = knots[k] ?? x0;
      let hi = knots[k + 1] ?? x1;
      let tLo = slopeAt(lo);
      const tHi = slopeAt(hi);
      if (tLo === 0) {
        consider(lo);
        continue;
      }
      if (tHi === 0) {
        consider(hi);
        continue;
      }
      if (tLo > 0 === tHi > 0) continue;
      for (let n = 0; n < 200; n++) {
        const mid = (lo + hi) / 2;
        if (!(mid > lo && mid < hi)) break;
        const tMid = slopeAt(mid);
        if (tMid === 0) {
          lo = hi = mid;
          break;
        }
        if (tMid > 0 === tLo > 0) {
          lo = mid;
          tLo = tMid;
        } else hi = mid;
      }
      consider((lo + hi) / 2);
    }
  }
  consider(L);
  return best;
}
function quadraticRoots(a, b, c) {
  if (a === 0) return b === 0 ? [] : [-c / b];
  if (b === 0 && c === 0) return [0];
  const scale2 = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
  if (!(scale2 > 0) || !Number.isFinite(scale2)) return [];
  const as = a / scale2;
  const bs = b / scale2;
  const cs = c / scale2;
  const discriminant = bs * bs - 4 * as * cs;
  if (discriminant < 0) return [];
  const rootDiscriminant = Math.sqrt(discriminant);
  if (rootDiscriminant === 0) return [-bs / (2 * as)];
  const q = -0.5 * (bs + (bs >= 0 ? rootDiscriminant : -rootDiscriminant));
  if (q === 0) return [-bs / (2 * as)];
  return [q / as, cs / q];
}

// vendor/kit/materials.ts
var FEEL = {
  fluid: { material: "water", tuning: { softness: 0.7, density: 0.68, memory: 0.4, flow: 0.88, settle: 0.56, agitation: 0.08, cohesion: 0.72, intensity: 0.72 } },
  soft: { material: "gel", tuning: { softness: 0.82, density: 0.7, memory: 0.7, flow: 0.32, settle: 0.6, agitation: 0.04, cohesion: 0.8, intensity: 0.7 } },
  fibre: { material: "gel", tuning: { softness: 0.55, density: 0.4, memory: 0.78, flow: 0.12, settle: 0.7, agitation: 0.05, cohesion: 0.76, intensity: 0.6 } },
  wood: { material: "gel", tuning: { softness: 0.3, density: 0.6, memory: 0.9, flow: 0.06, settle: 0.82, agitation: 0.02, cohesion: 0.9, intensity: 0.5 } },
  hard: { material: "gel", tuning: { softness: 0.1, density: 0.9, memory: 1, flow: 0.02, settle: 0.95, agitation: 0.01, cohesion: 1, intensity: 0.4 } }
};
var SAND = { material: "sand", tuning: { softness: 0.78, density: 0.76, memory: 0.2, flow: 0.32, settle: 0.9, agitation: 0.025, cohesion: 0.12, intensity: 0.78 } };
var SLIP = { material: "water", tuning: { softness: 0.62, density: 0.8, memory: 0.5, flow: 0.66, settle: 0.7, agitation: 0.04, cohesion: 0.92, intensity: 0.66 } };
var OAK = "architecture.wood_oak";
var GLASS = "architecture.clear_glazing";
var BRICK = "architecture.brick_red";
var LIME = "architecture.limestone";
var ROWS = [
  ["water", "water", null, "#acd0b9", 1e3, 1, "fluid", "none", "water"],
  ["silt", "silt", null, "#a99b7b", 1700, 1, "soft", "none", "earth"],
  ["clay", "raw clay", null, "#bd9279", 1800, 1, "soft", "block", "clay"],
  ["limestone", "limestone", LIME, "#d9d5bd", 2500, 1, "hard", "block", "limestone"],
  ["withies", "willow withies", null, "#a8a17b", 500, 0.45, "fibre", "none", "willow"],
  ["reeds", "reed", null, "#c8dfb0", 300, 0.4, "fibre", "none", "reed"],
  ["timber", "oak", OAK, "#b8956f", 750, 1, "wood", "block", "wood"],
  ["seeds", "seed", null, "#827952", 700, 0.6, "soft", "none", "seed"],
  ["feather", "feather", null, "#f4f6ec", 30, 0.3, "fibre", "none", "feather"],
  ["ice", "ice", null, "#c8e1d9", 917, 1, "hard", "none", "water"],
  ["light", "light", null, "#f3d48a", 0, 0, "soft", "none", "light"],
  ["sand", "sand", null, "#d9c99d", 1600, 1, "fluid", "none", "silica"],
  ["ice-block", "ice", null, "#c8e1d9", 917, 1, "hard", "block", "water"],
  ["brick", "fired clay", BRICK, "#b98169", 1920, 1, "hard", "block", "clay"],
  ["mortared-brick", "brick and mortar", BRICK, "#b19b83", 1900, 1, "hard", "block", "clay-earth"],
  ["wattle", "wattle", null, "#ac9b73", 450, 0.6, "fibre", "panel", "willow"],
  ["daub-wall", "daub", null, "#bdad8d", 1500, 1, "wood", "panel", "willow-earth"],
  ["thatch", "thatch", null, "#c8cb92", 200, 1, "fibre", "panel", "reed"],
  ["plank", "oak", OAK, "#b8956f", 750, 1, "wood", "board", "wood"],
  ["bridge-section", "oak", OAK, "#b8956f", 750, 0.85, "wood", "board", "wood"],
  ["planted-bed", "planted soil", "civil.turf_lawn", "#a7af7c", 1500, 1, "soft", "none", "earth-seed"],
  ["sapling", "willow", "civil.foliage_shrub", "#a9c394", 600, 0.1, "fibre", "none", "willow"],
  ["paper-swan", "paper", null, "#f4f6ec", 700, 0.05, "fibre", "sheet", "feather-water"],
  ["lantern", "cane", null, "#e8d395", 400, 0.08, "fibre", "panel", "reed-light"],
  ["glass", "glass", GLASS, "#b5d3c3", 2500, 1, "hard", "sheet", "silica"],
  ["pocket-garden", "glass", GLASS, "#bdd2a6", 2500, 0.15, "hard", "bowl", "glass-earth-seed"],
  ["path-stones", "limestone", LIME, "#d9d5bd", 2500, 1, "hard", "block", "limestone"],
  ["slip", "clay slip", null, "#c4a18a", 1700, 1, "fluid", "none", "clay-water"],
  ["clay-bowl", "raw clay", null, "#bd9279", 1800, 0.18, "soft", "bowl", "clay-water"],
  ["fired-bowl", "fired clay", null, "#b98169", 1900, 0.18, "hard", "bowl", "clay-water"],
  ["water-bowl", "fired clay", null, "#b4b79a", 1900, 0.18, "hard", "bowl", "clay-water"],
  ["shelter-panel", "thatch", null, "#b8bb8c", 350, 1, "wood", "panel", "reed-wood"],
  ["basket", "cane", null, "#ac9b73", 450, 0.1, "fibre", "bowl", "willow"],
  ["reed-mat", "cane", null, "#c8cb92", 300, 0.9, "fibre", "sheet", "reed"],
  ["raft", "reed", null, "#b1bb8e", 400, 0.8, "wood", "panel", "reed-wood"],
  ["garden-path", "limestone", LIME, "#c2bca4", 2200, 1, "hard", "block", "limestone-earth"],
  ["planted-basket", "cane", null, "#b1c493", 600, 0.2, "fibre", "bowl", "willow"],
  ["glow-pebble", "glass", GLASS, "#dfd7a6", 2500, 1, "hard", "block", "silica-light"]
];
var squishyOf = (id, feel, density) => {
  const base = id === "sand" ? SAND : id === "slip" ? SLIP : FEEL[feel];
  return base.material === "gel" ? { material: "gel", tuning: { ...base.tuning, density: Math.round(Math.min(1, Math.max(0.05, density / 2600)) * 100) / 100 } } : base;
};
var SILT_MATERIALS = Object.fromEntries(
  ROWS.map(([id, mutinyMaterial, kernelMaterial, colour, densityKgM3, fill, feel, stock, substance]) => [id, { id, mutinyMaterial, kernelMaterial, colour, densityKgM3, fill, feel, squishy: squishyOf(id, feel, densityKgM3), stock, substance }])
);
var KERNEL_NAMES = {
  [OAK]: "Oak Wood",
  [GLASS]: "Clear Glazing",
  [BRICK]: "Red Brick",
  [LIME]: "Architectural Limestone",
  "civil.turf_lawn": "Maintained Turf Grass / Lawn",
  "civil.foliage_shrub": "Ornamental Shrub Foliage"
};
var SUBSTANCE_PICK = { silica: "glass", wood: "plank", water: "ice-block", clay: "brick", willow: "wattle", reed: "thatch", limestone: "path-stones", "clay-water": "fired-bowl", "reed-wood": "shelter-panel" };
function materialNamed(name) {
  if (!name) return void 0;
  const n = name.trim().toLowerCase();
  const all = Object.values(SILT_MATERIALS);
  return SILT_MATERIALS[n] ?? all.find((m) => m.kernelMaterial?.toLowerCase() === n || m.kernelMaterial && KERNEL_NAMES[m.kernelMaterial]?.toLowerCase() === n || m.kernelMaterial && m.kernelMaterial.toLowerCase().endsWith(`.${n.replace(/[^a-z0-9]+/g, "_")}`)) ?? (SUBSTANCE_PICK[n] ? SILT_MATERIALS[SUBSTANCE_PICK[n]] : void 0) ?? all.find((m) => m.mutinyMaterial === n) ?? all.find((m) => m.substance === n);
}

// vendor/kit/structure.ts
var STIFFNESS = {
  glass: { E: 70, allow: 7 },
  // annealed float glass, long-duration load
  oak: { E: 11, allow: 8 },
  // along the grain
  "fired clay": { E: 15, allow: 1.5 },
  // brittle: strength governs
  limestone: { E: 30, allow: 1.5 },
  ice: { E: 9, allow: 0.5 }
};
var LEAN_N = 1e3;
var SAG_RATIO = 300;
function beamOf(p, material) {
  const m = materialNamed(material), name = m?.mutinyMaterial ?? material, s = STIFFNESS[name];
  if (!m || !s) throw new Error(`No stiffness for ${material}: add it to STIFFNESS.`);
  const span = p.length - 2 * p.inset, I = p.width * p.thick ** 3 / 12, c = p.thick / 2;
  const self = m.densityKgM3 * 9.81 * p.width * p.thick;
  const r = simpleBeam({
    span: fromCanonical("length", span),
    uniform: fromCanonical("line_load", self),
    pointLoads: [{ load: fromCanonical("force", LEAN_N), at: fromCanonical("length", span / 2), label: "a person leaning" }],
    elasticModulus: fromCanonical("stress", s.E * 1e9),
    momentOfInertia: fromCanonical("second_moment_of_area", I)
  });
  const sagMm = r.maxDeflection * 1e3, limitMm = span * 1e3 / SAG_RATIO;
  const stressMPa = r.maxMoment * c / I / 1e6, ok = sagMm <= limitMm && stressMPa <= s.allow;
  const message = ok ? `Holds: sags ${sagMm.toFixed(1)} mm of ${limitMm.toFixed(1)} allowed, ${stressMPa.toFixed(1)} of ${s.allow} MPa.` : sagMm > limitMm ? `Sags ${sagMm.toFixed(1)} mm with someone leaning: more than span/${SAG_RATIO} (${limitMm.toFixed(1)} mm).` : `${cap(name)} is stressed to ${stressMPa.toFixed(1)} MPa, over its ${s.allow} MPa.`;
  return { spanMm: Math.round(span * 1e3), sagMm, limitMm, stressMPa, allowMPa: s.allow, ok, material: name, message };
}
var cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// vendor/kit/prove.ts
var babs = (a) => a < 0n ? -a : a;
var gcd = (a, b) => {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a || 1n;
};
var Q = class _Q {
  constructor(n, d = 1n) {
    __publicField(this, "n");
    __publicField(this, "d");
    if (d === 0n) throw new Error("zero denominator");
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d);
    this.n = n / g;
    this.d = d / g;
  }
  /** A JS number taken at its shortest decimal spelling (0.5, 25.4, 1e-7): what the formula author wrote. */
  static of(x) {
    if (!Number.isFinite(x)) throw new Error(`${x} is not a finite number`);
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(x));
    if (!m) throw new Error(`can't read ${x} exactly`);
    const frac = m[3] ?? "", exp = Number(m[4] ?? 0) - frac.length;
    let n = BigInt(m[2] + frac) * (m[1] ? -1n : 1n), d = 1n;
    if (exp >= 0) n *= 10n ** BigInt(exp);
    else d = 10n ** BigInt(-exp);
    return new _Q(n, d);
  }
  add(o) {
    return new _Q(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o) {
    return new _Q(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o) {
    return new _Q(this.n * o.n, this.d * o.d);
  }
  div(o) {
    if (o.n === 0n) throw new Error("division by zero");
    return new _Q(this.n * o.d, this.d * o.n);
  }
  neg() {
    return new _Q(-this.n, this.d);
  }
  sign() {
    return this.n > 0n ? 1 : this.n < 0n ? -1 : 0;
  }
  cmp(o) {
    return this.sub(o).sign();
  }
  isZero() {
    return this.n === 0n;
  }
  toNumber() {
    return Number(this.n) / Number(this.d);
  }
  toString() {
    return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`;
  }
};
var ZERO = new Q(0n);
var ONE = new Q(1n);
var qmin = (a, b) => a.cmp(b) <= 0 ? a : b;
var qmax = (a, b) => a.cmp(b) >= 0 ? a : b;
var Affine = class _Affine {
  constructor(c, k = /* @__PURE__ */ new Map()) {
    __publicField(this, "c", c);
    __publicField(this, "k", k);
  }
  static const(c) {
    return new _Affine(c);
  }
  static v(name) {
    return new _Affine(ZERO, /* @__PURE__ */ new Map([[name, ONE]]));
  }
  isConst() {
    return this.k.size === 0;
  }
  add(o) {
    const k = new Map(this.k);
    for (const [p, q] of o.k) {
      const s = (k.get(p) ?? ZERO).add(q);
      if (s.isZero()) k.delete(p);
      else k.set(p, s);
    }
    return new _Affine(this.c.add(o.c), k);
  }
  scale(s) {
    if (s.isZero()) return _Affine.const(ZERO);
    return new _Affine(this.c.mul(s), new Map([...this.k].map(([p, q]) => [p, q.mul(s)])));
  }
  sub(o) {
    return this.add(o.scale(ONE.neg()));
  }
  neg() {
    return this.scale(ONE.neg());
  }
  eq(o) {
    return this.sub(o).isConst() && this.sub(o).c.isZero();
  }
  at(v) {
    let s = this.c;
    for (const [p, q] of this.k) {
      const x = v[p];
      if (!x) throw new Error(`no value for ${p}`);
      s = s.add(q.mul(x));
    }
    return s;
  }
  toString() {
    const t = [...this.k].map(([p, q]) => `${q.sign() < 0 ? "-" : "+"} ${babs(q.n) === q.d ? "" : `${new Q(babs(q.n), q.d)}*`}${p}`);
    return [this.c.isZero() && t.length ? "" : `${this.c}`, ...t].filter(Boolean).join(" ").replace(/^\+ /, "");
  }
};
var NotLinear = class extends Error {
  constructor(why) {
    super(why);
    this.name = "NotLinear";
  }
};
var Context = class {
  constructor(def, ranged, extra = /* @__PURE__ */ new Map()) {
    __publicField(this, "def", def);
    __publicField(this, "ranged", ranged);
    __publicField(this, "extra", extra);
    __publicField(this, "stack", []);
    __publicField(this, "fixedUsed", /* @__PURE__ */ new Set());
  }
  param(name) {
    const hit = this.extra.get(name);
    if (hit) return hit;
    const p = [...this.def.instanceParams ?? [], ...this.def.typeParams ?? []].find((x) => x.name === name);
    if (!p) throw new Error(`${name} is not a parameter or quantity`);
    if (p.formula) {
      if (this.ranged.has(name)) throw new Error(`${name} is set by its formula (${p.formula}), so it can't take a range`);
      if (this.stack.includes(name)) throw new Error(`${name}'s formula depends on itself`);
      this.stack.push(name);
      try {
        return this.formula(parseFormula(p.formula), `${name} = ${p.formula}`);
      } finally {
        this.stack.pop();
      }
    }
    if (this.ranged.has(name)) return Affine.v(name);
    const v = this.def.typeValues?.[name] ?? p.default;
    if (typeof v === "boolean") {
      this.fixedUsed.add(name);
      return Affine.const(v ? ONE : ZERO);
    }
    if (typeof v !== "number") throw new Error(`${name} has no numeric value`);
    this.fixedUsed.add(name);
    return Affine.const(Q.of(v));
  }
  dim(d, where) {
    if (typeof d === "number") return Affine.const(Q.of(d));
    if ("formula" in d) return this.formula(parseFormula(d.formula), `${where}: ${d.formula}`);
    return this.param(d.param).scale(Q.of(d.scale ?? 1)).add(Affine.const(Q.of(d.add ?? 0)));
  }
  /** Walk the kernel's parsed AST. Only +, -, unary -, constant*x, x/constant and constant-only subtrees pass. */
  formula(n, src) {
    const bad = (shape) => {
      throw new NotLinear(`${shape} in "${src}"`);
    };
    switch (n.kind) {
      case "num":
        return Affine.const(Q.of(n.value));
      case "name":
        return this.param(n.name);
      case "unary":
        return n.op === "-" ? this.formula(n.arg, src).neg() : bad("a yes/no 'not'");
      case "binary": {
        if (n.op === "+" || n.op === "-") {
          const a = this.formula(n.left, src), b = this.formula(n.right, src);
          return n.op === "+" ? a.add(b) : a.sub(b);
        }
        if (n.op === "*") {
          const a = this.formula(n.left, src), b = this.formula(n.right, src);
          if (a.isConst()) return b.scale(a.c);
          if (b.isConst()) return a.scale(b.c);
          return bad("a product of params");
        }
        if (n.op === "/") {
          const a = this.formula(n.left, src), b = this.formula(n.right, src);
          if (!b.isConst()) return bad("division by a param");
          if (b.c.isZero()) return bad("division by zero");
          return a.scale(ONE.div(b.c));
        }
        if (n.op === "^") {
          const a = this.formula(n.left, src), b = this.formula(n.right, src);
          if (a.isConst() && b.isConst() && b.c.d === 1n && babs(b.c.n) <= 16n) {
            let r = ONE;
            for (let i = 0n; i < babs(b.c.n); i++) r = r.mul(a.c);
            return Affine.const(b.c.n < 0n ? ONE.div(r) : r);
          }
          return bad("a power");
        }
        return bad(`a comparison or yes/no '${n.op}'`);
      }
      case "call": {
        const args = n.args.map((a) => this.formula(a, src));
        if (args.every((a) => a.isConst())) {
          const xs = args.map((a) => a.c);
          if (n.fn === "min") return Affine.const(xs.reduce(qmin));
          if (n.fn === "max") return Affine.const(xs.reduce(qmax));
          if (n.fn === "abs") return Affine.const(xs[0].sign() < 0 ? xs[0].neg() : xs[0]);
        }
        return bad(`${n.fn}()`);
      }
    }
  }
};
var fixOf = (sk, pointId) => {
  const f = (sk.constraints ?? []).find((k) => k.kind === "fix" && k.point === pointId);
  if (f) return { u: f.u, v: f.v };
  const p = (sk.points ?? []).find((q) => q.id === pointId);
  return p ? { u: p.u, v: p.v } : void 0;
};
function readPart(def) {
  const m = def.model;
  if (!m) throw new Error("This part type has no schema-2 model.");
  const dims = /* @__PURE__ */ new Map(), holes = [];
  const sketchOf = (f) => {
    const pr2 = (m.profiles ?? []).find((p) => p.id === f.profile);
    return { pr: pr2, sk: (m.sketches ?? []).find((k) => k.id === pr2?.sketch) };
  };
  for (const f of m.features ?? []) {
    if (f.operation !== "cut" || !String(f.id).startsWith("hole_")) continue;
    const { sk: sk2 } = sketchOf(f);
    const circle = (sk2?.entities ?? []).find((e) => e.kind === "circle");
    if (!circle) continue;
    const c = fixOf(sk2, circle.center);
    if (!c) continue;
    const name = String(f.id).slice(5).toUpperCase();
    holes.push(name);
    dims.set(`x_${name}`, c.u);
    dims.set(`y_${name}`, c.v);
    dims.set(`r_${name}`, circle.radius);
  }
  const bodies = (m.features ?? []).filter((f) => f.operation === "join");
  if (bodies.length !== 1) return { dims, holes, rectWhy: `the part has ${bodies.length} solid bodies, not one top` };
  const { pr, sk } = sketchOf(bodies[0]);
  const edges = (pr?.outer?.edges ?? []).map((id) => (sk?.entities ?? []).find((e) => e.id === id));
  if (edges.length !== 4 || edges.some((e) => e?.kind !== "line")) return { dims, holes, rectWhy: "the body's outline is not four lines" };
  const ends = edges.map((e) => [fixOf(sk, e.a), fixOf(sk, e.b)]);
  if (ends.some(([a, b]) => !a || !b)) return { dims, holes, rectWhy: "an outline point has no position" };
  return { dims, holes, ends };
}
function defaultClaims(q, edgeMm = 0) {
  const e = edgeMm ? ` - ${edgeMm}` : "";
  const ee = edgeMm ? ` + ${edgeMm}` : "";
  return q.holes.flatMap((h) => [
    `x_${h} + r_${h} <= xmax - r_${h}${e}`,
    `x_${h} - r_${h} >= xmin + r_${h}${ee}`,
    `y_${h} + r_${h} <= ymax - r_${h}${e}`,
    `y_${h} - r_${h} >= ymin + r_${h}${ee}`
  ]);
}
function quantities(def, ranged, box) {
  const q = readPart(def);
  const forms = /* @__PURE__ */ new Map();
  const ctx = new Context(def, ranged);
  const tryForm = (name, f) => {
    try {
      forms.set(name, f());
    } catch (err) {
      forms.set(name, err);
    }
  };
  for (const [name, d] of q.dims) tryForm(name, () => ctx.dim(d, name));
  const preconditions = [];
  if (q.ends) {
    let rectErr;
    const us = [], vs = [];
    try {
      for (const [a, b] of q.ends) {
        const au = ctx.dim(a.u, "outline u"), bu = ctx.dim(b.u, "outline u"), av = ctx.dim(a.v, "outline v"), bv = ctx.dim(b.v, "outline v");
        if (au.eq(bu)) {
          if (!us.some((x) => x.eq(au))) us.push(au);
        } else if (av.eq(bv)) {
          if (!vs.some((x) => x.eq(av))) vs.push(av);
        } else throw new Error("an outline edge is not axis-aligned for every param value");
      }
      if (us.length !== 2 || vs.length !== 2) throw new Error("the outline is not a rectangle");
    } catch (err) {
      rectErr = err;
    }
    if (rectErr) for (const k of ["xmin", "xmax", "ymin", "ymax"]) forms.set(k, rectErr);
    else {
      const order = (pair) => {
        const d = pair[1].sub(pair[0]);
        return box && minOverBox(d.neg(), box, 1 << 20).min.sign() > 0 ? [pair[1], pair[0]] : pair;
      };
      const [x0, x1] = order(us), [y0, y1] = order(vs);
      forms.set("xmin", x0);
      forms.set("xmax", x1);
      forms.set("ymin", y0);
      forms.set("ymax", y1);
      preconditions.push({ claim: "top has positive length (xmax > xmin)", form: x1.sub(x0) }, { claim: "top has positive width (ymax > ymin)", form: y1.sub(y0) });
    }
  } else for (const k of ["xmin", "xmax", "ymin", "ymax"]) forms.set(k, new Error(q.rectWhy ?? "no outline"));
  return { q, forms, preconditions, fixedUsed: ctx.fixedUsed };
}
var toMm = (r) => Object.fromEntries(Object.entries(r).map(([p, [a, b]]) => {
  const lo = Q.of(a).mul(Q.of(1e3)), hi = Q.of(b).mul(Q.of(1e3));
  if (lo.cmp(hi) > 0) throw new Error(`${p}: range ${a}..${b} is backwards`);
  return [p, [lo, hi]];
}));
function minOverBox(f, box, maxCorners) {
  const ps = [...f.k.keys()];
  if (2 ** ps.length > maxCorners) throw new Error(`${ps.length} params is ${2 ** ps.length} corners, over the ${maxCorners} limit`);
  let best;
  for (let mask = 0; mask < 2 ** ps.length; mask++) {
    const corner = {};
    ps.forEach((p, i) => {
      corner[p] = box[p][mask >> i & 1];
    });
    const v = f.at(corner);
    if (!best || v.cmp(best.min) < 0) best = { min: v, corner };
  }
  const closed = ps.reduce((s, p) => s.add(f.k.get(p).mul(box[p][f.k.get(p).sign() > 0 ? 0 : 1])), f.c);
  if (closed.cmp(best.min) !== 0) throw new Error("internal: corner search and closed form disagree");
  return best;
}
function claimForm(src, def, ranged, forms) {
  const node = parseFormula(src);
  if (node.kind !== "binary" || !["<", "<=", ">", ">="].includes(node.op)) throw new Error("a claim is one comparison: a <= b, a >= b, a < b or a > b");
  const extra = /* @__PURE__ */ new Map();
  const names = /* @__PURE__ */ new Set();
  const walk = (n) => {
    if (n.kind === "name") names.add(n.name);
    else if (n.kind === "unary") walk(n.arg);
    else if (n.kind === "binary") {
      walk(n.left);
      walk(n.right);
    } else if (n.kind === "call") n.args.forEach(walk);
  };
  walk(node);
  for (const n of names) {
    const f = forms.get(n);
    if (f instanceof Error) throw f;
    if (f) extra.set(n, f);
  }
  const ctx = new Context(def, ranged, extra);
  const l = ctx.formula(node.left, src), r = ctx.formula(node.right, src);
  const ge = node.op === ">" || node.op === ">=";
  return { form: ge ? l.sub(r) : r.sub(l), strict: node.op === "<" || node.op === ">" };
}
var fmtCorner = (corner, box) => {
  const all = {};
  for (const p of Object.keys(box)) all[p] = corner[p] ?? box[p][0];
  return { values: Object.fromEntries(Object.entries(all).map(([p, v]) => [p, v.toNumber() / 1e3])), valuesMm: Object.fromEntries(Object.entries(all).map(([p, v]) => [p, v.toString()])) };
};
function solveRange(form, strict, param, box) {
  const a = form.k.get(param) ?? ZERO;
  const rest = new Affine(form.c, new Map([...form.k].filter(([p]) => p !== param)));
  const m = minOverBox(rest, box, 1 << 20).min;
  let [lo, hi] = box[param];
  if (a.isZero()) return m.sign() > 0 || !strict && m.sign() === 0 ? { range: [lo, hi], why: `${param} doesn't move this claim` } : { range: null, why: `${param} doesn't move this claim; no value of it helps` };
  const bound = m.neg().div(a);
  if (a.sign() > 0) lo = qmax(lo, bound);
  else hi = qmin(hi, bound);
  if (lo.cmp(hi) > 0 || strict && lo.cmp(hi) === 0) return { range: null, why: `no value of ${param} in its range works` };
  return { range: [lo, hi], why: `${a.sign() > 0 ? `${param} >= ${bound} mm` : `${param} <= ${bound} mm`}${strict ? " (strict)" : ""}, from ${form} ${strict ? ">" : ">="} 0 with the others at their worst` };
}
function prove(def, ranges, claims, opts = {}) {
  const box = toMm(ranges), ranged = new Set(Object.keys(box)), maxCorners = opts.maxCorners ?? 1024;
  const { q, forms, preconditions } = quantities(def, ranged, box);
  const out = [];
  const decide = (claim, form, strict, extraWhy = "") => {
    const { min, corner } = minOverBox(form, box, maxCorners);
    const ok = strict ? min.sign() > 0 : min.sign() >= 0;
    const n = form.k.size;
    const worst = { ...fmtCorner(corner, box), marginMm: min.toNumber(), marginExactMm: min.toString() };
    const how = `affine in ${n} ranged param${n === 1 ? "" : "s"}; all ${2 ** n} corner${n === 0 ? "" : "s"} checked exactly (complete for affine claims)`;
    const r = {
      claim,
      proved: ok,
      form: `${form} ${strict ? ">" : ">="} 0`,
      worst,
      why: ok ? `proved: ${how}; least margin ${min.toNumber()} mm${extraWhy}` : `FAILS: ${how}; worst corner margin ${min.toNumber()} mm${extraWhy}`
    };
    if (!ok && opts.solveFor) {
      if (!ranged.has(opts.solveFor)) r.safe = { param: opts.solveFor, range: null, why: `${opts.solveFor} has no range` };
      else {
        const s = solveRange(form, strict, opts.solveFor, box);
        r.safe = { param: opts.solveFor, range: s.range ? [s.range[0].toNumber() / 1e3, s.range[1].toNumber() / 1e3] : null, why: s.why };
      }
    }
    return r;
  };
  const preOk = preconditions.map((p) => {
    const r = decide(p.claim, p.form, true);
    out.push(r);
    return r.proved;
  });
  const outlineOk = preOk.every(Boolean);
  for (const claim of claims ?? defaultClaims(q, opts.edgeMm ?? 0)) {
    try {
      const { form, strict } = claimForm(claim, def, ranged, forms);
      const usesOutline = /\b[xy](min|max)\b/.test(claim);
      if (usesOutline && !outlineOk) {
        out.push({ claim, proved: false, why: "not proved: the top's orientation (which edge is min) isn't fixed over the ranges" });
        continue;
      }
      out.push(decide(claim, form, strict));
    } catch (err) {
      const e = err;
      out.push({ claim, proved: false, why: e instanceof NotLinear || e.name === "NotLinear" ? `not proved: not linear (${e.message})` : `not proved: ${e.message}` });
    }
  }
  return out;
}

// vendor/top.json
var top_default = {
  familyName: "Trestle top",
  typeName: "Silt glass top",
  category: "generic",
  typeParams: [
    {
      name: "length",
      label: "length",
      kind: "length",
      unit: "mm"
    },
    {
      name: "width",
      label: "width",
      kind: "length",
      unit: "mm"
    },
    {
      name: "thick",
      label: "thick",
      kind: "length",
      unit: "mm"
    },
    {
      name: "inset",
      label: "inset",
      kind: "length",
      unit: "mm"
    },
    {
      name: "edge",
      label: "edge",
      kind: "length",
      unit: "mm"
    },
    {
      name: "b_nudge",
      label: "b nudge",
      kind: "length",
      unit: "mm"
    },
    {
      name: "bolt",
      label: "bolt",
      kind: "length",
      unit: "mm"
    }
  ],
  typeValues: {
    length: 1800,
    width: 700,
    thick: 40,
    inset: 250,
    edge: 120,
    b_nudge: 0,
    bolt: 12
  },
  instanceParams: [],
  connectors: [],
  geometry: [],
  symbol: [],
  tagFields: [
    "mark",
    "type_name"
  ],
  source: {
    kind: "script"
  },
  model: {
    schema: 2,
    id: "trestle_top",
    referencePlanes: [],
    sketches: [
      {
        id: "sk1",
        name: "Extrude (plan) profile",
        plane: "base",
        points: [
          {
            id: "sk1p1",
            u: -900,
            v: -350
          },
          {
            id: "sk1p2",
            u: 900,
            v: -350
          },
          {
            id: "sk1p3",
            u: 900,
            v: 350
          },
          {
            id: "sk1p4",
            u: -900,
            v: 350
          }
        ],
        entities: [
          {
            kind: "line",
            id: "sk1e1",
            a: "sk1p1",
            b: "sk1p2"
          },
          {
            kind: "line",
            id: "sk1e2",
            a: "sk1p2",
            b: "sk1p3"
          },
          {
            kind: "line",
            id: "sk1e3",
            a: "sk1p3",
            b: "sk1p4"
          },
          {
            kind: "line",
            id: "sk1e4",
            a: "sk1p4",
            b: "sk1p1"
          }
        ],
        constraints: [
          {
            kind: "fix",
            point: "sk1p1",
            u: {
              formula: "(0 + ((length) * -0.5)) + 0"
            },
            v: {
              formula: "(0 + ((width) * -0.5)) + 0"
            }
          },
          {
            kind: "fix",
            point: "sk1p2",
            u: {
              formula: "(0 + ((length) * 0.5)) + 0"
            },
            v: {
              formula: "(0 + ((width) * -0.5)) + 0"
            }
          },
          {
            kind: "fix",
            point: "sk1p3",
            u: {
              formula: "(0 + ((length) * 0.5)) + 0"
            },
            v: {
              formula: "(0 + ((width) * 0.5)) + 0"
            }
          },
          {
            kind: "fix",
            point: "sk1p4",
            u: {
              formula: "(0 + ((length) * -0.5)) + 0"
            },
            v: {
              formula: "(0 + ((width) * 0.5)) + 0"
            }
          }
        ]
      },
      {
        id: "sk3",
        name: "Extrude (plan) profile",
        plane: "base",
        points: [
          {
            id: "sk3p1",
            u: -650,
            v: -230
          }
        ],
        entities: [
          {
            kind: "circle",
            id: "sk3e1",
            center: "sk3p1",
            radius: {
              formula: "(bolt) * 0.5"
            }
          }
        ],
        constraints: [
          {
            kind: "fix",
            point: "sk3p1",
            u: {
              formula: "(-(length/2 - inset)) + 0"
            },
            v: {
              formula: "(-(width/2 - edge)) + 0"
            }
          }
        ]
      },
      {
        id: "sk5",
        name: "Extrude (plan) profile",
        plane: "base",
        points: [
          {
            id: "sk5p1",
            u: 650,
            v: -230
          }
        ],
        entities: [
          {
            kind: "circle",
            id: "sk5e1",
            center: "sk5p1",
            radius: {
              formula: "(bolt) * 0.5"
            }
          }
        ],
        constraints: [
          {
            kind: "fix",
            point: "sk5p1",
            u: {
              formula: "(length/2 - inset + b_nudge) + 0"
            },
            v: {
              formula: "(-(width/2 - edge)) + 0"
            }
          }
        ]
      },
      {
        id: "sk7",
        name: "Extrude (plan) profile",
        plane: "base",
        points: [
          {
            id: "sk7p1",
            u: 650,
            v: 230
          }
        ],
        entities: [
          {
            kind: "circle",
            id: "sk7e1",
            center: "sk7p1",
            radius: {
              formula: "(bolt) * 0.5"
            }
          }
        ],
        constraints: [
          {
            kind: "fix",
            point: "sk7p1",
            u: {
              formula: "(length/2 - inset) + 0"
            },
            v: {
              formula: "(width/2 - edge) + 0"
            }
          }
        ]
      },
      {
        id: "sk9",
        name: "Extrude (plan) profile",
        plane: "base",
        points: [
          {
            id: "sk9p1",
            u: -650,
            v: 230
          }
        ],
        entities: [
          {
            kind: "circle",
            id: "sk9e1",
            center: "sk9p1",
            radius: {
              formula: "(bolt) * 0.5"
            }
          }
        ],
        constraints: [
          {
            kind: "fix",
            point: "sk9p1",
            u: {
              formula: "(-(length/2 - inset)) + 0"
            },
            v: {
              formula: "(width/2 - edge) + 0"
            }
          }
        ]
      }
    ],
    profiles: [
      {
        id: "pr2",
        name: "Extrude (plan) profile",
        sketch: "sk1",
        outer: {
          edges: [
            "sk1e1",
            "sk1e2",
            "sk1e3",
            "sk1e4"
          ]
        }
      },
      {
        id: "pr4",
        name: "Extrude (plan) profile",
        sketch: "sk3",
        outer: {
          edges: [
            "sk3e1"
          ]
        }
      },
      {
        id: "pr6",
        name: "Extrude (plan) profile",
        sketch: "sk5",
        outer: {
          edges: [
            "sk5e1"
          ]
        }
      },
      {
        id: "pr8",
        name: "Extrude (plan) profile",
        sketch: "sk7",
        outer: {
          edges: [
            "sk7e1"
          ]
        }
      },
      {
        id: "pr10",
        name: "Extrude (plan) profile",
        sketch: "sk9",
        outer: {
          edges: [
            "sk9e1"
          ]
        }
      }
    ],
    features: [
      {
        kind: "extrude",
        id: "body_1",
        name: "Extrude (plan)",
        operation: "join",
        material: "glass",
        profile: "pr2",
        start: 720,
        end: {
          formula: "720 + (thick)"
        }
      },
      {
        kind: "extrude",
        id: "hole_a",
        name: "Extrude (plan)",
        operation: "cut",
        profile: "pr4",
        start: -2e3,
        end: 2e3
      },
      {
        kind: "extrude",
        id: "hole_b",
        name: "Extrude (plan)",
        operation: "cut",
        profile: "pr6",
        start: -2e3,
        end: 2e3
      },
      {
        kind: "extrude",
        id: "hole_c",
        name: "Extrude (plan)",
        operation: "cut",
        profile: "pr8",
        start: -2e3,
        end: 2e3
      },
      {
        kind: "extrude",
        id: "hole_d",
        name: "Extrude (plan)",
        operation: "cut",
        profile: "pr10",
        start: -2e3,
        end: 2e3
      }
    ],
    symbols: [],
    planDisplay: "model",
    types: []
  },
  clearances: [
    {
      id: "c_knee_room_left",
      name: "Knee room",
      purpose: "keep_out",
      face: "left",
      depth: 450,
      fromFloor: true
    },
    {
      id: "c_knee_room_right",
      name: "Knee room",
      purpose: "keep_out",
      face: "right",
      depth: 450,
      fromFloor: true
    }
  ]
};

// vendor/rail.model.json
var rail_model_default = {
  modelId: "tideglass-rail",
  revision: 4,
  elements: {
    L1: {
      id: "L1",
      kind: "level",
      version: 1,
      authoredRev: {},
      partition: {
        level: "*",
        zone: "*",
        discipline: "architecture"
      },
      name: "Level 1",
      elevationMm: 0
    },
    L2: {
      id: "L2",
      kind: "level",
      version: 1,
      authoredRev: {},
      partition: {
        level: "*",
        zone: "*",
        discipline: "architecture"
      },
      name: "Level 2",
      elevationMm: 4e3
    },
    "tray-type": {
      id: "tray-type",
      kind: "part_type",
      version: 1,
      authoredRev: {},
      partition: {
        level: "*",
        zone: "*",
        discipline: "architecture"
      },
      definition: {
        familyName: "Tideglass",
        typeName: "tray",
        category: "generic",
        typeParams: [],
        typeValues: {},
        instanceParams: [],
        connectors: [],
        geometry: [
          {
            kind: "box",
            center: [
              0,
              0,
              0
            ],
            size: [
              100,
              140,
              60
            ]
          }
        ],
        symbol: [
          {
            kind: "rect",
            center: [
              0,
              0
            ],
            size: [
              100,
              140
            ]
          }
        ],
        tagFields: [
          "mark"
        ],
        source: {
          kind: "builtin",
          libraryVersion: "tideglass-v1"
        }
      }
    },
    tray: {
      id: "tray",
      kind: "part",
      version: 1,
      authoredRev: {
        position: 3
      },
      partition: {
        level: "Level 1",
        zone: "Z1",
        discipline: "architecture"
      },
      typeId: "tray-type",
      levelId: "L1",
      position: {
        x: 0,
        y: 0
      },
      offsetMm: 300,
      rotationDeg: 0,
      mark: "tray",
      values: {}
    },
    "post-type": {
      id: "post-type",
      kind: "part_type",
      version: 1,
      authoredRev: {},
      partition: {
        level: "*",
        zone: "*",
        discipline: "architecture"
      },
      definition: {
        familyName: "Tideglass",
        typeName: "post",
        category: "generic",
        typeParams: [],
        typeValues: {},
        instanceParams: [],
        connectors: [],
        geometry: [
          {
            kind: "box",
            center: [
              0,
              0,
              0
            ],
            size: [
              40,
              40,
              180
            ]
          }
        ],
        symbol: [
          {
            kind: "rect",
            center: [
              0,
              0
            ],
            size: [
              40,
              40
            ]
          }
        ],
        tagFields: [
          "mark"
        ],
        source: {
          kind: "builtin",
          libraryVersion: "tideglass-v1"
        }
      }
    },
    post: {
      id: "post",
      kind: "part",
      version: 1,
      authoredRev: {
        position: 4
      },
      partition: {
        level: "Level 1",
        zone: "Z1",
        discipline: "architecture"
      },
      typeId: "post-type",
      levelId: "L1",
      position: {
        x: 160,
        y: 78
      },
      offsetMm: 300,
      rotationDeg: 0,
      mark: "post",
      values: {}
    }
  },
  connections: [],
  settings: {
    minStraightMm: 150,
    tapEndClearanceMm: 300,
    minTapSpacingMm: 600,
    connectorToleranceMm: 0.5
  }
};
export {
  beamOf,
  canonicalJson,
  checkStraightMove,
  convert,
  isMoveAnswerCurrent,
  linkedMoveBounds,
  partBaseMm,
  partDefinition,
  partPieces,
  partPrimitives,
  penetration,
  prove,
  rail_model_default as railTemplate,
  sha256HexOf,
  top_default as trestle
};
