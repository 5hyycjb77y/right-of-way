import * as THREE from "three";

export type ImpactKind = "snap" | "slam" | "scoop" | "dump";

export interface ImpactEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  age: number;
  kind: ImpactKind;
}

export interface ImpactView {
  draw(events: readonly ImpactEvent[]): void;
  dispose(): void;
}

const TICK_HZ = 60;
const GRAVITY = 9.81;

const MAX_SPARKS = 256;
const MAX_RINGS = 32;
const MAX_GRIT = 384;

const SNAP_LIFE_TICKS = 28;
const SLAM_LIFE_TICKS = 34;
const SCOOP_LIFE_TICKS = 30;
const DUMP_LIFE_TICKS = 42;

/** Deterministic integer hash -> [0, 1) float, pure and rewindable. */
function hash01(seed: number): number {
  let x = seed | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = x ^ (x >>> 16);
  return (x >>> 0) / 4294967296;
}

function finiteOr(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

export function mountImpact(parent: THREE.Group): ImpactView {
  const root = new THREE.Group();
  root.name = "station9-impact-fx";
  parent.add(root);

  // Draw call 1: Hot metallic snap sparks (elongated diamond/streak along +X)
  const sparkGeo = new THREE.BoxGeometry(0.24, 0.022, 0.022);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparksInst = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
  sparksInst.name = "impact-snap-sparks";
  sparksInst.count = 0;
  sparksInst.visible = false;
  sparksInst.frustumCulled = false;
  root.add(sparksInst);

  // Draw call 2: Expanding ground dust ring for roof-slam (and subtle dump shock ring)
  const ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);
  ringGeo.rotateX(-Math.PI / 2); // lie flat in XZ plane
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.52,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringsInst = new THREE.InstancedMesh(ringGeo, ringMat, MAX_RINGS);
  ringsInst.name = "impact-slam-rings";
  ringsInst.count = 0;
  ringsInst.visible = false;
  ringsInst.frustumCulled = false;
  root.add(ringsInst);

  // Draw call 3: Grit chunks & volumetric dust puffs (scoop, dump, slam)
  const gritGeo = new THREE.DodecahedronGeometry(0.08, 0);
  const gritMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.05,
  });
  const gritInst = new THREE.InstancedMesh(gritGeo, gritMat, MAX_GRIT);
  gritInst.name = "impact-grit-and-dust";
  gritInst.count = 0;
  gritInst.visible = false;
  gritInst.frustumCulled = false;
  root.add(gritInst);

  // Reusable scratch objects (zero per-frame allocations)
  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpVel = new THREE.Vector3();
  const tmpColor = new THREE.Color();
  const tmpEuler = new THREE.Euler();
  const unitX = new THREE.Vector3(1, 0, 0);

  let disposed = false;

  function draw(events: readonly ImpactEvent[]): void {
    if (disposed) return;

    let sparkCount = 0;
    let ringCount = 0;
    let gritCount = 0;

    if (events && events.length > 0) {
      for (let eIdx = 0; eIdx < events.length; eIdx++) {
        const ev = events[eIdx];
        if (!ev) continue;

        const age = finiteOr(ev.age, -1);
        if (age < 0) continue;

        const id = Math.trunc(finiteOr(ev.id, eIdx));
        const ex = finiteOr(ev.x, 0);
        const ey = finiteOr(ev.y, 0);
        const ez = finiteOr(ev.z, 0);
        const t = age / TICK_HZ;

        if (ev.kind === "snap") {
          if (age > SNAP_LIFE_TICKS) continue;
          const u = age / SNAP_LIFE_TICKS; // 0..1
          const fade = Math.max(0, 1 - u);
          const count = 18;

          for (let i = 0; i < count && sparkCount < MAX_SPARKS; i++) {
            const seed = id * 97 + i * 31 + 7;
            const azimuth = hash01(seed) * Math.PI * 2;
            const elev = (hash01(seed + 1) - 0.15) * 1.15;
            const speed = 3.2 + hash01(seed + 2) * 5.8;

            const vx = Math.cos(azimuth) * Math.cos(elev) * speed;
            const vy = Math.sin(elev) * speed + 1.8;
            const vz = Math.sin(azimuth) * Math.cos(elev) * speed;

            const px = ex + vx * t;
            const py = Math.max(0.02, ey + vy * t - 0.5 * GRAVITY * t * t);
            const pz = ez + vz * t;

            // Align streak with instantaneous velocity
            tmpVel.set(vx, vy - GRAVITY * t, vz);
            const spd = tmpVel.length();
            if (spd > 1e-4) {
              tmpVel.divideScalar(spd);
              tmpQuat.setFromUnitVectors(unitX, tmpVel);
            } else {
              tmpQuat.identity();
            }

            const streakLen = Math.max(0.15, (0.45 + spd * 0.14) * fade);
            const thickness = Math.max(0.15, fade);
            tmpPos.set(px, py, pz);
            tmpScale.set(streakLen, thickness, thickness);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            sparksInst.setMatrixAt(sparkCount, tmpMat);

            // White-hot core cooling to amber-orange
            tmpColor.setRGB(1.0, 0.45 + 0.55 * fade, 0.12 + 0.72 * fade * fade);
            sparksInst.setColorAt(sparkCount, tmpColor);
            sparkCount++;
          }
        } else if (ev.kind === "slam") {
          if (age > SLAM_LIFE_TICKS) continue;
          const u = age / SLAM_LIFE_TICKS;
          const easeOut = 1 - (1 - u) * (1 - u);
          const fade = Math.max(0, 1 - u);

          // Expanding ground dust ring
          if (ringCount < MAX_RINGS) {
            const radius = 0.55 + easeOut * 2.85;
            const ringScale = radius * (0.25 + 0.75 * fade > 0.01 ? 1 : 0);
            tmpPos.set(ex, Math.max(0.03, ey + 0.04), ez);
            tmpQuat.identity();
            tmpScale.set(ringScale, 1, ringScale);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            ringsInst.setMatrixAt(ringCount, tmpMat);

            // Dusty concrete ochre-grey fading toward dark as ring dissipates
            const lum = 0.45 + 0.42 * fade;
            tmpColor.setRGB(lum * 0.96, lum * 0.91, lum * 0.82);
            ringsInst.setColorAt(ringCount, tmpColor);
            ringCount++;
          }

          // Volumetric ground dust billows around the slam perimeter
          const puffCount = 14;
          for (let i = 0; i < puffCount && gritCount < MAX_GRIT; i++) {
            const seed = id * 131 + i * 19 + 3;
            const angle = (i / puffCount) * Math.PI * 2 + (hash01(seed) - 0.5) * 0.25;
            const r = 0.45 + easeOut * (1.85 + hash01(seed + 1) * 1.15);
            const rise = (0.14 + hash01(seed + 2) * 0.36) * Math.sin(u * Math.PI);
            const size = (0.9 + hash01(seed + 3) * 1.1) * Math.sin(Math.min(1, u * 1.25) * Math.PI) * fade * 2.4;

            if (size <= 0.02) continue;

            tmpPos.set(ex + Math.cos(angle) * r, Math.max(0.04, ey + 0.08 + rise), ez + Math.sin(angle) * r);
            tmpEuler.set(u * 2.1 + seed, angle, u * 1.7);
            tmpQuat.setFromEuler(tmpEuler);
            tmpScale.set(size * 1.25, size * 0.72, size * 1.25);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            gritInst.setMatrixAt(gritCount, tmpMat);

            const shade = 0.62 + hash01(seed + 4) * 0.18;
            tmpColor.setRGB(shade * 0.98, shade * 0.94, shade * 0.86);
            gritInst.setColorAt(gritCount, tmpColor);
            gritCount++;
          }
        } else if (ev.kind === "scoop" || ev.kind === "dump") {
          const isDump = ev.kind === "dump";
          const life = isDump ? DUMP_LIFE_TICKS : SCOOP_LIFE_TICKS;
          if (age > life) continue;

          const u = age / life;
          const fade = Math.max(0, 1 - u);

          // Subtle small ground puff ring on dump impact
          if (isDump && ringCount < MAX_RINGS) {
            const easeOut = 1 - (1 - u) * (1 - u);
            const radius = 0.35 + easeOut * 1.45;
            tmpPos.set(ex, Math.max(0.03, ey + 0.03), ez);
            tmpQuat.identity();
            tmpScale.set(radius, 1, radius);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            ringsInst.setMatrixAt(ringCount, tmpMat);

            const lum = 0.40 + 0.38 * fade;
            tmpColor.setRGB(lum * 0.95, lum * 0.90, lum * 0.82);
            ringsInst.setColorAt(ringCount, tmpColor);
            ringCount++;
          }

          const count = isDump ? 20 : 14;
          for (let i = 0; i < count && gritCount < MAX_GRIT; i++) {
            const seed = id * 163 + i * 29 + (isDump ? 11 : 5);
            const angle = hash01(seed) * Math.PI * 2;
            const horizSpd = (isDump ? 0.9 : 0.7) + hash01(seed + 1) * (isDump ? 2.4 : 1.9);
            const upSpd = (isDump ? 1.4 : 1.8) + hash01(seed + 2) * (isDump ? 2.2 : 1.8);

            const px = ex + Math.cos(angle) * horizSpd * t;
            const py = Math.max(0.03, ey + upSpd * t - 0.5 * GRAVITY * t * t);
            const pz = ez + Math.sin(angle) * horizSpd * t;

            const baseSize = (isDump ? 0.65 : 0.45) + hash01(seed + 3) * (isDump ? 0.95 : 0.65);
            const s = baseSize * Math.max(0.05, fade);

            tmpPos.set(px, py, pz);
            tmpEuler.set(seed + t * 5.2, seed * 0.7 + t * 3.8, t * 4.1);
            tmpQuat.setFromEuler(tmpEuler);
            tmpScale.set(s * 1.15, s * 0.8, s);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            gritInst.setMatrixAt(gritCount, tmpMat);

            // Mix of dusty concrete grey & occasional yellow steel fleck
            const isYellowFleck = hash01(seed + 4) < 0.18;
            if (isYellowFleck) {
              tmpColor.setRGB(0.86, 0.67, 0.12);
            } else {
              const g = 0.44 + hash01(seed + 5) * 0.28;
              tmpColor.setRGB(g * 1.02, g * 0.99, g * 0.93);
            }
            gritInst.setColorAt(gritCount, tmpColor);
            gritCount++;
          }
        }
      }
    }

    sparksInst.count = sparkCount;
    sparksInst.visible = sparkCount > 0;
    if (sparkCount > 0) {
      sparksInst.instanceMatrix.needsUpdate = true;
      if (sparksInst.instanceColor) sparksInst.instanceColor.needsUpdate = true;
    }

    ringsInst.count = ringCount;
    ringsInst.visible = ringCount > 0;
    if (ringCount > 0) {
      ringsInst.instanceMatrix.needsUpdate = true;
      if (ringsInst.instanceColor) ringsInst.instanceColor.needsUpdate = true;
    }

    gritInst.count = gritCount;
    gritInst.visible = gritCount > 0;
    if (gritCount > 0) {
      gritInst.instanceMatrix.needsUpdate = true;
      if (gritInst.instanceColor) gritInst.instanceColor.needsUpdate = true;
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    parent.remove(root);
    sparkGeo.dispose();
    sparkMat.dispose();
    ringGeo.dispose();
    ringMat.dispose();
    gritGeo.dispose();
    gritMat.dispose();
  }

  return { draw, dispose };
}
