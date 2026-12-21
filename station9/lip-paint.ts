import * as T from "three";

type RGB = readonly [number, number, number];

const EAST_MIN = 269;
const EAST_MAX = 330;
const NORTH_CENTER = 96;
const EDGE_OFFSET = 2.36;
const LIFT = 0.026;

const IVORY_CORE: RGB = [0.84, 0.81, 0.72];
const IVORY_EDGE: RGB = [0.6, 0.57, 0.5];
const AMBER_CORE: RGB = [0.86, 0.44, 0.06];
const AMBER_EDGE: RGB = [0.58, 0.27, 0.03];

const CHEVRON_IVORY_CORE: RGB = [0.68, 0.65, 0.58];
const CHEVRON_IVORY_EDGE: RGB = [0.46, 0.44, 0.39];
const CHEVRON_AMBER: RGB = [0.64, 0.31, 0.04];

function scaleRgb(c: RGB, s: number): RGB {
  return [c[0] * s, c[1] * s, c[2] * s];
}

function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

export function mountLip(
  parent: T.Object3D,
  height: (east: number, north: number) => number,
): () => void {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const pushVertex = (east: number, north: number, rgb: RGB): number => {
    const idx = positions.length / 3;
    positions.push(east, height(east, north) + LIFT, -north);
    colors.push(rgb[0], rgb[1], rgb[2]);
    return idx;
  };

  const pushQuad = (a: number, b: number, c: number, d: number): void => {
    indices.push(a, b, c, a, c, d);
  };

  const addRibbonDash = (
    e0: number,
    e1: number,
    northCenter: number,
    halfWidth: number,
    segments: number,
    edgeColor: RGB,
    coreColor: RGB,
  ): void => {
    const rows: number[][] = [];
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const east = e0 + (e1 - e0) * u;
      const endFade = i === 0 || i === segments ? 0.9 : 1.0;
      const ec = scaleRgb(edgeColor, endFade);
      const cc = scaleRgb(coreColor, endFade);
      rows.push([
        pushVertex(east, northCenter - halfWidth, ec),
        pushVertex(east, northCenter, cc),
        pushVertex(east, northCenter + halfWidth, ec),
      ]);
    }
    for (let i = 0; i < segments; i++) {
      const r0 = rows[i];
      const r1 = rows[i + 1];
      pushQuad(r0[0], r1[0], r1[1], r0[1]);
      pushQuad(r0[1], r1[1], r1[2], r0[2]);
    }
  };

  const dashLen = 2.1;
  const gapLen = 1.3;
  const pitch = dashLen + gapLen;

  for (const side of [-1, 1] as const) {
    const edgeNorth = NORTH_CENTER + side * EDGE_OFFSET;
    const ivoryNorth = edgeNorth - side * 0.068;
    const amberNorth = edgeNorth + side * 0.068;

    for (let e = EAST_MIN + 0.2; e < EAST_MAX - 0.35; e += pitch) {
      const e1 = Math.min(e + dashLen, EAST_MAX);
      const len = e1 - e;
      if (len < 0.4) break;
      const segs = Math.max(2, Math.ceil(len / 0.55));

      addRibbonDash(e, e1, ivoryNorth, 0.036, segs, IVORY_EDGE, IVORY_CORE);
      addRibbonDash(e, e1, amberNorth, 0.034, segs, AMBER_EDGE, AMBER_CORE);

      const studMid = e1 + gapLen * 0.5;
      if (studMid + 0.09 <= EAST_MAX) {
        addRibbonDash(
          studMid - 0.09,
          studMid + 0.09,
          edgeNorth,
          0.026,
          1,
          AMBER_EDGE,
          AMBER_CORE,
        );
      }
    }
  }

  const addWestboundChevron = (tipEast: number): void => {
    const halfWidth = 1.24;
    const sweepEast = 2.55;
    const strokeEast = 0.34;
    const amberTail = 0.065;
    const wingSegs = 6;

    const bandStops = [0, 0.48, 1.0];
    const bandColors: RGB[] = [
      CHEVRON_IVORY_EDGE,
      CHEVRON_IVORY_CORE,
      CHEVRON_IVORY_EDGE,
    ];

    for (const side of [-1, 1] as const) {
      const rows: number[][] = [];
      for (let i = 0; i <= wingSegs; i++) {
        const u = i / wingSegs;
        const north = NORTH_CENTER + side * halfWidth * u;
        const leadEast = tipEast + sweepEast * u;
        const taper = 1 - u * 0.14;
        const row: number[] = [];

        for (let b = 0; b < bandStops.length; b++) {
          const east = leadEast + strokeEast * bandStops[b];
          row.push(pushVertex(east, north, scaleRgb(bandColors[b], taper)));
        }
        const tailColor = scaleRgb(
          lerpRgb(CHEVRON_AMBER, CHEVRON_IVORY_EDGE, u * 0.25),
          taper,
        );
        row.push(pushVertex(leadEast + strokeEast + amberTail, north, tailColor));
        rows.push(row);
      }

      for (let i = 0; i < wingSegs; i++) {
        const r0 = rows[i];
        const r1 = rows[i + 1];
        for (let b = 0; b < r0.length - 1; b++) {
          pushQuad(r0[b], r1[b], r1[b + 1], r0[b + 1]);
        }
      }
    }
  };

  addWestboundChevron(285);
  addWestboundChevron(311);

  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new T.Mesh(geometry, material);
  mesh.name = "runway-lip-paint";
  mesh.raycast = () => {};
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  parent.add(mesh);

  return () => {
    parent.remove(mesh);
    geometry.dispose();
    material.dispose();
  };
}
