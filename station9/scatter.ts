// N42–N44 · Scatter props simulation for Right of Way Solo XL
// Pure deterministic 60 Hz simulation in east/north/up metres. No imports.

export type PropKind = "cone" | "drum" | "pallet";

export type Sweep = {
  id: number;
  from: [number, number];
  to: [number, number];
  radius: number;
  bottom?: number;
  top?: number;
};

export type Prop = {
  id: number;
  kind: PropKind;
  east: number;
  north: number;
  up: number;
  yaw: number;
  roll: number;
  pitch: number;
  resting: boolean;
};

export type Scatter = {
  reset(seed: number): void;
  step(rigs: readonly Sweep[]): void;
  snapshot(): Prop[];
  save(): ScatterSave;
  load(saved: ScatterSave): void;
};

/** Everything a prop carries besides its kind: place, turn, speeds, and which rigs are on it. */
type Kept = (number | number[] | [number, number][])[];
/** Only the props that are not where the seed put them. */
export type ScatterSave = { seed: number; draw: number; moved: [index: number, state: Kept][] };

type KindSpec = {
  /** Horizontal collision radius (metres). */
  radius: number;
  /** Upright centre height above ground (metres). */
  halfHeight: number;
  /** Sideways centre height when lying flat on side (metres). */
  sideRadius: number;
  /** Impulse responsiveness (1 = light, smaller = heavier). */
  impulseScale: number;
  /** Vertical hop factor on rig impact. */
  hopScale: number;
  /** Ground bounce restitution [0..1]. */
  restitution: number;
  /** Angular tumble responsiveness. */
  tumbleScale: number;
  /** Whether the prop can settle on its side when tipped past threshold. */
  canRestOnSide: boolean;
};

const KIND_SPECS: Record<PropKind, KindSpec> = {
  cone: {
    radius: 0.26,
    halfHeight: 0.38,
    sideRadius: 0.2,
    impulseScale: 1.0,
    hopScale: 0.34,
    restitution: 0.42,
    tumbleScale: 1.15,
    canRestOnSide: true,
  },
  drum: {
    radius: 0.29,
    halfHeight: 0.44,
    sideRadius: 0.29,
    impulseScale: 0.72,
    hopScale: 0.24,
    restitution: 0.34,
    tumbleScale: 0.85,
    canRestOnSide: true,
  },
  pallet: {
    radius: 0.58,
    halfHeight: 0.08,
    sideRadius: 0.5,
    impulseScale: 0.45,
    hopScale: 0.14,
    restitution: 0.2,
    tumbleScale: 0.32,
    canRestOnSide: false,
  },
};

type LayoutSeed = {
  kind: PropKind;
  east: number;
  north: number;
  yaw: number;
};

// Fixed 18-prop layout in 3 edge clusters inside [199, 249] E x [49, 125] N,
// well clear of shed drop box [210, 237] E x [87, 105] N and >= 6 m from reclaim (203, 76).
const INITIAL_LAYOUT: readonly LayoutSeed[] = [
  // Cluster 1: south-west edge near (209, 58)
  { kind: "pallet", east: 207.8, north: 56.8, yaw: 0.15 },
  { kind: "drum", east: 209.2, north: 57.6, yaw: 0.8 },
  { kind: "drum", east: 209.9, north: 58.3, yaw: 2.1 },
  { kind: "cone", east: 208.4, north: 58.9, yaw: 0.4 },
  { kind: "cone", east: 210.4, north: 57.1, yaw: 1.7 },
  { kind: "cone", east: 207.1, north: 58.2, yaw: 2.9 },

  // Cluster 2: east edge near (242, 81)
  { kind: "pallet", east: 242.6, north: 80.2, yaw: 1.42 },
  { kind: "pallet", east: 243.4, north: 82.0, yaw: 1.58 },
  { kind: "drum", east: 241.3, north: 81.1, yaw: 0.3 },
  { kind: "drum", east: 241.8, north: 79.4, yaw: 1.9 },
  { kind: "cone", east: 240.8, north: 82.4, yaw: 0.9 },
  { kind: "cone", east: 243.0, north: 79.1, yaw: 2.4 },

  // Cluster 3: north edge near (220, 115)
  { kind: "pallet", east: 219.4, north: 115.6, yaw: -0.22 },
  { kind: "drum", east: 221.0, north: 115.2, yaw: 1.1 },
  { kind: "drum", east: 220.4, north: 114.1, yaw: 2.6 },
  { kind: "cone", east: 218.5, north: 114.4, yaw: 0.5 },
  { kind: "cone", east: 221.7, north: 116.0, yaw: 1.8 },
  { kind: "cone", east: 219.8, north: 116.8, yaw: 3.0 },
];

// Yard and exclusion geometry (east / north metres)
const YARD_MIN_E = 199;
const YARD_MAX_E = 249;
const YARD_MIN_N = 49;
const YARD_MAX_N = 125;

const SHED_MIN_E = 210;
const SHED_MAX_E = 237;
const SHED_MIN_N = 87;
const SHED_MAX_N = 105;

const RECLAIM_E = 203;
const RECLAIM_N = 76;
const RECLAIM_RADIUS = 6;

// Simulation constants (60 Hz fixed step)
const DT = 1 / 60;
const GRAVITY = 9.81;
const MIN_RIG_MOVE = 1e-3; // metres per tick (~0.06 m/s); below this a rig is stationary
const MAX_RIG_HIT_HEIGHT = 2.6; // props flying above bumper height are missed
const MAX_RIG_IMPULSE_SPEED = 28; // m/s cap for impact impulse calculation
const MAX_PROP_HSPEED = 16; // m/s bounded horizontal speed
const MAX_PROP_VSPEED = 7.2; // m/s bounded vertical speed
const MAX_ANG_SPEED = 14; // rad/s bounded tumble rate
const MAX_UP = 12; // metres safety ceiling
const BOUNCE_MIN_SPEED = 0.55; // m/s vertical threshold for ground bounce
const WALL_RESTITUTION = 0.45;
const HIT_COOLDOWN_TICKS = 4; // brief anti-double-trigger guard per (prop, rig)
const HALF_PI = Math.PI * 0.5;
const TWO_PI = Math.PI * 2;

type PropState = {
  id: number;
  kind: PropKind;
  east: number;
  north: number;
  up: number;
  yaw: number;
  roll: number;
  pitch: number;
  resting: boolean;
  ve: number;
  vn: number;
  vu: number;
  vyaw: number;
  vroll: number;
  vpitch: number;
  overlappingRigs: Set<number>;
  rigCooldowns: Map<number, number>;
};

function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0x9e3779b9;
  const s = Math.trunc(seed) >>> 0;
  return s === 0 ? 0x6d2b79f5 : s;
}

// Deterministic Mulberry32 PRNG
function makeRng(seed: number) {
  let state = normalizeSeed(seed);
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** How far the draw has got, so a save can carry on from there. */
  return Object.assign(next, { at: () => state, from(saved: number) { state = saved >>> 0; } });
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a: number): number {
  let r = (a + Math.PI) % TWO_PI;
  if (r < 0) r += TWO_PI;
  return r - Math.PI;
}

function supportHeight(kind: PropKind, pitch: number, roll: number): number {
  const spec = KIND_SPECS[kind];
  const cosTilt = clamp(Math.cos(pitch) * Math.cos(roll), -1, 1);
  const sinTilt = Math.sqrt(Math.max(0, 1 - cosTilt * cosTilt));
  return spec.halfHeight * Math.abs(cosTilt) + spec.sideRadius * sinTilt;
}

function isValidSweep(rig: Sweep): boolean {
  return (
    rig != null &&
    Number.isFinite(rig.id) &&
    Array.isArray(rig.from) &&
    Array.isArray(rig.to) &&
    rig.from.length >= 2 &&
    rig.to.length >= 2 &&
    Number.isFinite(rig.from[0]) &&
    Number.isFinite(rig.from[1]) &&
    Number.isFinite(rig.to[0]) &&
    Number.isFinite(rig.to[1]) &&
    Number.isFinite(rig.radius) &&
    rig.radius > 0
  );
}

function compareSweeps(a: Sweep, b: Sweep): number {
  if (a.id !== b.id) return a.id - b.id;
  if (a.from[0] !== b.from[0]) return a.from[0] - b.from[0];
  if (a.from[1] !== b.from[1]) return a.from[1] - b.from[1];
  if (a.to[0] !== b.to[0]) return a.to[0] - b.to[0];
  if (a.to[1] !== b.to[1]) return a.to[1] - b.to[1];
  return a.radius - b.radius;
}

function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number; t: number; distSq: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  let t = 0;
  if (lenSq > 1e-12) {
    t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return { x: cx, y: cy, t, distSq: dx * dx + dy * dy };
}

function enforceBoundsAndExclusions(p: PropState, eastLimit=YARD_MAX_E): void {
  const r = KIND_SPECS[p.kind].radius;

  for (let pass = 0; pass < 2; pass++) {
    // 1. Shed drop box exclusion [210, 237] E x [87, 105] N expanded by r
    const sMinE = SHED_MIN_E - r;
    const sMaxE = SHED_MAX_E + r;
    const sMinN = SHED_MIN_N - r;
    const sMaxN = SHED_MAX_N + r;
    if (p.east > sMinE && p.east < sMaxE && p.north > sMinN && p.north < sMaxN) {
      const penWest = p.east - sMinE;
      const penEast = sMaxE - p.east;
      const penSouth = p.north - sMinN;
      const penNorth = sMaxN - p.north;
      const minPen = Math.min(penWest, penEast, penSouth, penNorth);

      if (minPen === penWest) {
        p.east = sMinE;
        if (p.ve > 0) p.ve = -p.ve * WALL_RESTITUTION;
      } else if (minPen === penEast) {
        p.east = sMaxE;
        if (p.ve < 0) p.ve = -p.ve * WALL_RESTITUTION;
      } else if (minPen === penSouth) {
        p.north = sMinN;
        if (p.vn > 0) p.vn = -p.vn * WALL_RESTITUTION;
      } else {
        p.north = sMaxN;
        if (p.vn < 0) p.vn = -p.vn * WALL_RESTITUTION;
      }
    }

    // 2. Reclaim target circle exclusion: 6 m around (203, 76) expanded by r
    const minDist = RECLAIM_RADIUS + r;
    const dx = p.east - RECLAIM_E;
    const dn = p.north - RECLAIM_N;
    const distSq = dx * dx + dn * dn;
    if (distSq < minDist * minDist) {
      let nx = 1;
      let nn = 0;
      if (distSq > 1e-10) {
        const dist = Math.sqrt(distSq);
        nx = dx / dist;
        nn = dn / dist;
      }
      p.east = RECLAIM_E + nx * minDist;
      p.north = RECLAIM_N + nn * minDist;
      const vn = p.ve * nx + p.vn * nn;
      if (vn < 0) {
        const impulse = -(1 + WALL_RESTITUTION) * vn;
        p.ve += impulse * nx;
        p.vn += impulse * nn;
      }
    }

    // 3. Yard outer bounds [199, 249] E x [49, 125] N inset by r
    const yMinE = YARD_MIN_E + r;
    const yMaxE = eastLimit - r;
    const yMinN = YARD_MIN_N + r;
    const yMaxN = YARD_MAX_N - r;

    if (p.east < yMinE) {
      p.east = yMinE;
      if (p.ve < 0) p.ve = -p.ve * WALL_RESTITUTION;
    } else if (p.east > yMaxE) {
      p.east = yMaxE;
      if (p.ve > 0) p.ve = -p.ve * WALL_RESTITUTION;
    }

    if (p.north < yMinN) {
      p.north = yMinN;
      if (p.vn < 0) p.vn = -p.vn * WALL_RESTITUTION;
    } else if (p.north > yMaxN) {
      p.north = yMaxN;
      if (p.vn > 0) p.vn = -p.vn * WALL_RESTITUTION;
    }
  }
}

function settleTargetAngle(angle: number, canRestOnSide: boolean): number {
  const a = wrapAngle(angle);
  if (!canRestOnSide) return 0;
  const absA = Math.abs(a);
  if (absA < 0.72) return 0;
  return a >= 0 ? HALF_PI : -HALF_PI;
}

// The standalone replay retains its original level pad and original IDs.
// XL adds breakable edge markers to the same contact set as the yard.
export function createScatter(seed: number, terrain?:(x:number,y:number)=>number): Scatter {
  const layout=INITIAL_LAYOUT.slice();
  if(terrain)for(const side of [-1,1]){
    for(const east of [288,278,270,266,259,251,244,239]){
      layout.push({kind:east===270||east===259||east===244?"drum":"cone",east,north:96+side*2.39,yaw:0});
    }
  }
  const floor=(p:PropState)=>terrain?.(p.east,p.north)??0;
  const bounds=(p:PropState)=>enforceBoundsAndExclusions(p,terrain?335:YARD_MAX_E);
  let rng = makeRng(seed);
  let props: PropState[] = [];
  let sown = seed, asSown: string[] = [];
  const keep = (p: PropState): Kept => [p.east, p.north, p.up, p.yaw, p.roll, p.pitch, +p.resting,
    p.ve, p.vn, p.vu, p.vyaw, p.vroll, p.vpitch, [...p.overlappingRigs], [...p.rigCooldowns]];

  function initProps(newSeed: number): void {
    rng = makeRng(newSeed); sown = newSeed;
    props = layout.map((item, index) => {
      const yawJitter = (rng() - 0.5) * 0.24;
      const spec = KIND_SPECS[item.kind];
      const state: PropState = {
        id: index + 1,
        kind: item.kind,
        east: item.east,
        north: item.north,
        up: spec.halfHeight,
        yaw: wrapAngle(item.yaw + yawJitter),
        roll: 0,
        pitch: 0,
        resting: true,
        ve: 0,
        vn: 0,
        vu: 0,
        vyaw: 0,
        vroll: 0,
        vpitch: 0,
        overlappingRigs: new Set<number>(),
        rigCooldowns: new Map<number, number>(),
      };
      bounds(state);state.up+=floor(state);
      return state;
    });
    asSown = props.map(p => JSON.stringify(keep(p)));
  }

  function save(): ScatterSave {
    return { seed: sown, draw: rng.at(), moved: props.flatMap((p, i): ScatterSave["moved"] => {
      const k = keep(p);
      return JSON.stringify(k) === asSown[i] ? [] : [[i, k]];
    }) };
  }
  function load(saved: ScatterSave): void {
    initProps(saved.seed); rng.from(saved.draw);
    for (const [i, k] of saved.moved) {
      const p = props[i], n = k as number[];
      [p.east, p.north, p.up, p.yaw, p.roll, p.pitch] = n;
      p.resting = !!n[6];
      [p.ve, p.vn, p.vu, p.vyaw, p.vroll, p.vpitch] = n.slice(7);
      p.overlappingRigs = new Set(k[13] as number[]); p.rigCooldowns = new Map(k[14] as [number, number][]);
    }
  }

  function applyRigHit(p: PropState, rig: Sweep, dirE: number, dirN: number, closestE: number, closestN: number, moveDist: number): void {
    const spec = KIND_SPECS[p.kind];
    const rigSpeed = clamp(moveDist / DT, 0.8, MAX_RIG_IMPULSE_SPEED);

    // Lateral direction from rig centreline to prop
    let latE = p.east - closestE;
    let latN = p.north - closestN;
    const latLen = Math.hypot(latE, latN);
    let sideSign = 1;
    if (latLen > 1e-4) {
      latE /= latLen;
      latN /= latLen;
      const cross = dirE * latN - dirN * latE;
      sideSign = cross >= 0 ? 1 : -1;
    } else {
      sideSign = rng() < 0.5 ? -1 : 1;
      latE = -dirN * sideSign;
      latN = dirE * sideSign;
    }

    // Playful scatter impulse: forward push + lateral kick + deterministic jitter
    const jitterAngle = (rng() - 0.5) * 0.28;
    const cosJ = Math.cos(jitterAngle);
    const sinJ = Math.sin(jitterAngle);
    const fwdWeight = 0.72 + rng() * 0.2;
    const latWeight = 0.55 + rng() * 0.35;

    let impE = dirE * fwdWeight + latE * latWeight;
    let impN = dirN * fwdWeight + latN * latWeight;
    const impLen = Math.hypot(impE, impN) || 1;
    impE /= impLen;
    impN /= impLen;

    const rotE = impE * cosJ - impN * sinJ;
    const rotN = impE * sinJ + impN * cosJ;

    const launchSpeed = Math.min(
      MAX_PROP_HSPEED,
      (1.6 + rigSpeed * 0.72) * spec.impulseScale
    );

    p.ve = clamp(p.ve * 0.25 + rotE * launchSpeed, -MAX_PROP_HSPEED, MAX_PROP_HSPEED);
    p.vn = clamp(p.vn * 0.25 + rotN * launchSpeed, -MAX_PROP_HSPEED, MAX_PROP_HSPEED);

    const hSpeed = Math.hypot(p.ve, p.vn);
    if (hSpeed > MAX_PROP_HSPEED) {
      const s = MAX_PROP_HSPEED / hSpeed;
      p.ve *= s;
      p.vn *= s;
    }

    const hop = (1.1 + rigSpeed * spec.hopScale) * (0.85 + rng() * 0.3);
    p.vu = clamp(Math.max(p.vu, hop), -MAX_PROP_VSPEED, MAX_PROP_VSPEED);

    // Tumble angular velocities
    const spinBase = clamp(rigSpeed * 0.55, 1.5, 10) * spec.tumbleScale;
    p.vyaw = clamp(
      p.vyaw * 0.3 + sideSign * spinBase * (0.7 + rng() * 0.6),
      -MAX_ANG_SPEED,
      MAX_ANG_SPEED
    );
    p.vpitch = clamp(
      p.vpitch * 0.3 + (rng() - 0.5) * 2 * spinBase * 0.95,
      -MAX_ANG_SPEED,
      MAX_ANG_SPEED
    );
    p.vroll = clamp(
      p.vroll * 0.3 + sideSign * spinBase * (0.45 + rng() * 0.55),
      -MAX_ANG_SPEED,
      MAX_ANG_SPEED
    );

    p.resting = false;
    p.overlappingRigs.add(rig.id);
    p.rigCooldowns.set(rig.id, HIT_COOLDOWN_TICKS);
  }

  function stepPropPhysics(p: PropState): void {
    if (p.resting) return;

    const spec = KIND_SPECS[p.kind];

    // Gravity
    p.vu -= GRAVITY * DT;

    // Mild air drag
    p.ve *= 0.996;
    p.vn *= 0.996;
    p.vyaw *= 0.992;
    p.vpitch *= 0.992;
    p.vroll *= 0.992;

    // Integrate linear & angular motion
    p.east += p.ve * DT;
    p.north += p.vn * DT;
    p.up += p.vu * DT;
    p.yaw = wrapAngle(p.yaw + p.vyaw * DT);
    p.pitch = wrapAngle(p.pitch + p.vpitch * DT);
    p.roll = wrapAngle(p.roll + p.vroll * DT);

    // Keep inside yard & clear of exclusions
    bounds(p);

    // Ground contact and support height (up is centre height at all times)
    const minUp = floor(p)+supportHeight(p.kind, p.pitch, p.roll);
    if (p.up > MAX_UP) {
      p.up = MAX_UP;
      if (p.vu > 0) p.vu = 0;
    }

    let onGround = false;
    if (p.up <= minUp) {
      p.up = minUp;
      if (p.vu < -BOUNCE_MIN_SPEED) {
        p.vu = -p.vu * spec.restitution;
        p.ve *= 0.82;
        p.vn *= 0.82;
        p.vyaw *= 0.82;
        p.vpitch *= 0.78;
        p.vroll *= 0.78;
      } else {
        p.vu = 0;
        onGround = true;
      }
    }

    if (onGround) {
      // Exponential + coulomb ground friction
      const hSpeed = Math.hypot(p.ve, p.vn);
      if (hSpeed > 1e-6) {
        const damped = Math.max(0, hSpeed * 0.9 - 1.8 * DT);
        const scale = damped / hSpeed;
        p.ve *= scale;
        p.vn *= scale;
      } else {
        p.ve = 0;
        p.vn = 0;
      }

      // Ground angular damping
      p.vyaw *= 0.84;
      p.vpitch *= 0.82;
      p.vroll *= 0.82;

      // Gentle settling torque toward upright or lying flat on side
      let targetPitch = settleTargetAngle(p.pitch, spec.canRestOnSide);
      let targetRoll = settleTargetAngle(p.roll, spec.canRestOnSide);

      // Avoid double-90° ambiguity for cones/drums: pick the dominant tilt axis
      if (spec.canRestOnSide && targetPitch !== 0 && targetRoll !== 0) {
        if (Math.abs(p.pitch) >= Math.abs(p.roll)) {
          targetRoll = 0;
        } else {
          targetPitch = 0;
        }
      }

      const dPitch = wrapAngle(targetPitch - p.pitch);
      const dRoll = wrapAngle(targetRoll - p.roll);
      p.vpitch += dPitch * 14 * DT;
      p.vroll += dRoll * 14 * DT;
      p.vpitch *= 0.88;
      p.vroll *= 0.88;

      // Re-clamp centre height after tilt adjustment
      const updatedMinUp = floor(p)+supportHeight(p.kind, p.pitch, p.roll);
      if (p.up < updatedMinUp) {
        p.up = updatedMinUp;
      }

      // Check rest condition
      const speedAfter = Math.hypot(p.ve, p.vn);
      const angSpeed =
        Math.abs(p.vyaw) + Math.abs(p.vpitch) + Math.abs(p.vroll);
      const tiltErr = Math.abs(dPitch) + Math.abs(dRoll);

      if (speedAfter < 0.045 && angSpeed < 0.14 && tiltErr < 0.06) {
        p.ve = 0;
        p.vn = 0;
        p.vu = 0;
        p.vyaw = 0;
        p.vpitch = 0;
        p.vroll = 0;
        p.pitch = targetPitch;
        p.roll = targetRoll;
        p.up = floor(p)+supportHeight(p.kind, p.pitch, p.roll);
        p.resting = true;
      }
    }
  }

  function step(rigs: readonly Sweep[]): void {
    // Filter invalid sweeps and sort deterministically by rig id
    const orderedRigs: Sweep[] = [];
    if (Array.isArray(rigs)) {
      for (let i = 0; i < rigs.length; i++) {
        const rig = rigs[i];
        if (isValidSweep(rig)) {
          orderedRigs.push(rig);
        }
      }
    }
    orderedRigs.sort(compareSweeps);

    // Decrement active cooldowns
    for (let i = 0; i < props.length; i++) {
      const cd = props[i].rigCooldowns;
      if (cd.size > 0) {
        for (const [rigId, ticks] of cd) {
          if (ticks <= 1) {
            cd.delete(rigId);
          } else {
            cd.set(rigId, ticks - 1);
          }
        }
      }
    }

    // Track which rigs are currently overlapping each prop this tick
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const propRadius = KIND_SPECS[p.kind].radius;
      const nextOverlap = new Set<number>();

      for (let r = 0; r < orderedRigs.length; r++) {
        const rig = orderedRigs[r];
        const hitRadius = rig.radius + propRadius;
        const releaseRadius = hitRadius * 1.05;

        const moveE = rig.to[0] - rig.from[0];
        const moveN = rig.to[1] - rig.from[1];
        const moveDist = Math.hypot(moveE, moveN);
        const isMoving = moveDist >= MIN_RIG_MOVE;

        const closest = closestPointOnSegment(
          p.east,
          p.north,
          rig.from[0],
          rig.from[1],
          rig.to[0],
          rig.to[1]
        );
        const endDistSq =
          (p.east - rig.to[0]) * (p.east - rig.to[0]) +
          (p.north - rig.to[1]) * (p.north - rig.to[1]);

        const wasOverlapping = p.overlappingRigs.has(rig.id);
        const h=supportHeight(p.kind,p.pitch,p.roll);
        const intersects=rig.top===undefined?p.up<=MAX_RIG_HIT_HEIGHT:
          p.up-h<=rig.top && p.up+h>=(rig.bottom??0);
        const inHitZone = intersects && closest.distSq < hitRadius * hitRadius;
        const stillNearEnd = intersects && endDistSq < releaseRadius * releaseRadius;

        if (wasOverlapping) {
          // Stay suppressed while still overlapping; never relaunch while overlapping
          if (inHitZone || stillNearEnd) {
            nextOverlap.add(rig.id);
          }
          continue;
        }

        if (!isMoving) {
          // Stationary rigs never launch props; record overlap if parked on one
          if (stillNearEnd) {
            nextOverlap.add(rig.id);
          }
          continue;
        }

        if (inHitZone && !p.rigCooldowns.has(rig.id)) {
          applyRigHit(
            p,
            rig,
            moveE / moveDist,
            moveN / moveDist,
            closest.x,
            closest.y,
            moveDist
          );
          nextOverlap.add(rig.id);
        }
      }

      p.overlappingRigs = nextOverlap;
    }

    // Resolve approaching pairs once in stable id order. Circular proxies
    // exchange normal velocity only where their vertical spans also intersect.
    if(terrain)for(let i=0;i<props.length;i++)for(let j=i+1;j<props.length;j++){
      const a=props[i],b=props[j];
      if(a.resting&&b.resting)continue;
      const dx=b.east-a.east,dy=b.north-a.north;
      const sa=KIND_SPECS[a.kind],sb=KIND_SPECS[b.kind],distance=Math.hypot(dx,dy);
      if(distance<1e-6||distance>=sa.radius+sb.radius||
         Math.abs(a.up-b.up)>supportHeight(a.kind,a.pitch,a.roll)+supportHeight(b.kind,b.pitch,b.roll))continue;
      const nx=dx/distance,ny=dy/distance;
      const closing=(a.ve-b.ve)*nx+(a.vn-b.vn)*ny;
      if(closing<.04)continue;
      const impulse=1.35*closing/(sa.impulseScale+sb.impulseScale);
      a.ve-=nx*impulse*sa.impulseScale;a.vn-=ny*impulse*sa.impulseScale;
      b.ve+=nx*impulse*sb.impulseScale;b.vn+=ny*impulse*sb.impulseScale;
      a.vroll=clamp(a.vroll-impulse*ny,-MAX_ANG_SPEED,MAX_ANG_SPEED);
      b.vpitch=clamp(b.vpitch+impulse*nx,-MAX_ANG_SPEED,MAX_ANG_SPEED);
      a.resting=b.resting=false;
    }
    // Integrate physics for all props
    for (let i = 0; i < props.length; i++) {
      stepPropPhysics(props[i]);
    }
  }

  function snapshot(): Prop[] {
    return props.map((p) => ({
      id: p.id,
      kind: p.kind,
      east: p.east,
      north: p.north,
      up: p.up,
      yaw: p.yaw,
      roll: p.roll,
      pitch: p.pitch,
      resting: p.resting,
    }));
  }

  initProps(seed);

  return {
    reset: initProps,
    step,
    snapshot,
    save,
    load,
  };
}
