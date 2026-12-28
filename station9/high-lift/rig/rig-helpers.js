import * as THREE from "three";

/**
 * Shared math, procedural textures, materials, and articulated-rig builders
 * for Mutiny Works XL vehicle rigs. Zero external asset dependencies.
 */

export function clamp(v, lo, hi) {
  const n = Number.isFinite(v) ? v : 0;
  return n < lo ? lo : n > hi ? hi : n;
}

export function clamp01(v) {
  return clamp(v, 0, 1);
}

export function finiteAngle(v) {
  return Number.isFinite(v) ? v : 0;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Compute left/right Ackermann wheel yaw angles (around +Y) from bicycle-model
 * steering angle `steer` (rad, + = left turn toward -Z, - = right turn toward +Z).
 */
export function ackermannAngles(steer, wheelbase, track, maxAngle = 0.72) {
  const s = clamp(finiteAngle(steer), -maxAngle, maxAngle);
  if (Math.abs(s) < 1e-4) return { left: 0, right: 0 };
  const sign = s >= 0 ? 1 : -1;
  const absS = Math.abs(s);
  const turnRadius = wheelbase / Math.tan(absS);
  const halfT = track * 0.5;
  const inner = Math.atan2(wheelbase, Math.max(0.25, turnRadius - halfT));
  const outer = Math.atan2(wheelbase, turnRadius + halfT);
  const innerClamped = Math.min(inner, maxAngle * 1.12);
  const outerClamped = Math.min(outer, maxAngle);
  if (sign > 0) {
    // Turning left (-Z): left wheel (-Z) is inner
    return { left: innerClamped, right: outerClamped };
  }
  // Turning right (+Z): right wheel (+Z) is inner
  return { left: -outerClamped, right: -innerClamped };
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (gracefully returns null outside DOM)
// ---------------------------------------------------------------------------

function makeCanvas(w, h) {
  if (typeof document === "undefined" || !document.createElement) return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

function finalizeTexture(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  if (!canvas) return null;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb && "colorSpace" in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function makeHazardTexture({
  stripeA = "#f0b418",
  stripeB = "#1c1f24",
  repeatX = 2,
  repeatY = 1,
} = {}) {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = stripeA;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = stripeB;
  const step = 64;
  for (let x = -256; x < 512; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + step * 0.5, 0);
    ctx.lineTo(x + step * 0.5 - 256, 256);
    ctx.lineTo(x - 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle industrial wear line
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fillRect(0, 248, 256, 8);
  return finalizeTexture(c, { repeatX, repeatY });
}

export function makeDiamondPlateTexture({
  base = "#555d66",
  highlight = "#7d8792",
  shadow = "#383e45",
  repeatX = 3,
  repeatY = 3,
} = {}) {
  const c = makeCanvas(256, 256);
  if (!c) return null;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const cell = 32;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const alt = ((x / cell + y / cell) & 1) === 0;
      ctx.save();
      ctx.translate(x + cell * 0.5, y + cell * 0.5);
      ctx.rotate(alt ? Math.PI * 0.25 : -Math.PI * 0.25);
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.ellipse(1.5, 1.5, 9, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = highlight;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  return finalizeTexture(c, { repeatX, repeatY });
}

export function makeLiveryDecalTexture({
  bg = "#f2f4f7",
  stripePrimary = "#e87818",
  stripeSecondary = "#222933",
  title = "MWX",
  subtitle = "UTILITY FLEET",
  unit = "01",
  fg = "#1a2028",
  lightText = false,
} = {}) {
  const c = makeCanvas(512, 256);
  if (!c) return null;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Diagonal modern fleet speed-bars
  ctx.fillStyle = stripeSecondary;
  ctx.fillRect(0, 178, 512, 78);

  ctx.fillStyle = stripePrimary;
  ctx.beginPath();
  ctx.moveTo(0, 142);
  ctx.lineTo(395, 142);
  ctx.lineTo(355, 194);
  ctx.lineTo(0, 194);
  ctx.closePath();
  ctx.fill();

  // Slanted accent ticks
  for (let i = 0; i < 3; i++) {
    const ox = 408 + i * 28;
    ctx.beginPath();
    ctx.moveTo(ox, 142);
    ctx.lineTo(ox + 16, 142);
    ctx.lineTo(ox - 24, 194);
    ctx.lineTo(ox - 40, 194);
    ctx.closePath();
    ctx.fill();
  }

  // Geometric original emblem (hex nut / gear chevron)
  ctx.save();
  ctx.translate(64, 78);
  ctx.fillStyle = stripePrimary;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const r = 36;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = stripeSecondary;
  ctx.beginPath();
  ctx.moveTo(-16, 14);
  ctx.lineTo(-16, -16);
  ctx.lineTo(-4, -16);
  ctx.lineTo(0, -4);
  ctx.lineTo(4, -16);
  ctx.lineTo(16, -16);
  ctx.lineTo(16, 14);
  ctx.lineTo(7, 14);
  ctx.lineTo(7, -2);
  ctx.lineTo(0, 10);
  ctx.lineTo(-7, -2);
  ctx.lineTo(-7, 14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Brand title
  ctx.fillStyle = lightText ? "#f4f6f9" : fg;
  ctx.font = "900 58px sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 118, 72);

  // Subtitle
  ctx.fillStyle = lightText ? "#d0d8e2" : "#444e5c";
  ctx.font = "700 22px sans-serif";
  ctx.fillText(subtitle, 120, 116);

  // Unit badge on lower dark band
  ctx.fillStyle = "#f4f6f9";
  ctx.font = "800 32px monospace";
  ctx.fillText(`UNIT ${unit}`, 26, 224);

  // High-vis reflective ticks
  ctx.fillStyle = "#f4b635";
  ctx.fillRect(360, 214, 126, 14);

  const tex = finalizeTexture(c, { repeatX: 1, repeatY: 1 });
  if (tex) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  return tex;
}

export function makeControlPanelTexture() {
  const c = makeCanvas(256, 192);
  if (!c) return null;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#20262e";
  ctx.fillRect(0, 0, 256, 192);

  // Header accent stripe
  ctx.fillStyle = "#e69a18";
  ctx.fillRect(8, 8, 240, 22);
  ctx.fillStyle = "#181c22";
  ctx.font = "800 13px sans-serif";
  ctx.fillText("MWX CONTROL DECK", 16, 23);

  // Indicator LEDs
  const leds = ["#38d864", "#38d864", "#f0b820", "#4aa8f0"];
  for (let i = 0; i < leds.length; i++) {
    ctx.fillStyle = leds[i];
    ctx.beginPath();
    ctx.arc(28 + i * 24, 54, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Digital charge / hour bar display
  ctx.fillStyle = "#111a16";
  ctx.fillRect(140, 42, 98, 28);
  ctx.fillStyle = "#42e880";
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(146 + i * 14, 48, 10, 16);
  }

  // Toggle switch icons & dial markings
  ctx.strokeStyle = "#8a96a6";
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.strokeRect(18 + i * 44, 88, 34, 44);
    ctx.fillStyle = "#c8d0da";
    ctx.fillRect(28 + i * 44, 104, 14, 12);
  }

  // E-stop yellow surround collar
  ctx.fillStyle = "#f2c21a";
  ctx.beginPath();
  ctx.arc(204, 134, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c92020";
  ctx.beginPath();
  ctx.arc(204, 134, 20, 0, Math.PI * 2);
  ctx.fill();

  // Abstract decal block border
  ctx.strokeStyle = "#5a6675";
  ctx.strokeRect(16, 148, 136, 28);
  ctx.fillStyle = "#9aa6b4";
  ctx.fillRect(24, 156, 86, 4);
  ctx.fillRect(24, 166, 62, 4);

  const tex = finalizeTexture(c);
  if (tex) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  return tex;
}

export function makeLicensePlateTexture(code = "MWX-401") {
  const c = makeCanvas(256, 128);
  if (!c) return null;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#f2f3ee";
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = "#163d42";
  ctx.fillRect(0, 0, 256, 28);
  ctx.strokeStyle = "#222a33";
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 116);
  ctx.fillStyle = "#f2f3ee";
  ctx.font = "700 16px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SERVICE", 128, 20);
  ctx.fillStyle = "#1a2433";
  ctx.font = "900 46px monospace";
  ctx.fillText(code, 128, 88);
  const tex = finalizeTexture(c);
  if (tex) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  return tex;
}

export function makeLouversTexture({ bg = "#2a323b", slot = "#101418", repeatX = 1, repeatY = 1 } = {}) {
  const c = makeCanvas(128, 128);
  if (!c) return null;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 10; y < 120; y += 16) {
    ctx.fillStyle = slot;
    ctx.fillRect(10, y, 108, 7);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(10, y + 7, 108, 2);
  }
  return finalizeTexture(c, { repeatX, repeatY });
}

// ---------------------------------------------------------------------------
// Shared PBR Material Palette
// ---------------------------------------------------------------------------

export function createPalette(overrides = {}) {
  const hazardTex = makeHazardTexture();
  const deckTex = makeDiamondPlateTexture();
  const panelTex = makeControlPanelTexture();
  const louverTex = makeLouversTexture();

  const std = (color, roughness = 0.55, metalness = 0.15, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  return {
    whitePaint: std(0xf0f2f5, 0.34, 0.14),
    amberOrange: std(0xe87a14, 0.36, 0.14),
    safetyYellow: std(0xeeb418, 0.38, 0.14),
    utilityTeal: std(0x16687a, 0.36, 0.18),
    darkSlate: std(0x252b33, 0.58, 0.35),
    chassisSteel: std(0x2d343d, 0.62, 0.45),
    gunmetal: std(0x434c57, 0.48, 0.55),
    galvanized: std(0x9ea7b0, 0.44, 0.68),
    aluminum: std(0xc8cfd6, 0.32, 0.78),
    chrome: std(0xe4e9ee, 0.12, 0.94),
    zincPin: std(0xd8b24c, 0.34, 0.78),
    brass: std(0xc29838, 0.36, 0.8),
    rubberDark: std(0x1c1f23, 0.88, 0.04),
    rubberTread: std(0x15181b, 0.92, 0.03),
    nonMarkingTire: std(0xb9bec4, 0.82, 0.04),
    nonMarkingTread: std(0xa4aab2, 0.86, 0.04),
    bedLiner: std(0x1e2226, 0.92, 0.08),
    fiberglass: std(0xf4f5f2, 0.28, 0.05),
    interiorDark: std(0x262a30, 0.84, 0.05),
    seatFabric: std(0x3a404a, 0.9, 0.02),
    hoseBlack: std(0x171a1e, 0.78, 0.08),
    safetyRed: std(0xc82626, 0.38, 0.18),
    woodCrate: std(0xb8905a, 0.84, 0.03),
    conduitGray: std(0x7c858e, 0.46, 0.22),
    glass: new THREE.MeshStandardMaterial({
      color: 0x1a2a36,
      roughness: 0.1,
      metalness: 0.65,
      transparent: true,
      opacity: 0.74,
    }),
    mirror: std(0xd8e2ec, 0.06, 0.96),
    headlight: std(0xf5f8ff, 0.12, 0.2, { emissive: 0xdce8ff, emissiveIntensity: 0.55 }),
    drl: std(0xffffff, 0.15, 0.1, { emissive: 0xeef5ff, emissiveIntensity: 0.85 }),
    taillight: std(0xbb1818, 0.22, 0.15, { emissive: 0x991010, emissiveIntensity: 0.5 }),
    amberLens: std(0xf29412, 0.2, 0.15, { emissive: 0xd97a08, emissiveIntensity: 0.65 }),
    reverseLens: std(0xeef2f6, 0.2, 0.15, { emissive: 0x9aa4b0, emissiveIntensity: 0.25 }),
    hazard: new THREE.MeshStandardMaterial({
      color: hazardTex ? 0xffffff : 0xeeb418,
      map: hazardTex || null,
      roughness: 0.48,
      metalness: 0.14,
    }),
    diamondPlate: new THREE.MeshStandardMaterial({
      color: deckTex ? 0xffffff : 0x5d6670,
      map: deckTex || null,
      roughness: 0.52,
      metalness: 0.58,
    }),
    controlPanel: new THREE.MeshStandardMaterial({
      color: panelTex ? 0xffffff : 0x262e38,
      map: panelTex || null,
      roughness: 0.42,
      metalness: 0.18,
    }),
    louvers: new THREE.MeshStandardMaterial({
      color: louverTex ? 0xffffff : 0x222830,
      map: louverTex || null,
      roughness: 0.64,
      metalness: 0.35,
    }),
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// Mesh & Geometry Helpers
// ---------------------------------------------------------------------------

export function addMesh(parent, geometry, material, {
  pos = null,
  rot = null,
  scale = null,
  castShadow = true,
  receiveShadow = true,
  name = "",
} = {}) {
  const m = new THREE.Mesh(geometry, material);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  if (name) m.name = name;
  if (parent) parent.add(m);
  return m;
}

export function addBox(parent, w, h, d, material, opts = {}) {
  return addMesh(parent, new THREE.BoxGeometry(w, h, d), material, opts);
}

/**
 * Add a cylinder oriented along axis 'x', 'y', or 'z'.
 */
export function addCyl(parent, rTop, rBot, len, segs, material, opts = {}) {
  const g = new THREE.CylinderGeometry(rTop, rBot, len, segs);
  const axis = opts.axis || "y";
  if (axis === "z") g.rotateX(Math.PI * 0.5);
  else if (axis === "x") g.rotateZ(-Math.PI * 0.5);
  return addMesh(parent, g, material, opts);
}

/**
 * Create an extruded 2D XY profile centered in Z (`depth` wide along Z).
 */
export function createExtrudedProfile(points, depth, {
  bevelSize = 0.015,
  bevelThickness = 0.015,
  bevelSegments = 2,
} = {}) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 6,
  });
  geom.translate(0, 0, -depth * 0.5);
  geom.computeVertexNormals();
  return geom;
}

// ---------------------------------------------------------------------------
// Detailed Wheel & Tire Builder (spin axis = local +Z)
// ---------------------------------------------------------------------------

/**
 * Builds a centered wheel spin Group with local Z as spin axis.
 * Includes beveled tire carcass, 3D radial tread lugs, recessed rim, lug nuts,
 * hub cap / planetary drive hub, and optional dual rear configuration.
 */
export function createWheelAssembly(palette, {
  radius = 0.41,
  width = 0.28,
  rimRadius = radius * 0.56,
  treadCount = 22,
  lugCount = 6,
  tireMat = palette.rubberDark,
  treadMat = palette.rubberTread,
  rimMat = palette.aluminum,
  hubMat = palette.darkSlate,
  dual = false,
  dualGap = 0.06,
  sideSign = 1, // +1 for right side (+Z outer face), -1 for left side (-Z outer face)
  treadStyle = "lug", // "lug" | "rib" | "chevron"
  name = "wheel",
} = {}) {
  const wheelGroup = new THREE.Group();
  wheelGroup.name = name;

  const offsets = dual ? [-(width + dualGap) * 0.5, (width + dualGap) * 0.5] : [0];

  // Shared geometries inside this wheel
  const tireCoreR = radius - (treadStyle === "rib" ? 0.008 : 0.022);
  const bevel = Math.min(width * 0.16, 0.04);

  // Lathe profile for tire carcass (revolved around Y, then rotated to align with Z)
  const pts = [
    new THREE.Vector2(rimRadius * 0.96, -width * 0.44),
    new THREE.Vector2(rimRadius * 1.04, -width * 0.48),
    new THREE.Vector2(tireCoreR * 0.96, -width * 0.5),
    new THREE.Vector2(tireCoreR, -width * 0.5 + bevel),
    new THREE.Vector2(tireCoreR, width * 0.5 - bevel),
    new THREE.Vector2(tireCoreR * 0.96, width * 0.5),
    new THREE.Vector2(rimRadius * 1.04, width * 0.48),
    new THREE.Vector2(rimRadius * 0.96, width * 0.44),
  ];
  const tireGeom = new THREE.LatheGeometry(pts, 24);
  tireGeom.rotateX(Math.PI * 0.5);

  const rimDrumGeom = new THREE.CylinderGeometry(rimRadius, rimRadius, width * 0.78, 18);
  rimDrumGeom.rotateX(Math.PI * 0.5);

  const rimLipGeom = new THREE.TorusGeometry(rimRadius * 0.97, Math.min(0.022, rimRadius * 0.09), 8, 20);

  const treadDepth = treadStyle === "chevron" ? 0.026 : treadStyle === "lug" ? 0.018 : 0.008;
  const treadW = treadStyle === "chevron" ? width * 0.42 : width * 0.78;
  const treadArc = (2 * Math.PI * radius) / treadCount;
  const treadLen = treadArc * (treadStyle === "chevron" ? 0.46 : 0.56);
  const treadBlockGeom = new THREE.BoxGeometry(treadLen, treadDepth * 2, treadW, treadStyle === "lug" ? 2 : 1);
  if (treadStyle === "lug") {
    // Keep the high corners on the tyre circle. A flat lug only touches
    // at its midpoint when upright and clips the road as the wheel spins.
    const pos = treadBlockGeom.attributes.position;
    const outer = tireCoreR + treadDepth * 1.32;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      if (pos.getY(i) > 0) pos.setY(i, treadDepth + Math.sqrt(outer * outer - x * x) - outer);
    }
    treadBlockGeom.computeVertexNormals();
  }

  const lugGeom = new THREE.CylinderGeometry(
    Math.max(0.011, rimRadius * 0.065),
    Math.max(0.011, rimRadius * 0.065),
    0.028,
    6
  );
  lugGeom.rotateX(Math.PI * 0.5);

  const spokeCount = Math.max(5, lugCount);
  const spokeLen = rimRadius * 0.62;
  const spokeGeom = new THREE.BoxGeometry(spokeLen, rimRadius * 0.14, 0.024);

  for (let ti = 0; ti < offsets.length; ti++) {
    const zOff = offsets[ti];
    const sub = new THREE.Group();
    sub.position.z = zOff;
    wheelGroup.add(sub);

    addMesh(sub, tireGeom, tireMat);
    addMesh(sub, rimDrumGeom, rimMat);

    // Outer and inner rim lip rings
    const lipOut = addMesh(sub, rimLipGeom, rimMat, { pos: [0, 0, width * 0.36], castShadow: false });
    const lipIn = addMesh(sub, rimLipGeom, rimMat, { pos: [0, 0, -width * 0.36], castShadow: false });
    void lipOut;
    void lipIn;

    // 3D tread lugs around circumference
    if (treadStyle === "rib") {
      // Smooth non-marking slab tire with circumferential grip grooves & fine shoulder notches
      for (let r = -1; r <= 1; r++) {
        const rib = new THREE.CylinderGeometry(radius, radius, width * 0.24, 24);
        rib.rotateX(Math.PI * 0.5);
        addMesh(sub, rib, treadMat, { pos: [0, 0, r * width * 0.28], castShadow: false });
      }
      for (let i = 0; i < treadCount; i++) {
        const a = (i / treadCount) * Math.PI * 2;
        const m = new THREE.Mesh(treadBlockGeom, treadMat);
        m.position.set(Math.cos(a) * (tireCoreR + 0.002), Math.sin(a) * (tireCoreR + 0.002), 0);
        m.rotation.z = a - Math.PI * 0.5;
        m.castShadow = false;
        m.receiveShadow = true;
        sub.add(m);
      }
    } else if (treadStyle === "chevron") {
      // Aggressive rough-terrain alternating V-chevron bar lugs
      for (let i = 0; i < treadCount; i++) {
        const a = (i / treadCount) * Math.PI * 2;
        const leftRight = i % 2 === 0 ? 1 : -1;
        const m = new THREE.Mesh(treadBlockGeom, treadMat);
        const rMid = tireCoreR + treadDepth * 0.35;
        m.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, leftRight * width * 0.2);
        m.rotation.order = "ZYX";
        m.rotation.z = a - Math.PI * 0.5;
        m.rotation.y = leftRight * 0.34;
        m.castShadow = false;
        m.receiveShadow = true;
        sub.add(m);
      }
    } else {
      // Modern all-terrain / commercial tread blocks
      for (let i = 0; i < treadCount; i++) {
        const a = (i / treadCount) * Math.PI * 2;
        const rMid = tireCoreR + treadDepth * 0.32;
        const stagger = (i % 2 === 0 ? 1 : -1) * width * 0.06;
        const m = new THREE.Mesh(treadBlockGeom, treadMat);
        m.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, stagger);
        m.rotation.z = a - Math.PI * 0.5;
        m.castShadow = false;
        m.receiveShadow = true;
        sub.add(m);
      }
    }

    // Only add detailed wheel face, spokes, hub & lugs on outward-facing wheel (or single wheel)
    const isOuterWheel = !dual || (sideSign > 0 ? ti === 1 : ti === 0);
    if (isOuterWheel) {
      const faceZ = sideSign * (width * 0.34);
      // Recessed dish face plate
      addCyl(sub, rimRadius * 0.86, rimRadius * 0.86, 0.03, 18, rimMat, {
        axis: "z",
        pos: [0, 0, faceZ * 0.72],
        castShadow: false,
      });

      // Decorative rim spokes / vent ribs
      for (let s = 0; s < spokeCount; s++) {
        const a = (s / spokeCount) * Math.PI * 2;
        addMesh(sub, spokeGeom, hubMat, {
          pos: [Math.cos(a) * rimRadius * 0.45, Math.sin(a) * rimRadius * 0.45, faceZ * 1.14],
          rot: [0, 0, a],
          castShadow: false,
        });
      }

      // Center hub / planetary drive cap
      addCyl(sub, rimRadius * 0.34, rimRadius * 0.38, 0.085, 14, hubMat, {
        axis: "z",
        pos: [0, 0, faceZ * 0.94],
        castShadow: false,
      });
      addCyl(sub, rimRadius * 0.2, rimRadius * 0.22, 0.04, 12, palette.chrome, {
        axis: "z",
        pos: [0, 0, faceZ + sideSign * 0.038],
        castShadow: false,
      });

      // Hex lug nuts
      const lugRingR = rimRadius * 0.54;
      for (let l = 0; l < lugCount; l++) {
        const a = (l / lugCount) * Math.PI * 2;
        addMesh(sub, lugGeom, palette.chrome, {
          pos: [Math.cos(a) * lugRingR, Math.sin(a) * lugRingR, faceZ * 1.31],
          castShadow: false,
        });
      }
    }
  }

  // Dual wheel spacer drum between inner & outer tire
  if (dual) {
    addCyl(wheelGroup, rimRadius * 0.76, rimRadius * 0.76, dualGap + 0.08, 16, palette.darkSlate, {
      axis: "z",
      castShadow: false,
    });
  }

  return wheelGroup;
}

// ---------------------------------------------------------------------------
// Pin Joint & Hydraulic Cylinder Builders (Allocation-free update)
// ---------------------------------------------------------------------------

export function createPinJoint(parent, {
  pos = [0, 0, 0],
  radius = 0.032,
  length = 0.24,
  pinMat,
  capMat,
  axis = "z",
} = {}) {
  const g = new THREE.Group();
  g.position.set(pos[0], pos[1], pos[2]);
  addCyl(g, radius, radius, length, 12, pinMat, { axis, castShadow: false });
  const endOff = length * 0.5 + 0.008;
  const p1 = axis === "z" ? [0, 0, endOff] : axis === "x" ? [endOff, 0, 0] : [0, endOff, 0];
  const p2 = axis === "z" ? [0, 0, -endOff] : axis === "x" ? [-endOff, 0, 0] : [0, -endOff, 0];
  addCyl(g, radius * 1.28, radius * 1.28, 0.016, 6, capMat || pinMat, { axis, pos: p1, castShadow: false });
  addCyl(g, radius * 1.28, radius * 1.28, 0.016, 6, capMat || pinMat, { axis, pos: p2, castShadow: false });
  if (parent) parent.add(g);
  return g;
}

/**
 * Two-piece telescoping hydraulic cylinder (barrel + chrome piston rod).
 * Both `pBase` and `pRod` passed to `update(pBase, pRod)` must be in the
 * coordinate frame of `group.parent`. Zero per-call allocations!
 */
export function createHydraulicCylinder(palette, {
  barrelRadius = 0.055,
  rodRadius = 0.03,
  barrelLength = 0.85,
  rodLength = 0.8,
  clevisWidth = 0.08,
  barrelMat = palette.darkSlate,
  rodMat = palette.chrome,
  clevisMat = palette.gunmetal,
  pinMat = palette.zincPin,
  name = "hydraulicCylinder",
} = {}) {
  const group = new THREE.Group();
  group.name = name;

  // Barrel group: origin at base pin, barrel extends along +X
  const barrel = new THREE.Group();
  group.add(barrel);

  // Base clevis eye & pin
  addCyl(barrel, barrelRadius * 0.85, barrelRadius * 0.85, clevisWidth, 12, clevisMat, {
    axis: "z",
    castShadow: false,
  });
  addCyl(barrel, barrelRadius * 0.42, barrelRadius * 0.42, clevisWidth + 0.03, 10, pinMat, {
    axis: "z",
    castShadow: false,
  });
  // Barrel end cap + main cylinder tube + gland nut
  const startOff = barrelRadius * 0.7;
  addCyl(barrel, barrelRadius, barrelRadius, barrelLength - startOff, 14, barrelMat, {
    axis: "x",
    pos: [startOff + (barrelLength - startOff) * 0.5, 0, 0],
  });
  addCyl(barrel, barrelRadius * 1.15, barrelRadius * 1.15, 0.055, 14, clevisMat, {
    axis: "x",
    pos: [barrelLength - 0.02, 0, 0],
    castShadow: false,
  });
  // Hydraulic fluid ports & steel hardline along barrel
  addBox(barrel, 0.055, 0.045, 0.045, palette.brass, {
    pos: [startOff + 0.07, barrelRadius + 0.015, 0],
    castShadow: false,
  });
  addBox(barrel, 0.055, 0.045, 0.045, palette.brass, {
    pos: [barrelLength - 0.09, barrelRadius + 0.015, 0],
    castShadow: false,
  });
  addCyl(barrel, 0.009, 0.009, Math.max(0.1, barrelLength - startOff - 0.16), 8, palette.gunmetal, {
    axis: "x",
    pos: [startOff + 0.07 + (barrelLength - startOff - 0.16) * 0.5, barrelRadius + 0.028, 0],
    castShadow: false,
  });

  // Rod group: origin at rod-end clevis pin, chrome piston shaft extends along -X into barrel
  const rod = new THREE.Group();
  group.add(rod);

  addCyl(rod, rodRadius * 1.45, rodRadius * 1.45, clevisWidth, 12, clevisMat, {
    axis: "z",
    castShadow: false,
  });
  addCyl(rod, rodRadius * 0.72, rodRadius * 0.72, clevisWidth + 0.03, 10, pinMat, {
    axis: "z",
    castShadow: false,
  });
  const rodStart = rodRadius * 1.1;
  addCyl(rod, rodRadius, rodRadius, rodLength - rodStart, 12, rodMat, {
    axis: "x",
    pos: [-(rodStart + (rodLength - rodStart) * 0.5), 0, 0],
  });

  // Scratch objects (zero GC allocations during update)
  const dir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const quat = new THREE.Quaternion();

  function update(pBase, pRod) {
    barrel.position.copy(pBase);
    rod.position.copy(pRod);
    dir.subVectors(pRod, pBase);
    const len = dir.length();
    if (len > 1e-5) {
      dir.multiplyScalar(1 / len);
      // Fast planar XY path when Z difference is tiny; general 3D quaternion otherwise
      if (Math.abs(dir.z) < 1e-5) {
        const angle = Math.atan2(dir.y, dir.x);
        barrel.rotation.set(0, 0, angle);
        rod.rotation.set(0, 0, angle);
      } else {
        quat.setFromUnitVectors(xAxis, dir);
        barrel.quaternion.copy(quat);
        rod.quaternion.copy(quat);
      }
    }
  }

  return { group, barrel, rod, update };
}

// ---------------------------------------------------------------------------
// Industrial Detail Sub-Assemblies (Beacons, Lightbars, Mirrors, Guardrails)
// ---------------------------------------------------------------------------

export function createBeaconLight(palette, { scale = 1 } = {}) {
  const g = new THREE.Group();
  addCyl(g, 0.068 * scale, 0.075 * scale, 0.042 * scale, 12, palette.darkSlate, {
    pos: [0, 0.021 * scale, 0],
    castShadow: false,
  });
  addCyl(g, 0.056 * scale, 0.064 * scale, 0.095 * scale, 12, palette.amberLens, {
    pos: [0, 0.088 * scale, 0],
    castShadow: false,
  });
  addMesh(g, new THREE.SphereGeometry(0.056 * scale, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), palette.amberLens, {
    pos: [0, 0.135 * scale, 0],
    castShadow: false,
  });
  // Protective wire guard ring
  addCyl(g, 0.072 * scale, 0.072 * scale, 0.008 * scale, 12, palette.darkSlate, {
    pos: [0, 0.12 * scale, 0],
    castShadow: false,
  });
  return g;
}

export function createRoofLightbar(palette, { width = 1.15 } = {}) {
  const g = new THREE.Group();
  // Mounting feet
  for (const s of [-1, 1]) {
    addBox(g, 0.14, 0.055, 0.06, palette.darkSlate, {
      pos: [0, 0.027, s * (width * 0.36)],
      castShadow: false,
    });
  }
  // Base aluminum extrusion
  addBox(g, 0.22, 0.032, width, palette.darkSlate, { pos: [0, 0.062, 0], castShadow: false });
  // Amber LED lens bar with center dark controller bridge
  addBox(g, 0.2, 0.062, width * 0.38, palette.amberLens, {
    pos: [0, 0.105, -width * 0.29],
    castShadow: false,
  });
  addBox(g, 0.2, 0.062, width * 0.38, palette.amberLens, {
    pos: [0, 0.105, width * 0.29],
    castShadow: false,
  });
  addBox(g, 0.21, 0.066, width * 0.2, palette.whitePaint, {
    pos: [0, 0.105, 0],
    castShadow: false,
  });
  // Top cap
  addBox(g, 0.18, 0.016, width * 0.96, palette.darkSlate, { pos: [0, 0.142, 0], castShadow: false });
  return g;
}

export function createTowMirror(palette, { sideSign = 1, heavyDuty = false } = {}) {
  const g = new THREE.Group();
  const armLen = heavyDuty ? 0.28 : 0.22;
  const headH = heavyDuty ? 0.38 : 0.24;
  const headW = heavyDuty ? 0.18 : 0.16;

  // Door mounting bracket
  addBox(g, 0.12, 0.14, 0.04, palette.darkSlate, { pos: [0, 0, 0], castShadow: false });
  // Upper & lower support arms
  for (const yOff of [-0.055, 0.055]) {
    addCyl(g, 0.012, 0.012, armLen, 8, palette.darkSlate, {
      axis: "z",
      pos: [0, yOff, sideSign * armLen * 0.5],
      castShadow: false,
    });
  }
  // Mirror housing
  const hz = sideSign * (armLen + headW * 0.35);
  addBox(g, 0.075, headH, headW, palette.darkSlate, { pos: [0, 0.02, hz] });
  // Main reflective mirror glass facing aft (-X)
  addBox(g, 0.012, headH * 0.62, headW * 0.84, palette.mirror, {
    pos: [-0.036, 0.065, hz],
    castShadow: false,
  });
  // Lower convex blind-spot mirror
  addBox(g, 0.012, headH * 0.25, headW * 0.84, palette.mirror, {
    pos: [-0.036, -headH * 0.31, hz],
    castShadow: false,
  });
  // Side amber turn indicator strip on forward face (+X)
  addBox(g, 0.012, 0.03, headW * 0.72, palette.amberLens, {
    pos: [0.036, 0.02, hz],
    castShadow: false,
  });
  return g;
}

/**
 * Curved flexible hose / cable loop built from a TubeGeometry.
 */
export function addHoseCurve(parent, points, radius, material, tubularSegments = 16) {
  const vecs = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(vecs);
  const geom = new THREE.TubeGeometry(curve, tubularSegments, radius, 7, false);
  return addMesh(parent, geom, material, { castShadow: false, receiveShadow: true });
}

/**
 * Builds an industrial platform guardrail cage with top rail, mid rail,
 * vertical corner/mid stanchions, kick-plate toe-board, and an entry gate.
 * Origin is centered on the platform floor (`Y = 0`).
 */
export function createGuardrailCage(palette, {
  length = 1.6,
  width = 0.78,
  height = 1.1,
  kickHeight = 0.15,
  railRadius = 0.02,
  railMat = palette.amberOrange,
  topRailMat = null,
  kickMat = palette.darkSlate,
  gateSide = "-x", // "-x" | "+z" | "-z" | "none"
} = {}) {
  const g = new THREE.Group();
  const hx = length * 0.5;
  const hz = width * 0.5;
  const midH = height * 0.52;
  const tMat = topRailMat || railMat;

  const post = (x, z, h = height) =>
    addCyl(g, railRadius, railRadius, h, 8, railMat, { pos: [x, h * 0.5, z] });
  const barX = (y, z, len, cx = 0, mat = railMat) =>
    addCyl(g, railRadius, railRadius, len, 8, mat, { axis: "x", pos: [cx, y, z] });
  const barZ = (y, x, len, cz = 0, mat = railMat) =>
    addCyl(g, railRadius, railRadius, len, 8, mat, { axis: "z", pos: [x, y, cz] });

  // Four corner posts
  post(-hx, -hz);
  post(-hx, hz);
  post(hx, -hz);
  post(hx, hz);

  // Mid posts on long sides
  if (length > 1.25) {
    post(0, -hz);
    post(0, hz);
  }
  if (width > 1.25) {
    post(-hx, 0);
    post(hx, 0);
  }

  // Side rails along X (-Z and +Z sides)
  barX(height, -hz, length, 0, tMat);
  barX(midH, -hz, length, 0, railMat);
  addBox(g, length, kickHeight, 0.018, kickMat, { pos: [0, kickHeight * 0.5, -hz] });

  if (gateSide === "+z") {
    // Gate opening in center of +Z side
    const sideSeg = Math.max(0.18, (length - 0.62) * 0.5);
    for (const s of [-1, 1]) {
      barX(height, hz, sideSeg, s * (hx - sideSeg * 0.5), tMat);
      barX(midH, hz, sideSeg, s * (hx - sideSeg * 0.5), railMat);
      addBox(g, sideSeg, kickHeight, 0.018, kickMat, {
        pos: [s * (hx - sideSeg * 0.5), kickHeight * 0.5, hz],
      });
      post(s * (hx - sideSeg), hz);
    }
    // Sliding / hinged gate bar
    barX(height - 0.06, hz - 0.025, length - sideSeg * 2 + 0.04, 0, palette.safetyYellow);
    barX(midH, hz - 0.025, length - sideSeg * 2 + 0.04, 0, palette.safetyYellow);
  } else {
    barX(height, hz, length, 0, tMat);
    barX(midH, hz, length, 0, railMat);
    addBox(g, length, kickHeight, 0.018, kickMat, { pos: [0, kickHeight * 0.5, hz] });
  }

  // Front rail (+X)
  barZ(height, hx, width, 0, tMat);
  barZ(midH, hx, width, 0, railMat);
  addBox(g, 0.018, kickHeight, width, kickMat, { pos: [hx, kickHeight * 0.5, 0] });

  // Rear rail (-X) with optional self-closing spring gate
  if (gateSide === "-x") {
    const gateW = width - 0.14;
    // Gate frame inset slightly on hinges
    addCyl(g, railRadius * 0.9, railRadius * 0.9, height - 0.14, 8, palette.safetyYellow, {
      pos: [-hx, height * 0.52, -gateW * 0.5],
    });
    addCyl(g, railRadius * 0.9, railRadius * 0.9, height - 0.14, 8, palette.safetyYellow, {
      pos: [-hx, height * 0.52, gateW * 0.5],
    });
    barZ(height - 0.04, -hx, gateW, 0, palette.safetyYellow);
    barZ(midH, -hx, gateW, 0, palette.safetyYellow);
    barZ(kickHeight + 0.06, -hx, gateW, 0, palette.safetyYellow);
    // Spring hinge barrels on left post
    for (const hy of [0.34, 0.84]) {
      addCyl(g, 0.024, 0.024, 0.08, 8, palette.gunmetal, {
        pos: [-hx - 0.01, hy, -hz + 0.03],
        castShadow: false,
      });
    }
    // Latch plate on right post
    addBox(g, 0.03, 0.09, 0.04, palette.darkSlate, {
      pos: [-hx, midH + 0.14, hz - 0.03],
      castShadow: false,
    });
  } else {
    barZ(height, -hx, width, 0, tMat);
    barZ(midH, -hx, width, 0, railMat);
    addBox(g, 0.018, kickHeight, width, kickMat, { pos: [-hx, kickHeight * 0.5, 0] });
  }

  return g;
}

/**
 * Builds an upper operator joystick control box for scissor & boom platforms.
 */
export function createUpperControlBox(palette) {
  const g = new THREE.Group();
  // Angled metal console housing
  addBox(g, 0.24, 0.14, 0.34, palette.darkSlate, { pos: [0, 0.07, 0] });
  // Faceplate with procedural controls texture
  addBox(g, 0.22, 0.014, 0.31, palette.controlPanel, {
    pos: [0, 0.142, 0],
    castShadow: false,
  });
  // Protective tubular bumper loop around joystick
  addCyl(g, 0.01, 0.01, 0.36, 8, palette.safetyYellow, {
    axis: "z",
    pos: [0.125, 0.19, 0],
    castShadow: false,
  });
  for (const s of [-1, 1]) {
    addCyl(g, 0.01, 0.01, 0.08, 8, palette.safetyYellow, {
      pos: [0.125, 0.15, s * 0.17],
      castShadow: false,
    });
  }
  // Proportional joystick boot & grip handle
  addCyl(g, 0.022, 0.036, 0.045, 10, palette.rubberDark, {
    pos: [0.02, 0.165, -0.05],
    castShadow: false,
  });
  addCyl(g, 0.014, 0.014, 0.09, 8, palette.darkSlate, {
    pos: [0.02, 0.225, -0.05],
    castShadow: false,
  });
  addBox(g, 0.036, 0.042, 0.034, palette.amberOrange, {
    pos: [0.02, 0.275, -0.05],
    castShadow: false,
  });
  // Red E-stop mushroom button
  addCyl(g, 0.026, 0.026, 0.018, 12, palette.safetyYellow, {
    pos: [-0.03, 0.154, 0.095],
    castShadow: false,
  });
  addCyl(g, 0.022, 0.016, 0.026, 12, palette.safetyRed, {
    pos: [-0.03, 0.172, 0.095],
    castShadow: false,
  });
  // Umbilical coiled wire exiting bottom
  addCyl(g, 0.012, 0.012, 0.16, 8, palette.hoseBlack, {
    pos: [-0.04, -0.08, 0],
    castShadow: false,
  });
  return g;
}
