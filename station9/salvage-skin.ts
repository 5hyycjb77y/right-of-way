import * as THREE from "three";

export interface SalvageSkin {
  readonly wallMaterial: THREE.MeshStandardMaterial;
  readonly columnMaterial: THREE.MeshStandardMaterial;
  readonly frontBeamMaterial: THREE.MeshStandardMaterial;
  readonly backBeamMaterial: THREE.MeshStandardMaterial;
  readonly roofMaterial: THREE.MeshStandardMaterial;
  readonly foundationMaterial: THREE.MeshStandardMaterial;
  readonly dustMaterial: THREE.MeshStandardMaterial;
  readonly gritMaterial: THREE.MeshStandardMaterial;
  readonly textures: readonly THREE.Texture[];
  readonly materials: readonly THREE.Material[];
  readonly metrics: {
    readonly textureCount: number;
    readonly totalTexels: number;
    readonly estimatedVramBytes: number;
    readonly canvasBacked: boolean;
  };
  dispose(): void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface TextureBuildResult {
  texture: THREE.Texture;
  width: number;
  height: number;
  canvasBacked: boolean;
}

function makeCanvasTexture(
  width: number,
  height: number,
  fallbackHex: number,
  painter: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeatX?: number; repeatY?: number; srgb?: boolean }
): TextureBuildResult {
  const srgb = opts?.srgb ?? true;
  if (typeof document !== "undefined" && typeof document.createElement === "function") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      painter(ctx, width, height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.wrapS = opts?.repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      texture.wrapT = opts?.repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      if (opts?.repeatX || opts?.repeatY) {
        texture.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
      }
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      return { texture, width, height, canvasBacked: true };
    }
  }

  // Deterministic headless fallback (Node tests without DOM)
  const r = (fallbackHex >> 16) & 0xff;
  const g = (fallbackHex >> 8) & 0xff;
  const b = fallbackHex & 0xff;
  const data = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, 4, 4, THREE.RGBAFormat);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  return { texture, width: 4, height: 4, canvasBacked: false };
}

function addGrimeSpeckle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  count: number,
  yMinFrac: number,
  yMaxFrac: number,
  alphaMax: number
): void {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = (yMinFrac + rand() * (yMaxFrac - yMinFrac)) * h;
    const rw = 1.5 + rand() * 8;
    const rh = 1 + rand() * 5;
    const dark = rand() > 0.35;
    ctx.fillStyle = dark
      ? `rgba(28, 25, 21, ${(rand() * alphaMax).toFixed(3)})`
      : `rgba(116, 68, 34, ${(rand() * alphaMax * 0.85).toFixed(3)})`;
    ctx.fillRect(x, y, rw, rh);
  }
}

/**
 * 4-bay sun-faded teal corrugated sheet steel back wall with spanning
 * painted reclaim-yard mark ("RECLAIM YARD 09 / ROW SALVAGE"),
 * top louver strip, panel seams, and grime around the feet.
 */
function buildWallAtlas(): TextureBuildResult {
  return makeCanvasTexture(1024, 512, 0x3f7c7e, (ctx, w, h) => {
    // Base sun-faded teal vertical gradient (sun-bleached upper, crisp mid, darker foot)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "#75aba9");
    grad.addColorStop(0.28, "#5d9999");
    grad.addColorStop(0.72, "#4a8789");
    grad.addColorStop(0.88, "#3c6c6e");
    grad.addColorStop(1.0, "#293938");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Corrugated vertical ribs across all 4 bays (high frequency for 35m & close-up read)
    const ribStep = 8;
    for (let x = 0; x < w; x += ribStep) {
      ctx.fillStyle = "rgba(235, 245, 240, 0.11)";
      ctx.fillRect(x, 0, 2, h);
      ctx.fillStyle = "rgba(15, 28, 30, 0.22)";
      ctx.fillRect(x + 4, 0, 3, h);
    }

    // Horizontal sheet overlap seams and rivet lines
    for (const seamY of [Math.round(h * 0.19), Math.round(h * 0.56), Math.round(h * 0.83)]) {
      ctx.fillStyle = "rgba(18, 30, 32, 0.42)";
      ctx.fillRect(0, seamY, w, 3);
      ctx.fillStyle = "rgba(218, 232, 226, 0.16)";
      ctx.fillRect(0, seamY + 3, w, 2);
      ctx.fillStyle = "rgba(35, 42, 42, 0.55)";
      for (let rx = 12; rx < w; rx += 32) {
        ctx.fillRect(rx, seamY - 4, 2, 2);
      }
    }

    // Subtle per-bay sheet weathering variation
    const bayTints = [
      "rgba(245, 235, 200, 0.04)",
      "rgba(20, 45, 48, 0.05)",
      "rgba(235, 245, 235, 0.03)",
      "rgba(60, 48, 32, 0.05)",
    ];
    for (let b = 0; b < 4; b++) {
      ctx.fillStyle = bayTints[b];
      ctx.fillRect(b * 256, 0, 256, h);
      // Bay divider joint shadow
      ctx.fillStyle = "rgba(18, 25, 26, 0.45)";
      ctx.fillRect(b * 256, 0, 3, h);
      ctx.fillRect((b + 1) * 256 - 3, 0, 3, h);
    }

    // Top industrial louver / clerestory vent band
    for (let b = 0; b < 4; b++) {
      const bx = b * 256 + 24;
      const bw = 208;
      ctx.fillStyle = "#24353a";
      ctx.fillRect(bx, 34, bw, 56);
      ctx.strokeStyle = "#8aa5a2";
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, 34, bw, 56);
      // Louver slats
      for (let sy = 42; sy < 86; sy += 9) {
        ctx.fillStyle = "#162226";
        ctx.fillRect(bx + 6, sy, bw - 12, 4);
        ctx.fillStyle = "rgba(180, 204, 200, 0.35)";
        ctx.fillRect(bx + 6, sy + 4, bw - 12, 2);
      }
    }

    // Big painted reclaim-yard stripe & stencil mural spanning bays 0..3
    // Amber-ochre band + dark charcoal backing bar for 35m legibility
    ctx.fillStyle = "rgba(32, 42, 45, 0.72)";
    ctx.fillRect(22, 168, w - 44, 152);
    ctx.fillStyle = "#e6a722";
    ctx.fillRect(22, 162, w - 44, 12);
    ctx.fillRect(22, 314, w - 44, 12);

    // Left reclaim-yard chevron/arrow emblem (Bay 0)
    ctx.save();
    ctx.translate(92, 244);
    ctx.strokeStyle = "#f2b82e";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0.3, Math.PI * 1.78);
    ctx.stroke();
    ctx.fillStyle = "#f2b82e";
    ctx.beginPath();
    ctx.moveTo(32, -38);
    ctx.lineTo(54, -22);
    ctx.lineTo(28, -10);
    ctx.closePath();
    ctx.fill();
    // Inner anvil / salvage hook glyph
    ctx.fillStyle = "#f2ebd4";
    ctx.fillRect(-18, -16, 36, 10);
    ctx.fillRect(-7, -6, 14, 26);
    ctx.fillRect(-20, 14, 40, 8);
    ctx.restore();

    // Right hazard chevron end-cap (Bay 3)
    ctx.save();
    ctx.beginPath();
    ctx.rect(w - 94, 174, 72, 140);
    ctx.clip();
    ctx.fillStyle = "#e6a722";
    ctx.fillRect(w - 94, 174, 72, 140);
    ctx.fillStyle = "#22292c";
    for (let d = -160; d < 240; d += 26) {
      ctx.beginPath();
      ctx.moveTo(w - 94 + d, 174);
      ctx.lineTo(w - 94 + d + 13, 174);
      ctx.lineTo(w - 94 + d - 50, 314);
      ctx.lineTo(w - 94 + d - 63, 314);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Each panel carries a complete word and its own material line.
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ["ROW", "RECLAIM", "YARD", "09"].forEach((word, i) => {
      const x = (i + .5) * w / 4;
      ctx.fillStyle = "#f4eed8";
      ctx.font = "900 62px Arial, Helvetica, sans-serif";
      ctx.fillText(word, x, 226, w * (i === 0 || i === 3 ? .094 : .186));
      ctx.fillStyle = "#f0b429";
      ctx.font = "800 27px Arial, Helvetica, sans-serif";
      ctx.fillText(["SALVAGE","STEEL","TIMBER","01–04"][i], x, 283, w * .093);
    });

    // Re-stamp faint corrugation grooves over the paint so the mural sits ON the steel ribs
    for (let x = 0; x < w; x += ribStep) {
      ctx.fillStyle = "rgba(18, 28, 30, 0.16)";
      ctx.fillRect(x + 4, 160, 2, 170);
    }

    // Rust drips from louver frames and upper seams
    const rand = mulberry32(4109);
    for (let i = 0; i < 65; i++) {
      const rx = rand() * w;
      const ry = 85 + rand() * 90;
      const len = 18 + rand() * 68;
      const rg = ctx.createLinearGradient(rx, ry, rx, ry + len);
      rg.addColorStop(0, "rgba(128, 66, 30, 0.34)");
      rg.addColorStop(1, "rgba(128, 66, 30, 0)");
      ctx.fillStyle = rg;
      ctx.fillRect(rx, ry, 2 + rand() * 3, len);
    }

    // Heavy grime and splash-back around the feet (bottom 24% of wall)
    const grime = ctx.createLinearGradient(0, h * 0.72, 0, h);
    grime.addColorStop(0, "rgba(32, 27, 22, 0)");
    grime.addColorStop(0.5, "rgba(32, 27, 22, 0.38)");
    grime.addColorStop(1, "rgba(22, 19, 16, 0.84)");
    ctx.fillStyle = grime;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    addGrimeSpeckle(ctx, w, h, 8821, 520, 0.74, 1.0, 0.42);
    addGrimeSpeckle(ctx, w, h, 8822, 140, 0.15, 0.74, 0.12);
  });
}

/**
 * Safety yellow structural steel column skin with lower black/yellow
 * hazard chevrons and baseplate grime/rust around the feet.
 */
function buildColumnSkin(): TextureBuildResult {
  return makeCanvasTexture(256, 512, 0xe8ac1e, (ctx, w, h) => {
    // Sun-warmed safety yellow base
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "#efc038");
    grad.addColorStop(0.45, "#e6a81c");
    grad.addColorStop(0.82, "#d19216");
    grad.addColorStop(1.0, "#684f22");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical steel flange shading
    ctx.fillStyle = "rgba(255, 245, 200, 0.14)";
    ctx.fillRect(0, 0, 26, h);
    ctx.fillRect(w - 26, 0, 26, h);
    ctx.fillStyle = "rgba(30, 22, 10, 0.14)";
    ctx.fillRect(w * 0.32, 0, w * 0.36, h);

    // Top gusset bolt collar band
    ctx.fillStyle = "#313b3e";
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = "#8a9899";
    for (let bx = 24; bx < w; bx += 42) {
      ctx.fillRect(bx, 12, 8, 8);
    }

    // Lower hazard chevron band (y = 75%..93% of column height -> ~0.4m..1.5m above ground)
    // Column face is 0.34m wide x 6.0m tall (~1:17.6 aspect), so draw wide, shallow-slope
    // diagonals in texture space so they read as crisp ~45° hazard chevrons on the 3D post.
    const bandTop = Math.round(h * 0.75);
    const bandH = Math.round(h * 0.18);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, bandTop, w, bandH);
    ctx.clip();
    ctx.fillStyle = "#efb420";
    ctx.fillRect(0, bandTop, w, bandH);
    ctx.fillStyle = "#1d2224";
    const stripePitch = 28;
    const stripeThick = 13;
    const slopeDy = 24; // across full width w=256 -> ~45 deg on 0.34m post face
    for (let y = bandTop - slopeDy; y < bandTop + bandH + slopeDy; y += stripePitch) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y - slopeDy);
      ctx.lineTo(w, y - slopeDy + stripeThick);
      ctx.lineTo(0, y + stripeThick);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = "#1d2224";
    ctx.fillRect(0, bandTop - 4, w, 4);
    ctx.fillRect(0, bandTop + bandH, w, 4);

    // Baseplate steel & heavy foot grime
    ctx.fillStyle = "#343736";
    ctx.fillRect(0, h - 32, w, 32);
    const footGrime = ctx.createLinearGradient(0, h * 0.82, 0, h);
    footGrime.addColorStop(0, "rgba(38, 28, 18, 0)");
    footGrime.addColorStop(0.6, "rgba(38, 28, 18, 0.45)");
    footGrime.addColorStop(1, "rgba(24, 18, 13, 0.88)");
    ctx.fillStyle = footGrime;
    ctx.fillRect(0, h * 0.82, w, h * 0.18);

    addGrimeSpeckle(ctx, w, h, 3102, 240, 0.75, 1.0, 0.42);
    addGrimeSpeckle(ctx, w, h, 3103, 95, 0.06, 0.75, 0.16);
  });
}

/**
 * 4-bay front eaves beam & numbered bay fascia atlas ("BAY 01" .. "BAY 04").
 * Each bay maps u in [i/4, (i+1)/4].
 */
function buildFrontBeamAtlas(): TextureBuildResult {
  return makeCanvasTexture(1024, 256, 0x2c3f46, (ctx, w, h) => {
    // Dark painted structural steel fascia
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#354b52");
    grad.addColorStop(0.5, "#283940");
    grad.addColorStop(1, "#1e2a30");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Safety yellow top and bottom fascia pinstripes
    ctx.fillStyle = "#e8ad22";
    ctx.fillRect(0, 8, w, 14);
    ctx.fillRect(0, h - 22, w, 14);

    for (let b = 0; b < 4; b++) {
      const x0 = b * 256;
      // End bolt plates
      ctx.fillStyle = "#1c262b";
      ctx.fillRect(x0, 0, 12, h);
      ctx.fillRect(x0 + 244, 0, 12, h);
      ctx.fillStyle = "#7a8d91";
      for (const ry of [44, 100, 156, 212]) {
        ctx.fillRect(x0 + 4, ry, 4, 6);
        ctx.fillRect(x0 + 248, ry, 4, 6);
      }

      // High-contrast numbered bay plaque compensated for ~6.5:1 fascia aspect
      // (4.74m wide x 0.72m tall) so "BAY 01..04" reads crisp and unstretched at 35 m.
      const px = x0 + 78;
      const py = 28;
      const pw = 100;
      const ph = 200;
      ctx.fillStyle = "#182125";
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = "#f0b429";
      ctx.lineWidth = 4;
      ctx.strokeRect(px, py, pw, ph);

      ctx.save();
      ctx.translate(x0 + 128, 128);
      ctx.scale(0.18, 1.0);
      ctx.fillStyle = "#f0b429";
      ctx.font = "800 56px Arial, Helvetica, sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText("BAY ", -18, 4);

      ctx.fillStyle = "#f7f2dc";
      ctx.font = "900 132px 'Arial Black', Impact, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`0${b + 1}`, -8, 6);
      ctx.restore();
    }

    addGrimeSpeckle(ctx, w, h, 5501, 180, 0, 1, 0.14);
  });
}

/**
 * Rear structural steel eaves beam skin.
 */
function buildBackBeamSkin(): TextureBuildResult {
  return makeCanvasTexture(256, 128, 0x35494f, (ctx, w, h) => {
    ctx.fillStyle = "#31454c";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#d99d1c";
    ctx.fillRect(0, 8, w, 10);
    ctx.fillRect(0, h - 18, w, 10);
    ctx.fillStyle = "rgba(15, 22, 25, 0.35)";
    ctx.fillRect(0, h * 0.42, w, h * 0.16);
    addGrimeSpeckle(ctx, w, h, 5509, 90, 0, 1, 0.16);
  });
}

/**
 * Pale standing-seam galvanized/sun-faded roof deck skin.
 */
function buildRoofSkin(): TextureBuildResult {
  return makeCanvasTexture(512, 512, 0x9aa9a6, (ctx, w, h) => {
    // Sun-faded galvanized steel base
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#97a6a3");
    grad.addColorStop(0.5, "#879796");
    grad.addColorStop(1, "#7b8c8b");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Pale standing seams running along Z (vertical in texture)
    const seamStep = 48;
    for (let x = 16; x < w; x += seamStep) {
      ctx.fillStyle = "rgba(44, 56, 58, 0.34)";
      ctx.fillRect(x - 3, 0, 3, h);
      ctx.fillStyle = "#e2e7df";
      ctx.fillRect(x, 0, 7, h);
      ctx.fillStyle = "rgba(255, 255, 252, 0.5)";
      ctx.fillRect(x + 1, 0, 2, h);
    }

    // Transverse lap seams & galvanized weather streaks
    for (const y of [128, 256, 384]) {
      ctx.fillStyle = "rgba(38, 48, 50, 0.25)";
      ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = "rgba(232, 238, 232, 0.28)";
      ctx.fillRect(0, y + 2, w, 2);
    }

    // Subtle edge gutter trim band
    ctx.fillStyle = "#566769";
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 18, w, 18);

    addGrimeSpeckle(ctx, w, h, 7711, 260, 0, 1, 0.14);
  });
}

/**
 * 4-bay weathered concrete foundation pad atlas with front hazard curb,
 * oil/rust stains around column feet, and painted bay numbers on apron.
 */
function buildFoundationAtlas(): TextureBuildResult {
  return makeCanvasTexture(1024, 512, 0x868880, (ctx, w, h) => {
    // Weathered concrete base
    ctx.fillStyle = "#8a8c84";
    ctx.fillRect(0, 0, w, h);

    // Concrete aggregate noise
    const rand = mulberry32(9904);
    for (let i = 0; i < 1600; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const v = Math.floor(110 + rand() * 50);
      ctx.fillStyle = `rgba(${v},${v},${v - 4},0.22)`;
      ctx.fillRect(x, y, 2 + rand() * 5, 2 + rand() * 5);
    }

    for (let b = 0; b < 4; b++) {
      const x0 = b * 256;
      // Expansion joint seams
      ctx.fillStyle = "rgba(34, 36, 34, 0.55)";
      ctx.fillRect(x0, 0, 3, h);
      ctx.fillRect(x0 + 253, 0, 3, h);
      ctx.fillRect(x0, Math.round(h * 0.5), 256, 2);

      // Dark oil/grime tracks from trucks pulling into bays
      ctx.fillStyle = "rgba(36, 34, 30, 0.18)";
      ctx.fillRect(x0 + 62, 60, 44, h - 110);
      ctx.fillRect(x0 + 150, 60, 44, h - 110);

      // Column foot rust & grease rings (4 corners inside bay)
      const feet: [number, number][] = [
        [x0 + 26, 36],
        [x0 + 230, 36],
        [x0 + 26, h - 54],
        [x0 + 230, h - 54],
      ];
      for (const [fx, fy] of feet) {
        const rg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 26);
        rg.addColorStop(0, "rgba(44, 30, 18, 0.65)");
        rg.addColorStop(0.55, "rgba(72, 46, 24, 0.30)");
        rg.addColorStop(1, "rgba(72, 46, 24, 0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(fx, fy, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      // Painted bay number stencil near front apron (south = bottom of texture)
      ctx.fillStyle = "rgba(238, 232, 206, 0.78)";
      ctx.font = "900 72px 'Arial Black', Impact, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`0${b + 1}`, x0 + 128, h - 108);

      // Front south edge safety-yellow & charcoal hazard curb strip
      const curbY = h - 30;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 + 3, curbY, 250, 30);
      ctx.clip();
      ctx.fillStyle = "#dba01d";
      ctx.fillRect(x0 + 3, curbY, 250, 30);
      ctx.fillStyle = "#25292b";
      for (let d = -32; d < 280; d += 32) {
        ctx.beginPath();
        ctx.moveTo(x0 + d, curbY);
        ctx.lineTo(x0 + d + 16, curbY);
        ctx.lineTo(x0 + d - 12, h);
        ctx.lineTo(x0 + d - 28, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  });
}

function applyBayAtlasInstancing(mat: THREE.MeshStandardMaterial, bayCount: number): void {
  const inv = (1 / bayCount).toFixed(6);
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aBayIndex;")
      .replace(
        "#include <uv_vertex>",
        `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv.x = vMapUv.x * ${inv} + aBayIndex * ${inv};\n#endif`
      );
  };
  mat.customProgramCacheKey = () => `salvage-bay-atlas-${bayCount}`;
}

export function createSalvageSkin(bayCount = 4): SalvageSkin {
  const wall = buildWallAtlas();
  const column = buildColumnSkin();
  const frontBeam = buildFrontBeamAtlas();
  const backBeam = buildBackBeamSkin();
  const roof = buildRoofSkin();
  const foundation = buildFoundationAtlas();

  const built = [wall, column, frontBeam, backBeam, roof, foundation];
  const textures = built.map((b) => b.texture);
  const totalTexels = built.reduce((acc, b) => acc + b.width * b.height, 0);
  // 4 bytes/texel RGBA + ~33% mipmap chain
  const estimatedVramBytes = Math.round(totalTexels * 4 * 1.333);

  const wallMaterial = new THREE.MeshStandardMaterial({
    map: wall.texture,
    roughness: 0.78,
    metalness: 0.24,
  });
  applyBayAtlasInstancing(wallMaterial, bayCount);

  const columnMaterial = new THREE.MeshStandardMaterial({
    map: column.texture,
    roughness: 0.58,
    metalness: 0.32,
  });
  const frontBeamMaterial = new THREE.MeshStandardMaterial({
    map: frontBeam.texture,
    roughness: 0.62,
    metalness: 0.30,
  });
  applyBayAtlasInstancing(frontBeamMaterial, bayCount);
  const backBeamMaterial = new THREE.MeshStandardMaterial({
    map: backBeam.texture,
    roughness: 0.68,
    metalness: 0.28,
  });
  const roofMaterial = new THREE.MeshStandardMaterial({
    map: roof.texture,
    roughness: 0.72,
    metalness: 0.28,
  });
  const foundationMaterial = new THREE.MeshStandardMaterial({
    map: foundation.texture,
    roughness: 0.94,
    metalness: 0.04,
  });
  const dustMaterial = new THREE.MeshStandardMaterial({
    color: 0xd9cbb0,
    roughness: 1.0,
    metalness: 0.0,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const gritMaterial = new THREE.MeshStandardMaterial({
    color: 0x6f6557,
    roughness: 0.9,
    metalness: 0.15,
  });

  const materials: THREE.Material[] = [
    wallMaterial,
    columnMaterial,
    frontBeamMaterial,
    backBeamMaterial,
    roofMaterial,
    foundationMaterial,
    dustMaterial,
    gritMaterial,
  ];

  let disposed = false;
  return {
    wallMaterial,
    columnMaterial,
    frontBeamMaterial,
    backBeamMaterial,
    roofMaterial,
    foundationMaterial,
    dustMaterial,
    gritMaterial,
    textures,
    materials,
    metrics: {
      textureCount: textures.length,
      totalTexels,
      estimatedVramBytes,
      canvasBacked: built.every((b) => b.canvasBacked),
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
