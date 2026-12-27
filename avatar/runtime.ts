// Right of Way · crew avatar runtime (rung A4).
//
//   const kit = await loadCrewKit({ lod0, lod1, lod2, props, clips }); // ArrayBuffers (esbuild --loader:.glb=binary) or URLs;
//                                                                   // clips (optional): clips-m2m-game.glb or clips-m2m.glb
//   const crew = new CrewAvatar(kit, spec);                         // spec: avatar/spec.ts
//   scene.add(crew.root); crew.play("walk"); ... crew.update(dt, camera);
//
// What applying a spec does (all deterministic, from the normalised spec):
//   - morph influences (body), and each morph's bone offsets, then a re-bind, so joints sit where the shape puts them;
//   - a uniform scale that lands the exact stature;
//   - one palette (32 regions x colour, roughness, metalness, bulk) read by a single material: one draw call per crew member,
//     plus one for the name tag and crew patch decal;
//   - PPE toggles are palette visibility; clothing thickness is a per-region offset along the normal in the vertex shader;
//   - the manual wheelchair (props.glb) under the seated pose, its footplate fitted to the person's lower leg.
// Clips: idle, walk, wave, point, survey (laser level on its tripod, never aimed), climb_cab, sit (authored in Blender:
// avatar-src/build_base.py). Driving and the wheelchair's push and turn are sit + two-bone IK, computed here each frame.
// Retargeted clips (Mesh2Motion, CC0; avatar-src/retarget_m2m.py), when the kit has them: idle, walk and wave prefer them
// (ACTION_M2M) and fall back to the authored clips; emote("m2m:clapping") plays any of them. Seated, an emote moves only
// the spine and arms, over the seated legs, and only clips that passed the chair check (avatar/checks/m2m-clips.json).
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { CHAIR_FRAMES, PATCH_COLOURS, morphWeights, normalizeSpec, paletteFor, specHash, type AvatarSpec, type CrewMeasures } from "./spec";
import CHAIR from "./wheelchair.json";

export interface AvatarMeta {
  readonly regions: readonly string[];
  readonly morphs: readonly string[];
  readonly boneMorphs: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>;
  readonly neutralLocal: Readonly<Record<string, readonly number[]>>;
  readonly measures: CrewMeasures;
  readonly clips: Readonly<Record<string, { loop: boolean; seconds: number; seated?: boolean; prop?: string; propAt?: number[] }>>;
  readonly pelvisDrop: number;
  /** how far the decals step back onto the suit when there is no vest (ran: measured in the build at neutral) */
  readonly decalCoverallInsetM?: number;
  readonly pack?: { readonly assets: readonly string[]; readonly licence: string };
}

export interface M2MClipInfo {
  readonly loop: boolean;
  readonly seconds: number;
  /** the chair check: "ok", "needs the legs", or which hand part meets a drive wheel (ran: avatar-src/retarget_m2m.py) */
  readonly chair: string;
}

export interface CrewKit {
  readonly lods: readonly [GLTF, GLTF, GLTF];
  readonly props: GLTF;
  readonly meta: AvatarMeta;
  /** authored clips by name, plus retargeted ones as "m2m:<name>" */
  readonly clips: ReadonlyMap<string, THREE.AnimationClip>;
  readonly m2m: ReadonlyMap<string, M2MClipInfo>;
}

/** Actions that prefer a retargeted clip when the kit has it (game rule, look-checked in headless Blender 18 Dec).
 *  point, survey, climb_cab, sit and the chair and cab actions keep the authored clips. */
export const ACTION_M2M: Readonly<Partial<Record<ActionName, string>>> = { idle: "m2m:idle-subtle", walk: "m2m:walk", wave: "m2m:greeting" };
const SEATED_ACTIONS: ReadonlySet<ActionName> = new Set(["sit", "drive", "chair_push", "chair_turn"]);

type Src = ArrayBuffer | Uint8Array | string;
async function parse(loader: GLTFLoader, src: Src): Promise<GLTF> {
  if (typeof src === "string") return loader.loadAsync(src);
  const buf = src instanceof Uint8Array ? src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength) : src;
  return new Promise((ok, bad) => loader.parse(buf as ArrayBuffer, "", ok, bad));
}

export async function loadCrewKit(src: { lod0: Src; lod1: Src; lod2: Src; props: Src; clips?: Src }, stagger=false): Promise<CrewKit> {
  const loader = new GLTFLoader();
  let queue=Promise.resolve();
  const decode=(data:Src)=>{
    if(!stagger)return parse(loader,data);
    const parsed=queue.then(()=>new Promise<void>(r=>requestAnimationFrame(()=>r()))).then(()=>parse(loader,data));
    queue=parsed.then(()=>{},()=>{});
    return parsed;
  };
  const [l0, l1, l2, props, extra] = await Promise.all([decode(src.lod0), decode(src.lod1), decode(src.lod2), decode(src.props),
    src.clips ? decode(src.clips) : Promise.resolve(null)]);
  let meta: AvatarMeta | null = null;
  l0.scene.traverse((o) => { if (!meta && typeof o.userData.avatar === "string") meta = JSON.parse(o.userData.avatar); });
  if (!meta) throw new Error("crew-lod0.glb: no avatar extras on the rig");
  const clips = new Map(l0.animations.map((c) => [c.name, c]));
  const m2m = new Map<string, M2MClipInfo>();
  if (extra) {
    const x = (extra.parser.json as { extras?: { m2mClips?: string } }).extras?.m2mClips;
    const info = x ? (JSON.parse(x) as { clips: Record<string, M2MClipInfo> }).clips : {};
    for (const c of extra.animations) { clips.set(c.name, c); m2m.set(c.name, info[c.name] ?? { loop: true, seconds: c.duration, chair: "unchecked" }); }
  }
  return { lods: [l0, l1, l2], props, meta, clips, m2m };
}

// ------------------------------------------------------------------ the palette material (one per crew member)
export const LOD_DISTANCES_M = [7, 22] as const; // target: lod0 inside 7 m, lod1 to 22 m, lod2 beyond (A6 measures the cost)
const BULK_RANGE = 0.02;

function paletteMaterial(palette: THREE.DataTexture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPalette = { value: palette };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 _region;\nuniform sampler2D uPalette;\nflat varying float vRegion;\nflat varying float vStripe;\nvarying float vMask;\nvarying float vAO;")
      .replace("#include <morphtarget_vertex>", `#include <morphtarget_vertex>
        // _region.x = region id, +128 on seam vertices (no bulk there, so bulked regions taper instead of cracking)
        // _region = (region id, +128 on seam vertices; baked AO; stripe/beard mask; the mask's region id, 0 = none)
        float seam = step(127.5, _region.x); vRegion = _region.x - 128.0 * seam; vAO = _region.y / 255.0;
        vMask = _region.z / 255.0; vStripe = _region.w;
        float bulkR = texelFetch(uPalette, ivec2(int(vRegion + 0.5), 1), 0).a;
        // a visible mask region (a beard) brings its own bulk, blended by the mask so the edge stays closed
        float onS = vStripe > 0.5 ? step(0.5, texelFetch(uPalette, ivec2(int(vStripe + 0.5), 0), 0).a) : 0.0;
        float bulkS = vStripe > 0.5 ? texelFetch(uPalette, ivec2(int(vStripe + 0.5), 1), 0).a : bulkR;
        transformed += (1.0 - seam) * normalize(normal) * mix(bulkR, bulkS, onS * clamp(vMask * 2.0 - 0.5, 0.0, 1.0)) * ${BULK_RANGE.toFixed(3)};`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D uPalette;\nflat varying float vRegion;\nflat varying float vStripe;\nvarying float vMask;\nvarying float vAO;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec4 palC = texelFetch(uPalette, ivec2(int(vRegion + 0.5), 0), 0);
        vec4 palM = texelFetch(uPalette, ivec2(int(vRegion + 0.5), 1), 0);
        if (vStripe > 0.5) {
          // stripes, hi-vis bands and the beard: a straight edge where the interpolated mask crosses 0.5, antialiased
          vec4 sC = texelFetch(uPalette, ivec2(int(vStripe + 0.5), 0), 0);
          vec4 sM = texelFetch(uPalette, ivec2(int(vStripe + 0.5), 1), 0);
          float w = max(fwidth(vMask), 1e-4);
          float k = sC.a > 0.5 ? smoothstep(0.5 - w, 0.5 + w, vMask) : 0.0;
          palC = vec4(mix(palC.rgb, sC.rgb, k), palC.a); palM = mix(palM, sM, k);
        }
        if (palC.a < 0.5) discard;
        diffuseColor.rgb = palC.rgb * mix(0.35, 1.0, vAO);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = palM.r;")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor = palM.g;");
  };
  m.customProgramCacheKey = () => "row-crew-palette-v2";
  return m;
}

function paletteTexture(meta: AvatarMeta, spec: AvatarSpec): THREE.DataTexture {
  const look = paletteFor(spec), data = new Float32Array(32 * 2 * 4), c = new THREE.Color();
  meta.regions.forEach((name, i) => {
    const l = look[name] ?? { colour: "#ff00ff", visible: true, roughness: 0.5, metalness: 0, bulk: 0 };
    c.set(l.colour); // sRGB hex -> working (linear) colour
    data.set([c.r, c.g, c.b, l.visible ? 1 : 0], i * 4);
    data.set([l.roughness, l.metalness, 0, Math.max(0, Math.min(1, l.bulk / BULK_RANGE))], (32 + i) * 4);
  });
  const t = new THREE.DataTexture(data, 32, 2, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ name tag and crew patch (a 256 x 256 canvas atlas)
function drawDecals(spec: AvatarSpec): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  g.clearRect(0, 0, 256, 256);
  // name tag: top 256 x 64 (uv v 0.75-1)
  g.fillStyle = "#f3f1ea"; g.strokeStyle = "#2a2a2a"; g.lineWidth = 4;
  g.beginPath(); g.roundRect(4, 4, 248, 56, 10); g.fill(); g.stroke();
  g.fillStyle = "#1b1b1b"; g.font = "bold 36px Helvetica, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(spec.nameTag, 128, 34, 232);
  // crew patch: bottom-left 128 x 128 (uv 0-0.5)
  const p = spec.patch, cx = 64, cy = 192, r = 58;
  g.save(); g.beginPath();
  if (p.shape === "circle") g.arc(cx, cy, r, 0, Math.PI * 2);
  else if (p.shape === "square") g.roundRect(cx - r, cy - r, 2 * r, 2 * r, 10);
  else if (p.shape === "diamond") { g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); }
  else if (p.shape === "hexagon") for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; g[k ? "lineTo" : "moveTo"](cx + r * Math.cos(a), cy + r * Math.sin(a)); }
  else { g.moveTo(cx - r * 0.85, cy - r * 0.8); g.lineTo(cx + r * 0.85, cy - r * 0.8); g.lineTo(cx + r * 0.85, cy + r * 0.05); g.quadraticCurveTo(cx + r * 0.6, cy + r * 0.7, cx, cy + r); g.quadraticCurveTo(cx - r * 0.6, cy + r * 0.7, cx - r * 0.85, cy + r * 0.05); }
  g.closePath(); g.fillStyle = PATCH_COLOURS[p.field]; g.fill(); g.lineWidth = 6; g.strokeStyle = "#e8e4d8"; g.stroke(); g.clip();
  g.fillStyle = g.strokeStyle = PATCH_COLOURS[p.emblemColour]; g.lineWidth = 10; g.lineCap = g.lineJoin = "round";
  g.beginPath();
  const e = p.emblem;
  if (e === "chevron") { g.moveTo(cx - 30, cy + 8); g.lineTo(cx, cy - 22); g.lineTo(cx + 30, cy + 8); g.moveTo(cx - 30, cy + 30); g.lineTo(cx, cy); g.lineTo(cx + 30, cy + 30); g.stroke(); }
  else if (e === "star") { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 14 : 34; g[k ? "lineTo" : "moveTo"](cx + rr * Math.cos(a), cy + rr * Math.sin(a)); } g.closePath(); g.fill(); }
  else if (e === "bolt") { g.moveTo(cx + 8, cy - 36); g.lineTo(cx - 16, cy + 4); g.lineTo(cx + 2, cy + 4); g.lineTo(cx - 8, cy + 36); g.lineTo(cx + 18, cy - 6); g.lineTo(cx, cy - 6); g.closePath(); g.fill(); }
  else if (e === "wheel") { g.arc(cx, cy, 30, 0, Math.PI * 2); for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; g.moveTo(cx + 30 * Math.cos(a), cy + 30 * Math.sin(a)); g.lineTo(cx - 30 * Math.cos(a), cy - 30 * Math.sin(a)); } g.stroke(); }
  else if (e === "bar") { g.fillRect(cx - 34, cy - 9, 68, 18); }
  else if (e === "ring") { g.lineWidth = 12; g.arc(cx, cy, 26, 0, Math.PI * 2); g.stroke(); }
  else if (e === "triangle") { g.moveTo(cx, cy - 32); g.lineTo(cx + 32, cy + 24); g.lineTo(cx - 32, cy + 24); g.closePath(); g.fill(); }
  else { for (let x = -36; x <= 36; x += 4) g[x === -36 ? "moveTo" : "lineTo"](cx + x, cy + 12 * Math.sin(x / 9)); g.stroke(); }
  g.restore();
  return cv;
}

function decalMaterial(spec: AvatarSpec, meta: AvatarMeta): THREE.MeshStandardMaterial {
  const cv = drawDecals(spec);
  const tex = cv ? new THREE.CanvasTexture(cv) : null;
  if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; }
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  // over a coverall there is no vest: sit the decals back onto the suit by the inset the build measured
  const back = spec.ppe.garment === "coverall" ? -(meta.decalCoverallInsetM ?? 0.0115) : 0;
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <morphtarget_vertex>", `#include <morphtarget_vertex>\n transformed += normalize(normal) * ${back.toFixed(4)};`); };
  m.customProgramCacheKey = () => `row-crew-decal-${back}`;
  return m;
}

// ------------------------------------------------------------------ two-bone IK (analytic: law of cosines, pole for the elbow)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _ikUp = new THREE.Vector3(), _ikRight = new THREE.Vector3(), _ikTarget = new THREE.Vector3(), _ikPole = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _pq = new THREE.Quaternion();
function rotateWorld(bone: THREE.Object3D, q: THREE.Quaternion) {
  // bone.quaternion <- parentWorld^-1 * q * boneWorld
  bone.parent!.getWorldQuaternion(_pq);
  bone.getWorldQuaternion(_q2);
  bone.quaternion.copy(_pq.invert().multiply(q).multiply(_q2));
  bone.updateMatrixWorld(true);
}
export function twoBoneIK(upper: THREE.Bone, lower: THREE.Bone, end: THREE.Bone, target: THREE.Vector3, pole: THREE.Vector3) {
  upper.updateWorldMatrix(true, true);
  upper.getWorldPosition(_a); lower.getWorldPosition(_b); end.getWorldPosition(_c);
  const lab = _a.distanceTo(_b), lbc = _b.distanceTo(_c), lat = Math.min(Math.max(_a.distanceTo(target), 1e-4), lab + lbc - 1e-4);
  // 1. elbow: set the interior angle at the elbow
  const cur = _v1.subVectors(_a, _b).normalize().angleTo(_v2.subVectors(_c, _b).normalize());
  const want = Math.acos(THREE.MathUtils.clamp((lab * lab + lbc * lbc - lat * lat) / (2 * lab * lbc), -1, 1));
  const axis = _v3.crossVectors(_t.subVectors(_b, _a), _v2.subVectors(_c, _b));
  if (axis.lengthSq() < 1e-10) axis.subVectors(pole, _a).cross(_t).normalize(); else axis.normalize();
  rotateWorld(lower, _q.setFromAxisAngle(axis, cur - want));
  // 2. swing the shoulder so the wrist reaches the target
  end.getWorldPosition(_c);
  rotateWorld(upper, _q.setFromUnitVectors(_t.subVectors(_c, _a).normalize(), _v1.subVectors(target, _a).normalize()));
  // 3. turn the chain about shoulder->target so the elbow points to the pole
  lower.getWorldPosition(_b);
  const at = _v1.subVectors(target, _a).normalize();
  const pb = _v2.subVectors(_b, _a), pp = _v3.subVectors(pole, _a);
  pb.addScaledVector(at, -pb.dot(at)); pp.addScaledVector(at, -pp.dot(at));
  if (pb.lengthSq() > 1e-10 && pp.lengthSq() > 1e-10) {
    const ang = Math.atan2(at.dot(_v4.crossVectors(pb, pp)), pb.dot(pp));
    rotateWorld(upper, _q.setFromAxisAngle(at, ang));
  }
}

// ------------------------------------------------------------------ the crew member
export type ActionName = "idle" | "walk" | "wave" | "point" | "survey" | "climb_cab" | "sit" | "drive" | "chair_push" | "chair_turn";

export class CrewAvatar {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  readonly spec: AvatarSpec;
  readonly hash: string;
  readonly scale: number;
  readonly lodMeshes: THREE.SkinnedMesh[] = [];
  readonly decals: THREE.SkinnedMesh | null = null;
  readonly skeleton: THREE.Skeleton;
  readonly bones = new Map<string, THREE.Bone>();
  readonly mixer: THREE.AnimationMixer;
  readonly chair: THREE.Object3D | null = null;
  readonly prop: THREE.Object3D | null = null;
  /** Wheel centre and plane for "drive" (in root space); the cab sets it. */
  wheel = { centre: new THREE.Vector3(0, 1.0, 0.42), normal: new THREE.Vector3(0, 0.55, -1).normalize(), radius: 0.19 };
  lodLevel = 0;
  private action: ActionName = "idle";
  private current: THREE.AnimationAction | null = null;
  private emoteAction: THREE.AnimationAction | null = null;
  private lowerAction: THREE.AnimationAction | null = null;
  private upperBones: Set<string> | null = null;
  private time = 0;
  private seatY = 0;
  private readonly palette: THREE.DataTexture;
  private readonly clipCache = new Map<string, THREE.AnimationClip>();
  private readonly kit: CrewKit;

  constructor(kit: CrewKit, specIn: AvatarSpec | unknown) {
    this.kit = kit;
    const spec = (this.spec = normalizeSpec(specIn));
    this.hash = specHash(spec);
    const meta = kit.meta, mw = morphWeights(spec, meta.measures);
    this.scale = mw.scale;
    // LOD0 owns the skeleton; LOD1 and LOD2 meshes are rebound to it (same armature, joints matched by name)
    const scene0 = cloneSkinned(kit.lods[0].scene) as THREE.Object3D;
    let sk: THREE.Skeleton | null = null;
    scene0.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o as THREE.Bone);
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) { const m = o as THREE.SkinnedMesh; sk = m.skeleton; if (m.name.includes("decals") || (m.geometry.attributes.uv && !m.geometry.attributes._region)) (this as { decals: THREE.SkinnedMesh }).decals = m; else this.lodMeshes[0] = m; }
    });
    this.skeleton = sk!;
    // SkeletonUtils.clone shares the source skeleton's boneInverses (array AND matrices) with every clone, and rebind()
    // writes them: without private copies each new crew member re-binds all the others (and the kit) to its own body.
    scene0.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) m.skeleton.boneInverses = m.skeleton.boneInverses.map((x) => x.clone()); });
    for (const level of [1, 2] as const) {
      kit.lods[level].scene.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        if (!m.isSkinnedMesh || !m.geometry.attributes._region) return;
        const sm = new THREE.SkinnedMesh(m.geometry, undefined);
        sm.morphTargetDictionary = { ...m.morphTargetDictionary }; sm.morphTargetInfluences = new Array(m.morphTargetInfluences!.length).fill(0);
        const order = m.skeleton.bones.map((b) => this.bones.get(b.name)!);
        const inv = m.skeleton.boneInverses.map((x) => x.clone());
        this.lodMeshes[0].parent!.add(sm);
        sm.bind(new THREE.Skeleton(order, inv), this.lodMeshes[0].bindMatrix);
        sm.frustumCulled = false;
        this.lodMeshes[level] = sm;
      });
    }
    // bone offsets for this body, then re-bind every mesh at the new rest pose
    const restPos = new Map<string, THREE.Vector3>();
    for (const [name, b] of this.bones) {
      const p = b.position.clone();
      for (const [morph, w] of Object.entries(mw.weights)) { const d = meta.boneMorphs[morph]?.[name]; if (w && d) p.add(new THREE.Vector3(d[0], d[1], d[2]).multiplyScalar(w)); }
      restPos.set(name, p);
    }
    this.rebind(restPos);
    this.restPos = restPos;
    // morph influences (the GLB stores int8 deltas scaled per target: extras.morphScale)
    for (const m of [...this.lodMeshes, ...(this.decals ? [this.decals] : [])]) {
      const scales = ((m.userData.morphScale ?? (m.geometry.userData as { morphScale?: number[] }).morphScale) as number[] | undefined) ?? findMorphScale(kit, m);
      for (const [name, idx] of Object.entries(m.morphTargetDictionary ?? {})) m.morphTargetInfluences![idx] = (mw.influences[name] ?? 0) * (scales?.[idx] ?? 1);
      m.frustumCulled = false;
    }
    // materials
    this.palette = paletteTexture(meta, spec);
    const mat = paletteMaterial(this.palette);
    for (const m of this.lodMeshes) { m.material = mat; m.castShadow = true; m.receiveShadow = true; }
    if (this.decals) this.decals.material = decalMaterial(spec, this.kit.meta);
    this.body.scale.setScalar(this.scale);
    this.body.add(scene0);
    this.root.add(this.body);
    this.root.name = `crew ${spec.nameTag} ${this.hash}`;
    this.mixer = new THREE.AnimationMixer(scene0);
    // the manual wheelchair, fitted to this person
    if (spec.mobility.mode === "manual-wheelchair") {
      const chair = kit.props.scene.getObjectByName("wheelchair")!.clone(true);
      const frameMat = new THREE.MeshStandardMaterial({ color: CHAIR_FRAMES[spec.mobility.frame], metalness: 0.6, roughness: 0.4 });
      chair.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.name === "wheelchair-frame") (o as THREE.Mesh).material = frameMat; });
      (this as { chair: THREE.Object3D }).chair = chair;
      this.root.add(chair);
      this.fitSeated();
      this.setAction("chair_push");
    } else this.setAction("idle");
    this.setLod(0);
  }

  private restPos: Map<string, THREE.Vector3>;
  private readonly restQuat = new Map<string, THREE.Quaternion>();
  private dequant: THREE.Matrix4[] | null = null;

  /** Move the bones' rest positions and re-bind: boneInverse = inverse(new rest world) x the matrix the GLB baked in. */
  private rebind(restPos: Map<string, THREE.Vector3>) {
    const root = this.lodMeshes[0].parent!;
    root.updateWorldMatrix(true, true);
    const sk = this.skeleton;
    if (!this.dequant) {
      // what the file's inverse bind matrices hold beyond the rest pose (identity for plain float positions)
      this.dequant = sk.bones.map((b, i) => b.matrixWorld.clone().multiply(sk.boneInverses[i]));
      for (const [n, b] of this.bones) this.restQuat.set(n, b.quaternion.clone());
    }
    for (const [n, b] of this.bones) { b.position.copy(restPos.get(n)!); b.quaternion.copy(this.restQuat.get(n)!); }
    root.updateWorldMatrix(true, true);
    const meshWorldInv = this.lodMeshes[0].matrixWorld.clone().invert();
    sk.bones.forEach((b, i) => sk.boneInverses[i].copy(b.matrixWorld).invert().premultiply(new THREE.Matrix4()).multiply(this.dequant![i]));
    for (const m of this.lodMeshes.slice(1)) m.skeleton.boneInverses.forEach((x, i) => x.copy(sk.boneInverses[sk.bones.indexOf(m.skeleton.bones[i])]));
    if (this.decals && this.decals.skeleton !== sk) this.decals.skeleton.boneInverses.forEach((x, i) => x.copy(sk.boneInverses[sk.bones.indexOf(this.decals!.skeleton.bones[i])]));
    void meshWorldInv;
  }

  /** Seated pose: put the hip joint on the seat (seat height + 0.095 m), slide the chair under it, fit the footplate. */
  private fitSeated() {
    const clip = this.clip("sit");
    const act = this.mixer.clipAction(clip); act.play(); this.mixer.update(0);
    this.root.updateWorldMatrix(true, true);
    // read the pose BEFORE stop(): stopping the last action on a binding restores the bones' original state
    const hip = this.bones.get("thigh_l")!.getWorldPosition(new THREE.Vector3()), ankle = this.bones.get("foot_l")!.getWorldPosition(new THREE.Vector3());
    act.stop();
    const seat = CHAIR.chair.seatHeight / 1000, hipAbove = this.kit.meta.clips.sit && (this.kit.meta.clips.sit as { hipAboveSeat?: number }).hipAboveSeat || 0.095;
    this.seatY = seat + hipAbove - (hip.y - this.body.position.y);
    if (this.chair) {
      this.chair.position.set(0, 0, hip.z - 0.06);   // the hip sits 60 mm ahead of the drive axle, over the seat's back
      const fp = this.chair.getObjectByName("wheelchair-footplate");
      if (fp) fp.position.y = Math.max(-0.06, Math.min(0.12, ankle.y + this.seatY - 0.075 - CHAIR.chair.footplateZ[1] / 1000));
    }
  }

  /** This body's copy of a clip: the pelvis track moved by the pelvis rest offset this body has. */
  clip(name: string): THREE.AnimationClip {
    const hit = this.clipCache.get(name); if (hit) return hit;
    const src = this.kit.clips.get(name);
    if (!src) throw new Error(`no clip ${name}`);
    const c = src.clone();
    const pel = this.bones.get("pelvis")!, n0 = this.kit.meta.neutralLocal.pelvis;
    const neutral = this.restPos ? new THREE.Vector3() : new THREE.Vector3();
    const rest0 = this.kit.lods[0].scene.getObjectByName("pelvis")!.position;
    const d = this.restPos.get("pelvis")!.clone().sub(rest0);
    for (const t of c.tracks) if (t.name === "pelvis.position") for (let i = 0; i < t.values.length; i += 3) { t.values[i] += d.x; t.values[i + 1] += d.y; t.values[i + 2] += d.z; }
    void pel; void n0; void neutral;
    // Retargeted locomotion exaggerates finger spread. Blend only the finger
    // rotations toward the rig's relaxed bind pose, once per cached clip.
    // Preserve wrist motion, explicit gestures and seated wheel contacts.
    if (name === ACTION_M2M.idle || name === ACTION_M2M.walk) {
      const q = new THREE.Quaternion();
      for (const track of c.tracks) {
        const finger = /^(index|middle|ring|pinky|thumb)_0[123]_[lr]\.quaternion$/.test(track.name);
        if (!finger) continue;
        const rest = this.kit.lods[0].scene.getObjectByName(track.name.split(".")[0])!.quaternion;
        for (let i = 0; i < track.values.length; i += 4) {
          q.fromArray(track.values, i).slerp(rest, 0.58).normalize().toArray(track.values, i);
        }
      }
    }
    this.clipCache.set(name, c);
    return c;
  }

  setAction(name: ActionName) {
    // an emote, if one is playing, hands back here: fade from it, and let the seated legs' holding copy fade with it
    const from = this.emoteAction ?? this.current;
    if (this.lowerAction) { this.lowerAction.fadeOut(0.25); this.lowerAction = null; }
    this.emoteAction = null;
    this.action = name;
    const base = name === "drive" || name === "chair_push" || name === "chair_turn" ? "sit" : name;
    const meta = this.kit.meta.clips[base];
    const pref = ACTION_M2M[name];
    const next = this.mixer.clipAction(this.clip(pref && this.kit.clips.has(pref) ? pref : base));   // the authored clip is the fallback
    next.reset(); next.setLoop(meta?.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); next.clampWhenFinished = true;
    if (from && from !== next) next.crossFadeFrom(from, 0.25, false);
    next.play();
    this.current = next;
    this.body.position.y = base === "sit" ? this.seatY : 0;
    // survey: the laser level on its tripod, set in front (never held)
    if (this.prop) { this.root.remove(this.prop); (this as { prop: THREE.Object3D | null }).prop = null; }
    if (base === "survey") {
      const tri = this.kit.props.scene.getObjectByName("tripod")!.clone(true);
      tri.position.set(0, 0, 0.5 * this.scale);
      tri.rotation.y = Math.PI; // the display faces the operator
      (this as { prop: THREE.Object3D | null }).prop = tri; this.root.add(tri);
    }
    if (name === "drive") {
      const w = this.kit.props.scene.getObjectByName("steering-wheel")!.clone(true);
      w.position.copy(this.wheel.centre); w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.wheel.normal.clone().negate());
      (this as { prop: THREE.Object3D | null }).prop = w; this.root.add(w);
    }
  }

  get actionName() { return this.action; }

  /** Retargeted clips this crew member can play now: all of them standing; seated, only those the chair check passed. */
  emotes(): string[] {
    const seated = SEATED_ACTIONS.has(this.action);
    return [...this.kit.m2m].filter(([, i]) => !seated || i.chair === "ok").map(([n]) => n);
  }

  /** Play a retargeted clip over the current action ("m2m:clapping"). False if the kit lacks it, or if seated and the chair
   *  check failed it. Seated, it moves the spine and arms only, over the seated legs. A one-shot emote hands back to the
   *  action when it ends; setAction() ends any emote. */
  emote(name: string): boolean {
    const info = this.kit.m2m.get(name);
    if (!info) return false;
    const seated = SEATED_ACTIONS.has(this.action);
    if (seated && info.chair !== "ok") return false;
    const from = this.emoteAction ?? this.current;
    const act = this.mixer.clipAction(seated ? this.part(name, true) : this.clip(name));
    act.reset(); act.setLoop(info.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); act.clampWhenFinished = true;
    if (seated && !this.lowerAction) {
      const low = this.mixer.clipAction(this.part("sit", false));
      low.reset(); low.play(); this.lowerAction = low;
    }
    if (from && from !== act) act.crossFadeFrom(from, 0.25, false);
    act.play();
    this.emoteAction = act;
    return true;
  }

  get emoteName(): string | null { return this.emoteAction ? this.emoteAction.getClip().name.replace(/^upper:/, "") : null; }

  /** The spine-and-arms (upper) or pelvis-and-legs (lower) tracks of this body's copy of a clip. */
  private part(name: string, upper: boolean): THREE.AnimationClip {
    const key = (upper ? "upper:" : "lower:") + name;
    const hit = this.clipCache.get(key); if (hit) return hit;
    if (!this.upperBones) { const u = new Set<string>(); this.bones.get("spine_01")!.traverse((o) => { u.add(o.name); }); this.upperBones = u; }
    const src = this.clip(name), up = this.upperBones;
    const c = new THREE.AnimationClip(key, src.duration, src.tracks.filter((t) => up.has(t.name.slice(0, t.name.lastIndexOf("."))) === upper));
    this.clipCache.set(key, c);
    return c;
  }

  setLod(level: number) {
    this.lodLevel = level;
    this.lodMeshes.forEach((m, i) => (m.visible = i === level));
    if (this.decals) this.decals.visible = level < 2;
  }

  /** Advance the clip, then the procedural layers (IK hands on the wheel or the push rims). */
  update(dt: number, camera?: THREE.Camera) {
    this.time += dt;
    if (camera) {
      const d = camera.getWorldPosition(_t).distanceTo(this.root.getWorldPosition(_a));
      const lvl = d < LOD_DISTANCES_M[0] ? 0 : d < LOD_DISTANCES_M[1] ? 1 : 2;
      if (lvl !== this.lodLevel) this.setLod(lvl);
    }
    this.mixer.update(dt);
    if (this.emoteAction && this.emoteAction.loop === THREE.LoopOnce && !this.emoteAction.isRunning()) this.setAction(this.action);
    if (!this.emoteAction && this.lodLevel < 2 && (this.action === "drive" || !!this.chair && SEATED_ACTIONS.has(this.action) || this.action === "chair_push" || this.action === "chair_turn")) this.handsIK();
  }

  private tip = 0;
  /** Tilt about the axle of this fitted chair, keeping its hub fixed in the parent frame. */
  balance(tilt: number, tip: number) {
    if (!this.chair) return;
    const y = CHAIR.chair.driveWheelDiameter / 2000, z = this.chair.position.z;
    this.root.rotation.x = -tilt;
    this.root.position.set(0, y*(1-Math.cos(tilt))-z*Math.sin(tilt), z*(1-Math.cos(tilt))+y*Math.sin(tilt));
    this.tip = tip;
  }

  private handsIK() {
    this.root.updateWorldMatrix(true, true);
    const B = (n: string) => this.bones.get(n)!;
    for (const side of ["l", "r"] as const) {
      const sx = side === "l" ? 1 : -1;   // the crew member's left is +x
      if (this.action === "drive") {
        const { centre, normal, radius } = this.wheel;
        _ikUp.set(0, 1, 0).projectOnPlane(normal).normalize();
        _ikRight.crossVectors(_ikUp, normal).normalize();
        const a = (sx > 0 ? 150 : 30) * (Math.PI / 180) + 0.06 * Math.sin(this.time * 0.9);
        _ikTarget.copy(centre).addScaledVector(_ikRight, Math.cos(a) * radius * -1).addScaledVector(_ikUp, Math.sin(a) * radius);
        this.root.localToWorld(_ikTarget);
        this.root.localToWorld(_ikPole.set(sx * 0.6, 0.6, 0.0));
      } else {
        // push rim: a circle about the drive axle, in the wheel plane at y = +-pushRimY. Hands sweep from behind the top
        // to the front on the push, lift and return above the rim. Turning: one hand pushes, the other pulls.
        const c = CHAIR.chair, R = c.pushRimRadius / 1000, axleY = c.driveWheelDiameter / 2000, rimX = (sx * (c.pushRimY + 20)) / 1000;
        const period = 1.1, ph = ((this.time / period) % 1 + 1) % 1;
        const dir = this.action === "chair_turn" ? sx : 1;
        const pushing = ph < 0.55, u = pushing ? ph / 0.55 : (ph - 0.55) / 0.45;
        const a0 = 110, a1 = 35; // degrees from the forward horizontal, about the axle
        let ang = pushing ? a0 + (a1 - a0) * u : a1 + (a0 - a1) * u;
        if (dir < 0) ang = 180 - ang + 0; // pulling back: mirror the sweep
        // The same arc reverses as the casters come down. Both hands stay
        // planted through the balance pose. Park the wrists over the rims.
        const planted = this.tip > .008 || this.action === "sit";
        if (planted) ang = 98 - 36*this.tip;
        const lift = planted ? .047 : pushing ? .036 : .036 + Math.sin(Math.PI * u) * .09;
        const z = (this.chair?.position.z ?? 0) + Math.cos((ang * Math.PI) / 180) * R, y = axleY + Math.sin((ang * Math.PI) / 180) * R + lift;
        this.root.localToWorld(_ikTarget.set(rimX, y, z));
        this.root.localToWorld(_ikPole.set(sx * 0.7, 0.9, -0.4));
        // the wheels turn with the push
        if (!planted && side === "l") {
          const spin = (this.time * (this.action === "chair_turn" ? 1.4 : 2.0)) % (Math.PI * 2);
          // Both wheel meshes are authored from the floor. Keep the axle fixed as they spin.
          this.chair?.traverse((o) => {
            if (o.name !== "wheelchair-tyres" && o.name !== "wheelchair-rims") return;
            o.rotation.x = spin;
            o.position.set(0, axleY * (1 - Math.cos(spin)), -axleY * Math.sin(spin));
          });
        }
      }
      twoBoneIK(B(`upperarm_${side}`), B(`lowerarm_${side}`), B(`hand_${side}`), _ikTarget, _ikPole);
    }
  }

  dispose() {
    this.mixer.stopAllAction();
    this.palette.dispose();
    for (const m of this.lodMeshes) (m.material as THREE.Material).dispose();
    if (this.decals) { const mm = this.decals.material as THREE.MeshStandardMaterial; mm.map?.dispose(); mm.dispose(); }
  }
}

function findMorphScale(kit: CrewKit, m: THREE.SkinnedMesh): number[] | undefined {
  // GLTFLoader keeps mesh extras on the Mesh object's userData; clones and rebinding keep the geometry, so look it up by target count
  for (const lod of kit.lods) {
    let hit: number[] | undefined;
    lod.scene.traverse((o) => { const sm = o as THREE.SkinnedMesh; if (!hit && sm.isSkinnedMesh && sm.geometry === m.geometry) hit = sm.userData.morphScale as number[]; });
    if (hit) return hit;
  }
  return undefined;
}
