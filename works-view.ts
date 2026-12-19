import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { HAUL_RAMP } from "./works-patches/haul-ramp";
import site from "./works/works-map.v3.json";
import { effect } from "./render/provenance";

type District = (typeof site.districts)[number];
type Route = (typeof site.lanes)[number];
const WORKS_DISTRICTS = site.districts;
const WORKS_ROUTE_GRAPH = site.lanes.map(road=>road.id==="lane-crane-spur"
  ? {...road,polylineM:[...road.polylineM,[-219,150]]}:road);
type DistrictId = "zone-crossdock8" | "zone-channel" | "zone-forge" | "zone-batch" | "zone-dig" | "zone-crane-yard" | "zone-rail-spur";

const colorFor: Record<DistrictId, number> = {
  "zone-crossdock8": 0xf29a51,
  "zone-channel": 0x57d7c9,
  "zone-forge": 0xf5bd56,
  "zone-batch": 0x80c2f0,
  "zone-dig": 0xe38a55,
  "zone-crane-yard": 0xa89be8,
  "zone-rail-spur": 0x98c77b,
};

const subtitle: Record<DistrictId, string> = {
  "zone-crossdock8": "CROSSDOCK 8   ·   THREE PORTS",
  "zone-channel": "LIFT BRIDGE   ·   376 / 532 M",
  "zone-forge": "FOUNDRY STACKS   ·   POUR RECEIVER",
  "zone-batch": "BATCH PLANT   ·   11 YD³ MIXER DISPATCH",
  "zone-dig": "THE DIG   ·   CIVIL WORKS",
  "zone-crane-yard": "CRANE YARD   ·   STEP-FREE SHED LIFT",
  "zone-rail-spur": "RAIL SPUR   ·   61 M FREIGHT",
};

const lobbyEye: readonly [number, number, number] = [470, -300, 240];
const lobbyTarget: readonly [number, number, number] = [230, -60, 0];
export const WORKS_LOBBY_CAMERA = { eye: lobbyEye, target: lobbyTarget, fov: 40 } as const;

function scenePoint(x: number, north: number, up: number): T.Vector3 {
  return new T.Vector3(x, up, -north);
}

function addMesh(group: T.Group, geometry: T.BufferGeometry, material: T.Material, name: string, castShadow = false) {
  const mesh = new T.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  effect(mesh, "yard-dressing");
  group.add(mesh);
  return mesh;
}

function makePaint(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext("2d")!);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function ribbon(route: Route, elevation: number): T.BufferGeometry | undefined {
  const points = route.polylineM.map(point => [point[0], point[1]] as const);
  if (points.length < 2) return undefined;
  const half = Math.max(2.6, route.widthM / 2);
  const edge: { left: readonly [number, number]; right: readonly [number, number] }[] = [];
  for (let i = 0; i < points.length; i++) {
    const here = points[i]!;
    const before = points[Math.max(0, i - 1)]!;
    const after = points[Math.min(points.length - 1, i + 1)]!;
    const a = new T.Vector2(here[0] - before[0], here[1] - before[1]).normalize();
    const b = new T.Vector2(after[0] - here[0], after[1] - here[1]).normalize();
    if (a.lengthSq() < 1e-6) a.copy(b);
    if (b.lengthSq() < 1e-6) b.copy(a);
    const n1 = new T.Vector2(-a.y, a.x), n2 = new T.Vector2(-b.y, b.x);
    const miter = n1.add(n2).normalize();
    const denom = Math.max(.35, Math.abs(miter.dot(n2)));
    const reach = Math.min(half * 2.4, half / denom);
    edge.push({ left: [here[0] + miter.x * reach, here[1] + miter.y * reach],
      right: [here[0] - miter.x * reach, here[1] - miter.y * reach] });
  }
  const positions = new Float32Array(points.length * 6);
  for (let i = 0; i < points.length; i++) {
    const p = edge[i]!;
    positions.set([p.left[0], elevation, -p.left[1], p.right[0], elevation, -p.right[1]], i * 6);
  }
  const indices: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const l0 = i * 2, r0 = l0 + 1, l1 = l0 + 2, r1 = l0 + 3;
    indices.push(l0, r0, l1, r0, r1, l1);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function roadTint(id: string): number {
  if (id.includes("perimeter")) return 0x596267;
  if (id.includes("bridge")) return 0x687b7d;
  if (id.includes("spur")) return 0x667277;
  if (id.includes("service")) return 0x5d686a;
  return 0x626d70;
}

function mergePlaced(geos: T.BufferGeometry[]): T.BufferGeometry {
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

function addRoads(group: T.Group) {
  const dash = new T.LineDashedMaterial({ color: 0xffdf91, transparent: true, opacity: .86, dashSize: 3.4, gapSize: 4.3, depthWrite: false });
  // Follow the authored TIN stations. The Civil surface supplies the
  // road deck, so this route needs markings only.
  const stations=HAUL_RAMP.profileStationsMm.filter(p=>p.y>=HAUL_RAMP.centerlineMm[0][1]&&p.y<=HAUL_RAMP.centerlineMm[1][1]);
  for(const dx of [-8.7,0,8.7]){
    const points=stations.map(p=>scenePoint(HAUL_RAMP.centerXmm/1000+dx,p.y/1000,p.z/1000-dx*HAUL_RAMP.crossfallPct/100+.07));
    const stripe=new T.Line(new T.BufferGeometry().setFromPoints(points),dash);
    stripe.name="works-route-haul:"+dx;stripe.computeLineDistances();effect(stripe,"yard-dressing");group.add(stripe);
  }
  const roadBuckets = new Map<number, T.BufferGeometry[]>();
  const stripePositions: number[] = [];
  const reflectors: { x: number; north: number; heading: number; height: number }[] = [];
  WORKS_ROUTE_GRAPH.forEach((route, index) => {
    const baseY = .012 + index * .0004;
    const geometry = ribbon(route, baseY);
    if (!geometry) return;
    const tint = roadTint(route.id);
    let bucket = roadBuckets.get(tint);
    if (!bucket) { bucket = []; roadBuckets.set(tint, bucket); }
    bucket.push(geometry);
    const pts = route.polylineM;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!, b = pts[i + 1]!;
      stripePositions.push(a[0]!, baseY + .012, -a[1]!, b[0]!, baseY + .012, -b[1]!);
    }
    const half = Math.max(2.6, route.widthM / 2), points = route.polylineM;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!, b = points[i + 1]!, dx = b[0]! - a[0]!, dn = b[1]! - a[1]!;
      const length = Math.hypot(dx, dn);
      if (length < .1) continue;
      const nx = -dn / length, nn = dx / length, heading = Math.atan2(dn, dx);
      const count = Math.max(1, Math.floor(length / 28));
      for (let j = 0; j <= count; j++) {
        if (i > 0 && j === 0) continue;
        const t = j / count, x = a[0]! + dx * t, north = a[1]! + dn * t;
        for (const side of [-1, 1]) reflectors.push({ x: x + nx * side * (half - .3), north: north + nn * side * (half - .3), heading, height: baseY + .055 });
      }
    }
  });
  let roadOrder = 2;
  for (const [tint, geos] of roadBuckets) {
    const surface = addMesh(group, mergePlaced(geos), new T.MeshStandardMaterial({ color: tint, roughness: .88, metalness: .03 }), `works-road-batch:${tint.toString(16)}`);
    surface.renderOrder = roadOrder++;
  }
  if (stripePositions.length) {
    const segGeo = new T.BufferGeometry();
    segGeo.setAttribute("position", new T.Float32BufferAttribute(stripePositions, 3));
    const lines = new T.LineSegments(segGeo, dash);
    lines.computeLineDistances();
    lines.name = "works-route-stripes";
    effect(lines, "yard-dressing");
    group.add(lines);
  }
  if (reflectors.length) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(.42, .09, .3), new T.MeshStandardMaterial({ color: 0xffdf91, emissive: 0x60430e, emissiveIntensity: .55, metalness: .35, roughness: .3 }), reflectors.length);
    mesh.name = "works-road-edge-reflectors";
    effect(mesh, "yard-dressing");
    const pos = new T.Vector3(), scale = new T.Vector3(1, 1, 1), q = new T.Quaternion(), matrix = new T.Matrix4();
    reflectors.forEach((r, i) => {
      pos.set(r.x, r.height, -r.north); q.setFromAxisAngle(new T.Vector3(0, 1, 0), r.heading);
      mesh.setMatrixAt(i, matrix.compose(pos, q, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
}

function billboard(group: T.Group, district: District, x: number, north: number, height: number) {
  const id = district.zoneId as DistrictId;
  const accent = colorFor[id] ?? 0xf3bd60;
  const texture = makePaint(1024, 256, ctx => {
    ctx.clearRect(0, 0, 1024, 256);
    ctx.fillStyle = "#101b23ee";
    ctx.beginPath(); ctx.roundRect(6, 6, 1012, 244, 26); ctx.fill();
    ctx.fillStyle = `#${accent.toString(16).padStart(6, "0")}`;
    ctx.fillRect(22, 28, 18, 200);
    ctx.fillStyle = "#f9f3e4";
    ctx.font = "900 66px Helvetica, Arial, sans-serif";
    ctx.fillText(district.name.toUpperCase(), 68, 112, 910);
    ctx.fillStyle = "#b9c7ce";
    ctx.font = "bold 30px Helvetica, Arial, sans-serif";
    ctx.fillText(subtitle[id] ?? "WORKS DISTRICT   ·   OPEN ROUTES", 70, 181, 900);
    ctx.fillStyle = `#${accent.toString(16).padStart(6, "0")}`;
    ctx.fillRect(69, 205, 220, 6);
  });
  const sprite = new T.Sprite(new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }));
  sprite.name = `works-district-sign:${district.zoneId}`;
  sprite.position.copy(scenePoint(x, north, height));
  sprite.scale.set(42, 10.5, 1);
  sprite.renderOrder = 50;
  effect(sprite, "yard-dressing");
  group.add(sprite);
  const post = addMesh(group, new T.CylinderGeometry(.18, .24, height - 5, 8), new T.MeshStandardMaterial({ color: 0x48545b, metalness: .5, roughness: .42 }), `works-district-sign-post:${district.zoneId}`);
  post.position.copy(scenePoint(x, north, (height - 5) / 2));
  const halo = addMesh(group, new T.RingGeometry(5.7, 6.05, 40), new T.MeshBasicMaterial({ color: accent, transparent: true, opacity: .76, side: T.DoubleSide, depthWrite: false }), `works-district-marker:${district.zoneId}`);
  halo.rotation.x = -Math.PI / 2;
  halo.position.copy(scenePoint(x, north, .055));
  return { sprite, halo };
}

function box(group: T.Group, size: readonly [number, number, number], point: readonly [number, number, number], material: T.Material, name: string, rotationY = 0) {
  const mesh = addMesh(group, new T.BoxGeometry(...size), material, name, true);
  mesh.position.copy(scenePoint(point[0], point[1], point[2]));
  mesh.rotation.y = rotationY;
  return mesh;
}

function addLandscape(group: T.Group) {
  const texture = makePaint(512, 512, ctx => {
    ctx.fillStyle = "#808778"; ctx.fillRect(0, 0, 512, 512);
    let seed = 0x24810;
    const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    for (let i = 0; i < 14000; i++) {
      const shade = random() < .5 ? "#35483a" : "#d0c8a7";
      ctx.fillStyle = shade + (random() < .5 ? "16" : "23");
      ctx.fillRect(random() * 512, random() * 512, 1 + random() * 3, 1 + random() * 2);
    }
    ctx.strokeStyle = "#e2d5b244"; ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const x = random() * 512, y = random() * 512;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 18 + random() * 50, y - 4 + random() * 8); ctx.stroke();
    }
  });
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(48, 48);
  const dirt = new T.MeshStandardMaterial({ color: 0x716755, roughness: .98, metalness: 0 });
  const base = addMesh(group, new T.BoxGeometry(822, .72, 622), dirt, "works-landscape-plinth");
  base.position.y = -.51;
  base.receiveShadow = true;
  const shoulder = addMesh(group, new T.BoxGeometry(840, .24, 640), new T.MeshStandardMaterial({ color: 0xa08d6c, roughness: .92 }), "works-landscape-shoulder");
  // Keep the shoulder 30 mm below the surveyed yard so pavement and slabs
  // have a crisp edge without coplanar overlap.
  shoulder.position.y = -.15;
  const ground = addMesh(group, new T.PlaneGeometry(4600, 4600),
    new T.MeshStandardMaterial({ color: 0xffffff, map: texture, roughness: 1 }), "works-horizon-ground");
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.05;
  ground.receiveShadow = true;

  // A broad, continuous low ridge gives the site a horizon without isolated
  // cone props or visible model bounds. Its outer edge sits beyond the haze.
  const radii = [520, 720, 1100, 1740, 2080], segments = 144;
  const position = new Float32Array(radii.length * segments * 3), indices: number[] = [];
  for (let r = 0; r < radii.length; r++) for (let i = 0; i < segments; i++) {
    const angle = i / segments * Math.PI * 2;
    const waviness = Math.sin(angle * 3 + .6) * 8 + Math.sin(angle * 5 - .4) * 3.8 + Math.cos(angle * 2 + 2.2) * 4.5;
    const height = [-1.02, 5 + waviness * .38, 12 + waviness, 19 + waviness * .72, -1.03][r]!;
    const offset = (r * segments + i) * 3;
    position.set([Math.cos(angle) * radii[r]!, height, Math.sin(angle) * radii[r]!], offset);
  }
  for (let r = 0; r < radii.length - 1; r++) for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments, a = r * segments + i, b = r * segments + next, c = (r + 1) * segments + i, d = (r + 1) * segments + next;
    indices.push(a, b, c, b, d, c);
  }
  const ridgeGeometry = new T.BufferGeometry();
  ridgeGeometry.setAttribute("position", new T.BufferAttribute(position, 3));
  ridgeGeometry.setIndex(indices); ridgeGeometry.computeVertexNormals();
  const ridge = addMesh(group, ridgeGeometry, new T.MeshStandardMaterial({ color: 0x87968e, roughness: 1, side: T.DoubleSide }), "works-horizon-ridge");
  ridge.receiveShadow = false;

  const edgeMaterial = new T.MeshStandardMaterial({ color: 0xd1b46e, metalness: .26, roughness: .55 });
  const edges = [
    new T.BoxGeometry(840, .055, .72).translate(0, .015, -320),
    new T.BoxGeometry(840, .055, .72).translate(0, .015, 320),
    new T.BoxGeometry(.72, .055, 640).translate(-420, .015, 0),
    new T.BoxGeometry(.72, .055, 640).translate(420, .015, 0),
  ];
  addMesh(group, mergePlaced(edges), edgeMaterial, "works-pavement-edges");
}

function addCrane(group: T.Group) {
  const steel = new T.MeshStandardMaterial({ color: 0x516069, metalness: .58, roughness: .44 });
  const yellow = new T.MeshStandardMaterial({ color: 0xe8ad3e, metalness: .28, roughness: .45 });
  const dark = new T.MeshStandardMaterial({ color: 0x293238, metalness: .6, roughness: .4 });
  const cx = -224, north = 160;
  const placedBox = (size: readonly [number, number, number], pt: readonly [number, number, number], rotZ = 0) => {
    const g = new T.BoxGeometry(...size);
    if (rotZ) g.rotateZ(rotZ);
    const p = scenePoint(pt[0], pt[1], pt[2]);
    return g.translate(p.x, p.y, p.z);
  };
  const mastLegs: T.BufferGeometry[] = [];
  for (const dx of [-3.4, 3.4]) for (const dn of [-3.4, 3.4]) mastLegs.push(placedBox([.92, 57, .92], [cx + dx, north + dn, 28.5]));
  addMesh(group, mergePlaced(mastLegs), yellow, "works-tower-crane-mast-leg", true);
  const ties: T.BufferGeometry[] = [];
  for (const y of [8, 18, 28, 38, 48]) {
    ties.push(placedBox([7.4, .7, .76], [cx, north, y]), placedBox([.76, .7, 7.4], [cx, north, y]));
  }
  addMesh(group, mergePlaced(ties), steel, "works-tower-crane-tower-tie", true);
  box(group, [11, 1.2, 9], [cx, north, 58], dark, "works-tower-crane-crown");

  const head = new T.Group();
  head.position.copy(scenePoint(cx, north, 0));
  group.add(head);
  const headBox = (size: readonly [number, number, number], dx: number, dn: number, up: number) =>
    new T.BoxGeometry(...size).translate(dx, up, -dn);
  addMesh(head, headBox([102, 1.2, 2.2], 27, 0, 60), yellow, "works-tower-crane-jib", true);
  const headSteel: T.BufferGeometry[] = [headBox([29, 1.1, 2], -19, 0, 60)];
  const headDark: T.BufferGeometry[] = [];
  for (let x = -19; x < 76; x += 7.5) {
    headSteel.push(headBox([.48, 3.1, .48], x, 0, 60));
    if (x + 7.5 < 77) headDark.push(headBox([7.4, .42, .42], x + 3.75, 0, 61.2));
  }
  addMesh(head, mergePlaced(headSteel), steel, "works-tower-crane-counter-jib", true);
  addMesh(head, mergePlaced(headDark), dark, "works-tower-crane-lattice", true);
  addMesh(head, headBox([6, 4, 5.2], 7, -1.2, 54), new T.MeshStandardMaterial({ color: 0x8db6c1, metalness: .24, roughness: .28 }), "works-tower-crane-cab", true);

  const wire=box(group,[.15,54.15,.15],[cx+22,north,31.925],dark,"works-tower-crane-hook-line");
  const gates=[-218,-198].map(x=>box(group,[.26,1.06,7],[x,150,1.2],yellow,"works-tower-crossing-gate"));
  for(const gate of gates)gate.visible=false;
  const barYellow: T.BufferGeometry[] = [], barDark: T.BufferGeometry[] = [], barSteel: T.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    barYellow.push(placedBox([10, .65, .3], [145, 132 + side * .61, .85]));
    for (let i = 0; i < 9; i++) barDark.push(placedBox([.43, .66, .31], [141 + i, 132 + side * .61, .85], .34));
    for (const dx of [-4.3, 4.3]) barSteel.push(placedBox([.2, 1, .22], [145 + dx, 132 + side * .61, .52]));
  }
  const barricades = [
    addMesh(group, mergePlaced(barYellow), yellow, "works-trench-warning", true),
    addMesh(group, mergePlaced(barDark), dark, "works-trench-bar", true),
    addMesh(group, mergePlaced(barSteel), steel, "works-trench-post", true),
  ];
  for(const o of barricades)o.visible=false;
  return (actors:Parameters<WorksView["syncActors"]>[0])=>{
   const hook=actors["d15-hook"];
   wire.visible=!!hook;
   if(hook){wire.position.copy(scenePoint(hook.x/1000,hook.y/1000,31.925));head.rotation.y=hook.h*Math.PI/180}
   for(const o of gates)o.visible=!!actors["d15-road-game-gate-0"];
   for(const o of barricades)o.visible=!!actors["d17-road-closed"];
  };
}

function addForge(group: T.Group) {
  const shell = new T.MeshStandardMaterial({ color: 0x8b493a, metalness: .2, roughness: .7 });
  const cap = new T.MeshStandardMaterial({ color: 0xd4863f, metalness: .32, roughness: .5 });
  const stacks: T.BufferGeometry[] = [], rims: T.BufferGeometry[] = [];
  for (const [x, north, height] of [[224, 7, 25], [239, 16, 20]] as const) {
    const p = scenePoint(x, north, height / 2);
    stacks.push(new T.CylinderGeometry(2.15, 2.9, height, 16, 1).translate(p.x, p.y, p.z));
    const r = scenePoint(x, north, height - .22);
    rims.push(new T.CylinderGeometry(3.05, 3.05, .52, 16).translate(r.x, r.y, r.z));
  }
  addMesh(group, mergePlaced(stacks), shell, "works-forge-stack", true);
  addMesh(group, mergePlaced(rims), cap, "works-forge-stack-rim");
}

function addBatchPlant(group: T.Group) {
  const silo = new T.MeshStandardMaterial({ color: 0x75888b, metalness: .47, roughness: .39 });
  const band = new T.MeshStandardMaterial({ color: 0x293b44, metalness: .63, roughness: .35 });
  const top = new T.MeshStandardMaterial({ color: 0xbed0c5, metalness: .26, roughness: .42 });
  const bodies: T.BufferGeometry[] = [], roofs: T.BufferGeometry[] = [], bands: T.BufferGeometry[] = [];
  for (const [x, north, h] of [[229, -144, 27], [242, -151, 23], [255, -138, 19]] as const) {
    const pb = scenePoint(x, north, h / 2);
    bodies.push(new T.CylinderGeometry(4.1, 4.1, h, 20).translate(pb.x, pb.y, pb.z));
    const pr = scenePoint(x, north, h + 1.1);
    roofs.push(new T.ConeGeometry(4.2, 2.7, 20).translate(pr.x, pr.y, pr.z));
    for (const y of [4, 12, 20]) {
      if (y > h - 1) continue;
      const py = scenePoint(x, north, y);
      bands.push(new T.CylinderGeometry(4.22, 4.22, .34, 20).translate(py.x, py.y, py.z));
    }
    const po = scenePoint(x, north, -1.1);
    bands.push(new T.CylinderGeometry(.45, 2, 3, 12).translate(po.x, po.y, po.z));
  }
  addMesh(group, mergePlaced(bodies), silo, "works-batch-silo", true);
  addMesh(group, mergePlaced(roofs), top, "works-batch-silo-roof");
  addMesh(group, mergePlaced(bands), band, "works-batch-silo-band");
}

function addDigSite(group: T.Group) {
  const pile = new T.MeshStandardMaterial({ color: 0x9c7651, roughness: .95 });
  const soil = addMesh(group, new T.ConeGeometry(10, 4.4, 8), pile, "works-dig-spoil-pile");
  soil.position.copy(scenePoint(232, 174, 1.9));
  const striped = makePaint(512, 128, ctx => {
    ctx.fillStyle = "#ecb746"; ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = "#19252a";
    for (let x = -32; x < 560; x += 84) { ctx.beginPath(); ctx.moveTo(x, 128); ctx.lineTo(x + 54, 0); ctx.lineTo(x + 86, 0); ctx.lineTo(x + 32, 128); ctx.fill(); }
  });
  const border = new T.MeshStandardMaterial({ map: striped, roughness: .75, side: T.DoubleSide });
  const edge = addMesh(group, new T.PlaneGeometry(48, .7), border, "works-dig-hazard-edge");
  edge.rotation.x = -Math.PI / 2; edge.position.copy(scenePoint(222, 158.4, .08));
  const edge2 = addMesh(group, new T.PlaneGeometry(48, .7), border, "works-dig-hazard-edge");
  edge2.rotation.x = -Math.PI / 2; edge2.position.copy(scenePoint(222, 191.6, .08));
}

function addChannel(group: T.Group) {
  const water = new T.MeshStandardMaterial({ color: 0x39727a, metalness: .28, roughness: .22, transparent: true, opacity: .82, depthWrite: false });
  const surface = addMesh(group, new T.PlaneGeometry(19.6, 218), water, "works-drainage-channel-water");
  surface.rotation.x = -Math.PI / 2;
  surface.position.copy(scenePoint(-6, 0, -2.78));
  surface.renderOrder = 3;
}

function addGuidePips(group: T.Group) {
  const amber = new T.MeshStandardMaterial({ color: 0xf1ba4d, metalness: .32, roughness: .42 });
  const teal = new T.MeshStandardMaterial({ color: 0x4fd6c8, metalness: .25, roughness: .36 });
  for (const [side, color, tag] of [[-1, amber, "amber"], [1, teal, "teal"]] as const) {
    const geos: T.BufferGeometry[] = [];
    for (const n of [-1, 1]) {
      const pp = scenePoint(side * 211, n * 168, 1.05);
      geos.push(new T.CylinderGeometry(.28, .38, 2.1, 10).translate(pp.x, pp.y, pp.z));
      const pc = scenePoint(side * 211, n * 168, 2.25);
      geos.push(new T.SphereGeometry(.54, 12, 8).translate(pc.x, pc.y, pc.z));
    }
    addMesh(group, mergePlaced(geos), color, `works-route-guide-${tag}`);
  }
}

export function mixerTruck(group: T.Group) {
  const truck = new T.Group(); truck.name = "works-moving-mixer"; truck.visible = false;
  const chassis = new T.MeshStandardMaterial({ color: 0x34454e, metalness: .42, roughness: .48 });
  const cabPaint = new T.MeshStandardMaterial({ color: 0xd96b37, metalness: .28, roughness: .42 });
  const drumPaint = new T.MeshStandardMaterial({ color: 0xd4c7aa, metalness: .22, roughness: .34 });
  const glass = new T.MeshStandardMaterial({ color: 0x274b57, metalness: .55, roughness: .2 });
  const tire = new T.MeshStandardMaterial({ color: 0x1b2428, roughness: .88 });
  const wheelPositions: readonly [number, number][] = [[-3.5, -1.35], [-.8, -1.35], [2.85, -1.35], [-3.5, 1.35], [-.8, 1.35], [2.85, 1.35]];
  const deck = addMesh(truck, new T.BoxGeometry(9.6, .72, 2.6), chassis, "works-mixer-frame"); deck.position.set(-.1, 1.2, 0);
  for (const [x, z] of wheelPositions) {
    const wheel = addMesh(truck, new T.CylinderGeometry(.66, .66, .32, 24), tire, "works-mixer-wheel");
    wheel.rotation.x = Math.PI / 2; wheel.position.set(x, .67, z);
    const hub = addMesh(truck, new T.CylinderGeometry(.24, .24, .34, 16), chassis, "works-mixer-hub");
    hub.rotation.x = Math.PI / 2; hub.position.set(x, .67, z);
  }
  const cab = addMesh(truck, new T.BoxGeometry(2.45, 2.05, 2.44), cabPaint, "works-mixer-cab", true); cab.position.set(3.12, 2.05, 0);
  const windscreen = addMesh(truck, new T.BoxGeometry(.08, 1.05, 1.93), glass, "works-mixer-windscreen"); windscreen.position.set(4.37, 2.36, 0);
  const sideWindow = addMesh(truck, new T.BoxGeometry(1.3, .78, .06), glass, "works-mixer-side-window"); sideWindow.position.set(3.22, 2.52, -1.26);
  const drum = addMesh(truck, new T.CylinderGeometry(1.18, 1.18, 3.55, 20), drumPaint, "works-mixer-drum", true);
  drum.rotation.z = Math.PI / 2; drum.position.set(-.55, 2.3, 0);
  const drumBand = new T.MeshStandardMaterial({ color: 0x748587, metalness: .48, roughness: .3 });
  for (const x of [-1.75, -.6, .55]) {
    const ring = addMesh(truck, new T.TorusGeometry(1.185, .075, 8, 24), drumBand, "works-mixer-drum-band");
    ring.rotation.y = Math.PI / 2; ring.position.set(x, 2.3, 0);
  }
  const chute = addMesh(truck, new T.BoxGeometry(2.45, .14, .42), chassis, "works-mixer-chute"); chute.position.set(-4.45, 1.9, 0);
  const beacon = addMesh(truck, new T.CylinderGeometry(.17, .17, .22, 12), new T.MeshStandardMaterial({ color: 0xffc54a, emissive: 0x9a540d, emissiveIntensity: .75 }), "works-mixer-beacon"); beacon.position.set(3.3, 3.13, 0);
  group.add(truck);
  return { truck, drum, chute };
}

export interface WorksView {
  readonly group: T.Group;
  readonly districtCount: number;
  readonly roadCount: number;
  syncActors(actors: Readonly<Record<string, { x: number; y: number; z: number; h: number; stage?: string; tiltDeg?: number }>>, time: number): void;
  dispose(): void;
}

/** Scene-only site dressing for the 800 × 600 m Works; the saved BIM stays untouched. */
type YardMixer={truck:T.Group;sync:(time:number,stage:string,heading?:number)=>void};
export function createWorksView(makeMixer?:(group:T.Group)=>YardMixer): WorksView {
  const group = new T.Group();
  group.name = "works-site-dressing";
  addLandscape(group);
  addRoads(group);
  const labels = new Map<string, { sprite: T.Sprite; halo: T.Mesh }>();
  for (const district of WORKS_DISTRICTS) {
    const bounds = district.boundsM;
    const x = (bounds.x[0] + bounds.x[1]) / 2;
    const north = (bounds.y[0] + bounds.y[1]) / 2;
    labels.set(district.zoneId, billboard(group, district, x, north, 30));
  }
  const syncCrane=addCrane(group);
  addForge(group);
  addBatchPlant(group);
  addDigSite(group);
  addChannel(group);
  addGuidePips(group);
  const mixer = makeMixer?.(group) ?? mixerTruck(group);
  return {
    group,
    districtCount: WORKS_DISTRICTS.length,
    roadCount: WORKS_ROUTE_GRAPH.length+1,
    syncActors(actors, time) {
      syncCrane(actors);
      const pose = actors["works-mixer"];
      mixer.truck.visible = !!pose;
      if (!pose) return;
      mixer.truck.position.copy(scenePoint(pose.x / 1000, pose.y / 1000, pose.z / 1000));
      mixer.truck.rotation.set(0, pose.h * Math.PI / 180, 0);
      if("sync" in mixer){
        mixer.sync(time,pose.stage??"",actors["works-as6-mixer-chute/chute-carrier"]?.h);
        return;
      }
      mixer.drum.rotation.set(time * .48, 0, Math.PI / 2);
      mixer.chute.visible = /pour|delivery|receiver/i.test(pose.stage ?? "");
    },
    dispose() {
      for (const marker of labels.values()) marker.sprite.visible = marker.halo.visible = false;
      // The view owner retires this group through the shared provenance helper.
    },
  };
}
