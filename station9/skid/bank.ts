import * as T from 'three';
import {halfWidth,profile as surfaceY} from "./motion";

/** A small, deterministic bucket pile for the XL Dig Yard. Local +X is forward. */
export function makeBank(): T.Group {
  const root = new T.Group();
  root.name = 'Dig Yard · bucket windrow';

  const soilColors = [0x604323, 0x795632, 0x8a653e, 0x997349, 0x70502f];
  const soil = new T.BufferGeometry();
  const soilPositions: number[] = [], soilIndices: number[] = [], soilColour: number[] = [];
  const nx = 33, nz = 24;
  const palette = soilColors.map(c => new T.Color(c));
  for (let ix = 0; ix <= nx; ix++) {
    const x = 4.5 * ix / nx;
    const w = halfWidth(x);
    for (let iz = 0; iz <= nz; iz++) {
      const across = -1 + 2 * iz / nz;
      const z = across * w;
      soilPositions.push(x, surfaceY(x, z), z);
      const choice = Math.floor(Math.abs(Math.sin(ix * 17.13 + iz * 41.79) * 291.7)) % palette.length;
      const shade = 0.91 + 0.12 * (0.5 + 0.5 * Math.sin(ix * 2.73 - iz * 1.91));
      const colour = palette[choice].clone().multiplyScalar(shade);
      soilColour.push(colour.r, colour.g, colour.b);
      if (ix < nx && iz < nz) {
        const a = ix * (nz + 1) + iz, b = a + nz + 1;
        soilIndices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  soil.setAttribute('position', new T.Float32BufferAttribute(soilPositions, 3));
  soil.setAttribute('color', new T.Float32BufferAttribute(soilColour, 3));
  soil.setIndex(soilIndices);
  soil.computeVertexNormals();
  const mound = new T.Mesh(soil, new T.MeshStandardMaterial({
    vertexColors: true, roughness: 0.96, metalness: 0.015,
  }));
  mound.name = 'Compacted warm umber soil';
  mound.castShadow = true;
  mound.receiveShadow = true;
  root.add(mound);

  // Embedded angular aggregate. Merge small tetrahedra and octahedra into one
  // vertex-colour draw call. A seeded integer hash makes every bake identical.
  let state = 0x51d01;
  const random = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
  const rockPos: number[] = [], rockCol: number[] = [], rockIdx: number[] = [];
  const stonePalette = [new T.Color(0x8d7861), new T.Color(0x75614b), new T.Color(0xaa9274), new T.Color(0x5f5548)];
  const stones = 330;
  for (let i = 0; i < stones; i++) {
    const x = 0.12 + random() * 4.12;
    const w = halfWidth(x);
    if (w < 0.3) continue;
    const across = (random() * 2 - 1) * 0.84;
    const z = across * w;
    const y = surfaceY(x, z) + 0.006 + random() * 0.012;
    const sx = 0.018 + random() * 0.055, sy = 0.012 + random() * 0.03, sz = 0.016 + random() * 0.045;
    const angle = random() * Math.PI * 2;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const vertices: Array<[number, number, number]> = [[0, 1, 0], [0, -1, 0]];
    for (let k = 0; k < 6; k++) {
      const theta = k * Math.PI / 3;
      vertices.push([Math.cos(theta), (random() - 0.5) * 0.38, Math.sin(theta)]);
    }
    const base = rockPos.length / 3;
    for (const [vx, vy, vz] of vertices) {
      const rx = vx * sx, rz = vz * sz;
      rockPos.push(x + ca * rx - sa * rz, y + vy * sy, z + sa * rx + ca * rz);
      const color = stonePalette[Math.floor(random() * stonePalette.length)].clone();
      const shade = vy > 0.6 ? 1.12 : 0.81 + 0.17 * random();
      color.multiplyScalar(shade);
      rockCol.push(color.r, color.g, color.b);
    }
    for (let k = 0; k < 6; k++) {
      const a = base + 2 + k, b = base + 2 + (k + 1) % 6;
      rockIdx.push(base, b, a, base + 1, a, b);
    }
  }
  const aggregate = new T.BufferGeometry();
  aggregate.setAttribute('position', new T.Float32BufferAttribute(rockPos, 3));
  aggregate.setAttribute('color', new T.Float32BufferAttribute(rockCol, 3));
  aggregate.setIndex(rockIdx);
  aggregate.computeVertexNormals();
  const stonesMesh = new T.Mesh(aggregate, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }));
  stonesMesh.name = 'Mixed angular aggregate';
  stonesMesh.castShadow = true;
  root.add(stonesMesh);

  // One feathered ground decal. Each tread follows the 1.46 m track.
  const data = new Uint8Array(512 * 192 * 4);
  for (let j = 0; j < 192; j++) for (let i = 0; i < 512; i++) {
    const x = (i + .5) / 512 * 16.7 - 11.3, z = (j + .5) / 192 * 6.4 - 3.2;
    const grit = random(), dz = Math.abs(z) - .73 + .036 * Math.sin(x * 1.3);
    const width = 1.55 + .36 * Math.sin(1.73 * x) + .36 * Math.sin(z * 5 + .4 * x);
    const dust = Math.max(0, 1 - (z / width) ** 2) * Math.min(1, (x + 11.3) / 3, 1 - x);
    const tread = Math.max(0, 1 - (dz / .18) ** 4) * (.48 + .28 * Math.sin(36 * x + 21 * Math.abs(dz)));
    const halo = Math.max(0, 1 - ((x - 2.15) / 3.15) ** 4 - (z / 3.06) ** 4);
    const a = Math.min(1, (.6 + grit * .4) * (Math.max(0, dust) * (.5 + tread) + halo * .82));
    data.set([255, 255, 255, Math.round(a * 245)], 4 * (j * 512 + i));
  }
  const map = new T.DataTexture(data, 512, 192);
  map.magFilter = T.LinearFilter; map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true; map.needsUpdate = true;
  const scuffs = new T.Mesh(new T.PlaneGeometry(16.7, 6.4),
    new T.MeshBasicMaterial({ map, color: 0x76502e, transparent: true, depthWrite: false }));
  scuffs.position.set(-2.95, .009, 0); scuffs.rotation.x = -Math.PI / 2;
  root.add(scuffs);

  // Muted reflective stakes stand just outside the pile edges, inside the
  // physical envelope. Their alternating bands are local pieces of one mesh.
  const stake = new T.Group();
  stake.name = 'Worn side stakes';
  const markerGeo = new T.BufferGeometry(), mp: number[] = [], mc: number[] = [], mi: number[] = [];
  const markerColors = [new T.Color(0x40362b), new T.Color(0xe3a03c), new T.Color(0xb9d3ce)];
  const segments = 8, levels = [0, 0.09, 0.16, 0.31, 0.38, 0.57, 0.66, 0.84];
  const bands = [0, 0, 1, 2, 1, 0, 2, 0];
  for (const z of [-2.5, 2.5]) {
    const start = mp.length / 3;
    for (const h of levels) for (let k = 0; k < segments; k++) {
      const a = k * Math.PI * 2 / segments;
      mp.push(0.28 + 0.039 * Math.cos(a), h, z + 0.039 * Math.sin(a));
      const col = markerColors[bands[levels.indexOf(h)]].clone();
      if (Math.sin(a) < -0.4 && bands[levels.indexOf(h)] === 2) col.multiplyScalar(0.45);
      mc.push(col.r, col.g, col.b);
    }
    for (let j = 0; j < levels.length - 1; j++) for (let k = 0; k < segments; k++) {
      const a = start + j * segments + k, b = start + j * segments + (k + 1) % segments;
      mi.push(a, a + segments, b, b, a + segments, b + segments);
    }
  }
  markerGeo.setAttribute('position', new T.Float32BufferAttribute(mp, 3));
  markerGeo.setAttribute('color', new T.Float32BufferAttribute(mc, 3));
  markerGeo.setIndex(mi);
  markerGeo.computeVertexNormals();
  const markers = new T.Mesh(markerGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.18 }));
  markers.name = 'Two amber and pale mineral marker stakes';
  markers.castShadow = true;
  stake.add(markers);
  root.add(stake);
  root.userData.contact = { x: [0, 4.5], z: [-2.65, 2.65], y: 0 };
  root.userData.visualOnlyGround = true;
  return root;
}
