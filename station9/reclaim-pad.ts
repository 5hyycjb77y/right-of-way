import * as THREE from "three";

export interface ReclaimPadView {
  draw(count: number): void;
  dispose(): void;
}

const PAD_RADIUS = 3.0;
const MAX_COUNT = 4;

function clampCount(count: number): number {
  if (!Number.isFinite(count)) return 0;
  return Math.max(0, Math.min(MAX_COUNT, Math.floor(count)));
}

/** Merges flat non-indexed geometries with vertex colors (keeps imports strictly "three"). */
function mergeFlatGeometries(
  parts: Array<{ geo: THREE.BufferGeometry; color: THREE.ColorRepresentation }>
): THREE.BufferGeometry {
  const prepared: Array<{ pos: Float32Array; col: Float32Array; count: number }> = [];
  let totalVerts = 0;
  const tmpColor = new THREE.Color();

  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    const posAttr = g.getAttribute("position") as THREE.BufferAttribute;
    const count = posAttr.count;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    tmpColor.set(part.color);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = posAttr.getX(i);
      pos[i * 3 + 1] = posAttr.getY(i);
      pos[i * 3 + 2] = posAttr.getZ(i);
      col[i * 3] = tmpColor.r;
      col[i * 3 + 1] = tmpColor.g;
      col[i * 3 + 2] = tmpColor.b;
    }

    prepared.push({ pos, col, count });
    totalVerts += count;
    if (g !== part.geo) g.dispose();
    part.geo.dispose();
  }

  const outPos = new Float32Array(totalVerts * 3);
  const outCol = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const p of prepared) {
    outPos.set(p.pos, offset * 3);
    outCol.set(p.col, offset * 3);
    offset += p.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
  out.setAttribute("color", new THREE.BufferAttribute(outCol, 3));
  out.computeVertexNormals();
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function makeFlatRingArc(
  innerR: number,
  outerR: number,
  thetaStart: number,
  thetaLength: number,
  segments: number,
  y: number
): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(innerR, outerR, segments, 1, thetaStart, thetaLength);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

function makeFlatStripe(w: number, d: number, x: number, y: number, z: number, ry = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

export function mountReclaimPad(parent: THREE.Group): ReclaimPadView {
  const root = new THREE.Group();
  root.name = "station9-reclaim-pad";
  parent.add(root);

  // Draw call 1: Flat painted asphalt markings (radius 3.0 m, zero solids, clear driving surface)
  const markParts: Array<{ geo: THREE.BufferGeometry; color: THREE.ColorRepresentation }> = [];
  const paintY = 0.014;
  const HAZARD_YEL = 0x65ffce;
  const CHALK = 0xd6d2c6;

  // Outer 3.0 m perimeter ring (12 crisp hazard-yellow painted dashes)
  const dashCount = 12;
  const dashSpan = (Math.PI * 2) / dashCount;
  for (let i = 0; i < dashCount; i++) {
    markParts.push({
      geo: makeFlatRingArc(PAD_RADIUS - 0.22, PAD_RADIUS, i * dashSpan + 0.06, dashSpan - 0.12, 8, paintY),
      color: HAZARD_YEL,
    });
  }

  // Subtle inner reference ring (r = 1.62..1.70)
  markParts.push({
    geo: makeFlatRingArc(1.62, 1.70, 0, Math.PI * 2, 48, paintY),
    color: CHALK,
  });

  // Cardinal alignment ticks + centre target crosshair
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const tx = Math.cos(a) * 2.66;
    const tz = Math.sin(a) * 2.66;
    markParts.push({
      geo: makeFlatStripe(0.32, 0.10, tx, paintY + 0.001, tz, -a),
      color: CHALK,
    });
  }
  markParts.push({ geo: makeFlatStripe(0.86, 0.08, 0, paintY + 0.001, 0), color: CHALK });
  markParts.push({ geo: makeFlatStripe(0.08, 0.86, 0, paintY + 0.001, 0), color: CHALK });

  const markGeo = mergeFlatGeometries(markParts);
  const markMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent: true,
    opacity: 0.86,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const markMesh = new THREE.Mesh(markGeo, markMat);
  markMesh.name = "reclaim-pad-markings";
  root.add(markMesh);

  // Draw call 2: 4 instanced flat progress quadrant arcs (r = 1.92..2.42, count 0..4)
  const arcGap = 0.14;
  const arcSpan = Math.PI / 2 - arcGap;
  const sectorGeo = makeFlatRingArc(1.92, 2.42, arcGap * 0.5, arcSpan, 14, paintY + 0.002);
  const sectorMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const sectorsInst = new THREE.InstancedMesh(sectorGeo, sectorMat, MAX_COUNT);
  sectorsInst.name = "reclaim-pad-progress";
  sectorsInst.frustumCulled = false;

  const mat = new THREE.Matrix4();
  for (let i = 0; i < MAX_COUNT; i++) {
    mat.makeRotationY((i * Math.PI) / 2);
    sectorsInst.setMatrixAt(i, mat);
  }
  sectorsInst.instanceMatrix.needsUpdate = true;
  root.add(sectorsInst);

  const colorEmpty = new THREE.Color(0x4a4c4f);
  const colorFilled = new THREE.Color(0xf0b829);
  const colorComplete = new THREE.Color(0x4ade6a);

  let disposed = false;

  function draw(count: number): void {
    if (disposed) return;
    const filled = clampCount(count);
    const activeColor = filled >= MAX_COUNT ? colorComplete : colorFilled;

    for (let i = 0; i < MAX_COUNT; i++) {
      sectorsInst.setColorAt(i, i < filled ? activeColor : colorEmpty);
    }
    if (sectorsInst.instanceColor) {
      sectorsInst.instanceColor.needsUpdate = true;
    }
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    parent.remove(root);
    markGeo.dispose();
    markMat.dispose();
    sectorGeo.dispose();
    sectorMat.dispose();
  }

  draw(0);

  return { draw, dispose };
}
