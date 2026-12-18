import * as THREE from "three";
import { CrewAvatar, type CrewKit } from "./avatar/runtime";
import {
  AGE_BANDS,
  BOOT_COLOURS,
  CHAIR_FRAMES,
  EYE_COLOURS,
  GARMENT_COLOURS,
  HAIR_COLOURS,
  HAT_COLOURS,
  HI_VIS_COLOURS,
  PATCH_COLOURS,
  RANGES,
  SKIN_TONES,
  chairFit,
  fitSpec,
  normalizeSpec,
  sanitizeTag,
  type AvatarSpec,
} from "./avatar/spec";

type SelectChoice = readonly [value: string, label: string];
type ChairFrame = keyof typeof CHAIR_FRAMES;

let closeActive: (() => void) | undefined;

const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const nice = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const pairs = (values: readonly string[]): SelectChoice[] => values.map((value) => [value, nice(value)] as const);
const keyed = <T extends Record<string, string>>(values: T): SelectChoice[] => Object.keys(values).map((value) => [value, nice(value)] as const);

function selectField(id: string, label: string, choices: readonly SelectChoice[], title?: string): string {
  return `<label class="locker-field" for="${esc(id)}"><span>${esc(label)}</span><select id="${esc(id)}"${title ? ` title="${esc(title)}"` : ""}>${choices.map(([value, text]) => `<option value="${esc(value)}">${esc(text)}</option>`).join("")}</select></label>`;
}

function rangeField(id: string, label: string, min: number, max: number, step: number, title: string, output: string, suffix = ""): string {
  return `<label class="locker-range" for="${esc(id)}" title="${esc(title)}"><span class="locker-range-head"><span>${esc(label)}</span><output id="${esc(output)}"></output></span><span class="locker-range-row"><input id="${esc(id)}" type="range" min="${min}" max="${max}" step="${step}"><span class="locker-unit">${esc(suffix)}</span></span></label>`;
}

function colourChoices<T extends Record<string, string>>(id: string, label: string, colours: T): string {
  return selectField(id, label, keyed(colours), "Cosmetic · game rule");
}

function markup(): string {
  const age = pairs(AGE_BANDS);
  const hairStyles = pairs(["shaved", "cropped", "short"]);
  const beards = pairs(["none", "stubble", "short"]);
  const garment = pairs(["vest", "coverall"]);
  const hiVis = keyed(HI_VIS_COLOURS);
  const hiVisClass = pairs(["1", "2", "3"]).map(([v]) => [v, `Class ${v}`] as const);
  const patchShapes = pairs(["circle", "shield", "hexagon", "diamond", "square"]);
  const emblems = pairs(["chevron", "star", "bolt", "wheel", "bar", "ring", "triangle", "wave"]);
  const frames = keyed(CHAIR_FRAMES);
  return `<dialog id="lockerRoom" class="locker-room" aria-labelledby="lockerTitle" aria-modal="true">
    <div class="locker-shell">
      <header class="locker-header">
        <div><div class="locker-kicker"><span class="locker-stripe"></span> MUTINYBIM <span class="locker-slash">/</span> CREW ROOM</div><h2 id="lockerTitle">The locker room</h2><p class="locker-subtitle">Make a crew member who feels like yours.</p></div>
        <button id="lockerCancel" class="locker-icon-button" type="button" aria-label="Close the locker room">×</button>
      </header>
      <div class="locker-layout">
        <aside class="locker-preview-column" aria-label="Avatar preview">
          <div class="locker-preview-card">
            <div class="locker-preview-top"><span class="locker-live-dot"></span><span>LIVE FITTING</span><span class="locker-preview-index">01 / 01</span></div>
            <div class="locker-stage">
              <canvas id="lockerPreview" width="720" height="760" tabindex="0" aria-label="Three dimensional avatar turntable. Drag to rotate; use the left and right arrow keys to turn."></canvas>
              <div id="lockerPreviewFallback" class="locker-preview-fallback" hidden>3D preview is unavailable in this browser. Your selections can still be saved.</div>
              <div class="locker-stage-corner locker-corner-top">SYNTHETIC CREW</div>
              <div class="locker-stage-corner locker-corner-bottom"><span>FIELD</span><b>08</b></div>
            </div>
            <div class="locker-preview-caption"><div><span class="locker-overline">CREW TAG</span><strong id="lockerTagPreview">CREW</strong></div><div class="locker-preview-id"><span class="locker-live-dot"></span> PREVIEW READY</div></div>
            <div class="locker-turntable-controls"><button type="button" id="lockerRotateLeft" aria-label="Rotate avatar left">←</button><span>DRAG TO ROTATE</span><button type="button" id="lockerRotateRight" aria-label="Rotate avatar right">→</button></div>
          </div>
          <div class="locker-mode-note"><span class="locker-mode-mark">i</span><p><strong>Appearance only.</strong> The lobby chooses body-true or ranked movement. This editor does not change match handling.</p></div>
          <div class="locker-privacy-note">Synthetic character · no photo, scan, or likeness. Your name tag is limited to a short made-up crew label.</div>
        </aside>
        <main class="locker-editor">
          <section class="locker-section" aria-labelledby="lockerBodyTitle">
            <div class="locker-section-heading"><span class="locker-section-number">01</span><div><h3 id="lockerBodyTitle">Body &amp; fit</h3><p>Shape the person in the suit. Build stays yours when you switch mobility.</p></div></div>
            <div class="locker-range-stack">
              ${rangeField("lockerStature", "Stature", RANGES.statureMm.min, RANGES.statureMm.max, RANGES.statureMm.step, "ANSUR II 1st–99th percentile, a military sample", "lockerStatureValue", "mm")}
              ${rangeField("lockerBuild", "Build", RANGES.build.min, RANGES.build.max, RANGES.build.step, "Game rule above +1. Values above +1 extrapolate past the MPFB maximum.", "lockerBuildValue")}
              <div class="locker-build-ticks"><span>−1 lean</span><span class="locker-mpfb-tick"><i></i> +1 · MPFB max</span><span>+4</span></div>
              <output id="lockerFit" class="locker-fit-label" aria-live="polite"></output>
              ${rangeField("lockerMuscle", "Muscle", RANGES.muscle.min, RANGES.muscle.max, RANGES.muscle.step, "MPFB muscle macro; not a sourced measurement.", "lockerMuscleValue")}
              ${rangeField("lockerProportions", "Proportions", RANGES.proportions.min, RANGES.proportions.max, RANGES.proportions.step, "MPFB proportions macro; not a sourced measurement.", "lockerProportionsValue")}
              ${rangeField("lockerForm", "Body form", RANGES.form.min, RANGES.form.max, RANGES.form.step, "A continuous body-form slider, not a label on the person.", "lockerFormValue")}
            </div>
            <div class="locker-control-grid locker-grid-2">
              ${selectField("lockerAge", "Age band", age)}
              ${selectField("lockerMobility", "Mobility", pairs(["walking", "manual-wheelchair"]))}
              <label id="lockerFrameField" class="locker-field" for="lockerChairFrame"><span>Chair frame</span><select id="lockerChairFrame" title="Cosmetic · game rule">${frames.map(([value, label]) => `<option value="${esc(value)}">${esc(label)}</option>`).join("")}</select></label>
            </div>
          </section>
          <section class="locker-section" aria-labelledby="lockerLookTitle">
            <div class="locker-section-heading"><span class="locker-section-number">02</span><div><h3 id="lockerLookTitle">Face &amp; hair</h3><p>All options are generic, synthetic appearance choices.</p></div></div>
            <fieldset class="locker-skin-field"><legend>Skin tone <span class="locker-legend-note">synthetic swatches</span></legend><div class="locker-skin-swatches" role="radiogroup" aria-label="Synthetic skin tone">
              ${SKIN_TONES.map((colour, i) => `<label class="locker-swatch" title="Synthetic tone ${i + 1}"><input type="radio" name="lockerSkin" value="${i}" aria-label="Synthetic skin tone ${i + 1}"><span style="--swatch:${colour}"></span><small>${String(i + 1).padStart(2, "0")}</small></label>`).join("")}
            </div></fieldset>
            <div class="locker-control-grid locker-grid-2">
              ${selectField("lockerEyes", "Eye colour", keyed(EYE_COLOURS))}
              ${selectField("lockerHairStyle", "Hair", hairStyles)}
              ${selectField("lockerHairColour", "Hair colour", keyed(HAIR_COLOURS))}
              ${selectField("lockerBeard", "Facial hair", beards)}
            </div>
          </section>
          <section class="locker-section" aria-labelledby="lockerPpeTitle" title="Cosmetic · game rule">
            <div class="locker-section-heading"><span class="locker-section-number">03</span><div><h3 id="lockerPpeTitle">Workwear &amp; patch</h3><p>Generic site PPE. Colour and markings are cosmetic · game rule.</p></div></div>
            <div class="locker-control-grid locker-grid-2">
              ${selectField("lockerGarment", "Garment", garment, "Cosmetic · game rule")}
              ${selectField("lockerHiVis", "Hi-vis colour", hiVis, "Cosmetic · game rule")}
              ${selectField("lockerHiVisClass", "Reflective banding", hiVisClass, "Cosmetic · game rule")}
              ${colourChoices("lockerShirt", "Shirt / coverall", GARMENT_COLOURS)}
              ${colourChoices("lockerTrousers", "Trousers", GARMENT_COLOURS)}
              ${colourChoices("lockerHat", "Hard hat", HAT_COLOURS)}
              ${colourChoices("lockerBoots", "Boots", BOOT_COLOURS)}
              ${selectField("lockerPatchShape", "Patch shape", patchShapes, "Cosmetic · game rule")}
              ${colourChoices("lockerPatchField", "Patch field", PATCH_COLOURS)}
              ${selectField("lockerPatchEmblem", "Patch emblem", emblems, "Cosmetic · game rule")}
              ${colourChoices("lockerPatchEmblemColour", "Emblem colour", PATCH_COLOURS)}
            </div>
            <div class="locker-check-row">
              <label><input id="lockerGlasses" type="checkbox" title="Cosmetic · game rule"><span>Safety glasses</span></label>
              <label><input id="lockerEarDefenders" type="checkbox" title="Cosmetic · game rule"><span>Ear defenders</span></label>
              <label><input id="lockerGloves" type="checkbox" title="Cosmetic · game rule"><span>Gloves</span></label>
            </div>
            <label class="locker-field locker-name-field" for="lockerName"><span>Name tag <small>MADE-UP LABEL · 12 CHARACTERS</small></span><input id="lockerName" type="text" maxlength="12" pattern="[A-Za-z0-9 .'-]{0,12}" autocomplete="off" autocapitalize="characters" spellcheck="false" title="Cosmetic · game rule. Use made-up letters, numbers, spaces, periods, apostrophes, or hyphens."></label>
          </section>
        </main>
      </div>
      <footer class="locker-footer"><p id="lockerStatus" role="status" aria-live="polite">Changes preview live. Save to keep this crew design.</p><div class="locker-actions"><button id="lockerCancelFooter" class="locker-button locker-secondary" type="button">Cancel</button><button id="lockerSave" class="locker-button locker-primary" type="button"><span>Save avatar</span><b>↗</b></button></div></footer>
    </div>
  </dialog>`;
}

/** Open the native avatar locker. onSave receives the chair-fitted, normalised spec; onClose runs after any close. */
export function openLocker(kit: CrewKit, initial: AvatarSpec, onSave: (spec: AvatarSpec) => void, onClose: () => void): void {
  closeActive?.();
  let draft = normalizeSpec(initial);
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
  const template = document.createElement("template");
  template.innerHTML = markup().trim();
  const host = template.content.firstElementChild;
  if (!(host instanceof HTMLDialogElement)) throw new Error("Locker markup must have a dialog root");
  const dialog: HTMLDialogElement = host;
  document.body.append(dialog);

  const $ = <T extends HTMLElement = HTMLElement>(id: string) => {
    const element = dialog.querySelector<T>(`#${id}`);
    if (!element) throw new Error(`Locker control #${id} is missing`);
    return element;
  };
  const range = (id: string) => $(id) as HTMLInputElement;
  const choice = (id: string) => $(id) as HTMLSelectElement;
  const status = $("lockerStatus");
  const previewCanvas = $("lockerPreview") as HTMLCanvasElement;
  const fallback = $("lockerPreviewFallback");
  const nameInput = $("lockerName") as HTMLInputElement;
  const skinRadios = Array.from(dialog.querySelectorAll<HTMLInputElement>('input[name="lockerSkin"]'));
  let renderer: THREE.WebGLRenderer | undefined;
  let scene: THREE.Scene | undefined;
  let camera: THREE.PerspectiveCamera | undefined;
  let turntable: THREE.Group | undefined;
  let avatar: CrewAvatar | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let frameId = 0;
  let buildFrameId = 0;
  let initFrameId = 0;
  let previousFrame = 0;
  let yaw = 0;
  let dragging = false;
  let dragX = 0;
  let closed = false;
  const ownedGeometry: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  function setBody<K extends keyof AvatarSpec["body"]>(key: K, value: AvatarSpec["body"][K]) {
    draft = { ...draft, body: { ...draft.body, [key]: value } };
    syncFit(); scheduleAvatar();
  }
  function setPpe<K extends keyof AvatarSpec["ppe"]>(key: K, value: AvatarSpec["ppe"][K]) {
    draft = { ...draft, ppe: { ...draft.ppe, [key]: value } };
    scheduleAvatar();
  }
  function syncSelects() {
    choice("lockerAge").value = draft.body.ageBand;
    choice("lockerMobility").value = draft.mobility.mode;
    choice("lockerEyes").value = draft.eyes;
    choice("lockerHairStyle").value = draft.hair.style;
    choice("lockerHairColour").value = draft.hair.colour;
    choice("lockerBeard").value = draft.beard;
    choice("lockerGarment").value = draft.ppe.garment;
    choice("lockerHiVis").value = draft.ppe.hiVis;
    choice("lockerHiVisClass").value = String(draft.ppe.hiVisClass);
    choice("lockerShirt").value = draft.ppe.shirt;
    choice("lockerTrousers").value = draft.ppe.trousers;
    choice("lockerHat").value = draft.ppe.hat;
    choice("lockerBoots").value = draft.ppe.boots;
    choice("lockerPatchShape").value = draft.patch.shape;
    choice("lockerPatchField").value = draft.patch.field;
    choice("lockerPatchEmblem").value = draft.patch.emblem;
    choice("lockerPatchEmblemColour").value = draft.patch.emblemColour;
    choice("lockerChairFrame").value = draft.mobility.mode === "manual-wheelchair" ? draft.mobility.frame : "graphite";
    range("lockerStature").value = String(draft.body.statureMm);
    range("lockerBuild").value = String(draft.body.build);
    range("lockerMuscle").value = String(draft.body.muscle);
    range("lockerProportions").value = String(draft.body.proportions);
    range("lockerForm").value = String(draft.body.form);
  }

  function syncFit() {
    const normalized = normalizeSpec(draft);
    const fit = chairFit(normalized, kit.meta.measures);
    const build = range("lockerBuild");
    const frameField = $("lockerFrameField");
    frameField.hidden = draft.mobility.mode !== "manual-wheelchair";
    build.max = String(draft.mobility.mode === "manual-wheelchair" ? fit.buildCap : RANGES.build.max);
    const displayed = draft.mobility.mode === "manual-wheelchair" ? Math.min(draft.body.build, fit.buildCap) : draft.body.build;
    build.value = String(displayed);
    $("lockerStatureValue").textContent = `${Math.round(draft.body.statureMm)} mm`;
    $("lockerBuildValue").textContent = draft.mobility.mode === "manual-wheelchair" && draft.body.build > fit.buildCap
      ? `${draft.body.build.toFixed(2)} chosen · ${fit.buildCap.toFixed(2)} fitted`
      : draft.body.build.toFixed(2);
    $("lockerMuscleValue").textContent = draft.body.muscle.toFixed(2);
    $("lockerProportionsValue").textContent = draft.body.proportions.toFixed(2);
    $("lockerFormValue").textContent = draft.body.form.toFixed(2);
    const fitLabel = $("lockerFit");
    fitLabel.textContent = draft.mobility.mode !== "manual-wheelchair" ? "Chair fit applies when using the manual wheelchair." : fit.label ?? "Chair fit: every build value fits this body.";
    fitLabel.classList.toggle("locker-fit-capped", draft.mobility.mode === "manual-wheelchair" && fit.label !== null);
    for (const radio of skinRadios) radio.checked = Number(radio.value) === draft.skin;
    ( $("lockerGlasses") as HTMLInputElement ).checked = draft.ppe.glasses;
    ( $("lockerEarDefenders") as HTMLInputElement ).checked = draft.ppe.earDefenders;
    ( $("lockerGloves") as HTMLInputElement ).checked = draft.ppe.gloves;
    nameInput.value = draft.nameTag;
    $("lockerTagPreview").textContent = draft.nameTag || "CREW";
  }

  function buildAvatar() {
    buildFrameId = 0;
    if (!renderer || !scene || !turntable) return;
    try {
      const next = new CrewAvatar(kit, normalizeSpec(draft));
      next.setAction(draft.mobility.mode === "manual-wheelchair" ? "chair_push" : "idle");
      next.root.position.set(0, 0, 0);
      if (avatar) { turntable.remove(avatar.root); avatar.dispose(); }
      avatar = next;
      turntable.add(next.root);
      status.textContent = "Preview updated. Chair users are shown at the fitted build.";
    } catch (error) {
      status.textContent = `Preview could not be rebuilt: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  function scheduleAvatar() {
    if (!renderer || buildFrameId) return;
    buildFrameId = requestAnimationFrame(buildAvatar);
  }
  function syncFitAndPreview() {
    syncFit(); scheduleAvatar();
  }

  function initPreview() {
    if (closed) return;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: previewCanvas, antialias: true, alpha: false, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor("#101a22", 1);

      scene = new THREE.Scene();
      scene.background = new THREE.Color("#101a22");
      scene.fog = new THREE.Fog("#101a22", 8, 18);
      camera = new THREE.PerspectiveCamera(30, 1, 0.05, 40);
      camera.position.set(0, 1.2, 4.15);
      camera.lookAt(0, 0.86, 0);

      const hemi = new THREE.HemisphereLight("#fff0d6", "#29343c", 2.1);
      scene.add(hemi);
      const keyLight = new THREE.DirectionalLight("#ffe2ba", 3.25);
      keyLight.position.set(3.2, 5.4, 4.1); keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(512, 512); keyLight.shadow.camera.left = -2.8; keyLight.shadow.camera.right = 2.8;
      keyLight.shadow.camera.top = 3.2; keyLight.shadow.camera.bottom = -0.2; keyLight.shadow.bias = -0.00025;
      scene.add(keyLight);
      const rimLight = new THREE.DirectionalLight("#ee984e", 1.25); rimLight.position.set(-3.4, 2.8, -2.4); scene.add(rimLight);
      const fillLight = new THREE.PointLight("#fff8e8", 0.55, 8); fillLight.position.set(0.2, 1.9, 3.2); scene.add(fillLight);

      const floorMaterial = new THREE.MeshStandardMaterial({ color: "#18242c", roughness: 0.84, metalness: 0.16 });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), floorMaterial);
      floor.rotation.x = -Math.PI / 2; floor.position.y = -0.105; floor.receiveShadow = true;
      ownedGeometry.push(floor.geometry); ownedMaterials.push(floorMaterial); scene.add(floor);

      const pedestalMaterial = new THREE.MeshStandardMaterial({ color: "#26343d", roughness: 0.48, metalness: 0.42 });
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.94, 0.16, 72), pedestalMaterial);
      pedestal.position.y = -0.025; pedestal.receiveShadow = true; pedestal.castShadow = true;
      ownedGeometry.push(pedestal.geometry); ownedMaterials.push(pedestalMaterial); scene.add(pedestal);
      const rimMaterial = new THREE.MeshStandardMaterial({ color: "#f18b3a", roughness: 0.35, metalness: 0.36, emissive: "#6f2c0d", emissiveIntensity: 0.24 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.87, 0.012, 10, 100), rimMaterial);
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.059; ring.receiveShadow = true;
      ownedGeometry.push(ring.geometry); ownedMaterials.push(rimMaterial); scene.add(ring);
      const innerMaterial = new THREE.MeshStandardMaterial({ color: "#e5d7bc", roughness: 0.62, metalness: 0.18 });
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.003, 6, 96), innerMaterial);
      innerRing.rotation.x = Math.PI / 2; innerRing.position.y = 0.059; ownedGeometry.push(innerRing.geometry); ownedMaterials.push(innerMaterial); scene.add(innerRing);

      turntable = new THREE.Group(); scene.add(turntable);
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(resizePreview); resizeObserver.observe(previewCanvas);
      } else window.addEventListener("resize", resizePreview);
      resizePreview();
      buildAvatar();
      previousFrame = performance.now();
      const draw = (now: number) => {
        if (closed || !renderer || !scene || !camera || !turntable) return;
        const dt = Math.min(0.05, Math.max(0, (now - previousFrame) / 1000)); previousFrame = now;
        if (!dragging && !reducedMotion) yaw += dt * 0.12;
        turntable.rotation.y += (yaw - turntable.rotation.y) * Math.min(1, dt * 9);
        avatar?.update(dt, camera);
        renderer.render(scene, camera);
        frameId = requestAnimationFrame(draw);
      };
      frameId = requestAnimationFrame(draw);
    } catch (error) {
      fallback.hidden = false;
      previewCanvas.hidden = true;
      status.textContent = `3D preview unavailable; the editor still works. ${error instanceof Error ? error.message : String(error)}`;
      try { renderer?.dispose(); } catch { /* context creation may have failed */ }
      renderer = undefined;
    }
  }

  function cleanup() {
    if (frameId) cancelAnimationFrame(frameId);
    if (buildFrameId) cancelAnimationFrame(buildFrameId);
    if (initFrameId) cancelAnimationFrame(initFrameId);
    resizeObserver?.disconnect();
    window.removeEventListener("resize", resizePreview);
    if (avatar) { avatar.root.removeFromParent(); avatar.dispose(); avatar = undefined; }
    for (const geometry of ownedGeometry) geometry.dispose();
    for (const material of ownedMaterials) material.dispose();
    try { renderer?.dispose(); } catch { /* dispose best-effort after a lost preview context */ }
    dialog.remove();
  }
  function resizePreview() {
    if (!renderer || !camera) return;
    const rect = previewCanvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width)), height = Math.max(1, Math.floor(rect.height));
    renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix();
  }
  function close() {
    if (closed) return;
    closed = true;
    cleanup();
    if (dialog.open) dialog.close();
    if (closeActive === close) closeActive = undefined;
    if (opener?.isConnected) opener.focus();
    try { onClose(); } catch (error) { console.error("Locker close callback failed", error); }
  }
  closeActive = close;

  range("lockerStature").addEventListener("input", (event) => setBody("statureMm", Number((event.currentTarget as HTMLInputElement).value)));
  range("lockerBuild").addEventListener("input", (event) => setBody("build", Number((event.currentTarget as HTMLInputElement).value)));
  range("lockerMuscle").addEventListener("input", (event) => setBody("muscle", Number((event.currentTarget as HTMLInputElement).value)));
  range("lockerProportions").addEventListener("input", (event) => setBody("proportions", Number((event.currentTarget as HTMLInputElement).value)));
  range("lockerForm").addEventListener("input", (event) => setBody("form", Number((event.currentTarget as HTMLInputElement).value)));
  choice("lockerAge").addEventListener("change", () => { draft = { ...draft, body: { ...draft.body, ageBand: choice("lockerAge").value as AvatarSpec["body"]["ageBand"] } }; syncFitAndPreview(); });
  choice("lockerMobility").addEventListener("change", () => {
    const frame = draft.mobility.mode === "manual-wheelchair" ? draft.mobility.frame : "graphite";
    draft = { ...draft, mobility: choice("lockerMobility").value === "manual-wheelchair" ? { mode: "manual-wheelchair", frame } : { mode: "walking" } };
    syncFitAndPreview();
  });
  choice("lockerChairFrame").addEventListener("change", () => {
    if (draft.mobility.mode === "manual-wheelchair") draft = { ...draft, mobility: { mode: "manual-wheelchair", frame: choice("lockerChairFrame").value as ChairFrame } };
    scheduleAvatar();
  });
  choice("lockerEyes").addEventListener("change", () => { draft = { ...draft, eyes: choice("lockerEyes").value as AvatarSpec["eyes"] }; scheduleAvatar(); });
  choice("lockerHairStyle").addEventListener("change", () => { draft = { ...draft, hair: { ...draft.hair, style: choice("lockerHairStyle").value as AvatarSpec["hair"]["style"] } }; scheduleAvatar(); });
  choice("lockerHairColour").addEventListener("change", () => { draft = { ...draft, hair: { ...draft.hair, colour: choice("lockerHairColour").value as AvatarSpec["hair"]["colour"] } }; scheduleAvatar(); });
  choice("lockerBeard").addEventListener("change", () => { draft = { ...draft, beard: choice("lockerBeard").value as AvatarSpec["beard"] }; scheduleAvatar(); });
  for (const radio of skinRadios) radio.addEventListener("change", () => { if (radio.checked) { draft = { ...draft, skin: Number(radio.value) }; scheduleAvatar(); } });

  choice("lockerGarment").addEventListener("change", () => setPpe("garment", choice("lockerGarment").value as AvatarSpec["ppe"]["garment"]));
  choice("lockerHiVis").addEventListener("change", () => setPpe("hiVis", choice("lockerHiVis").value as AvatarSpec["ppe"]["hiVis"]));
  choice("lockerHiVisClass").addEventListener("change", () => setPpe("hiVisClass", Number(choice("lockerHiVisClass").value) as AvatarSpec["ppe"]["hiVisClass"]));
  choice("lockerShirt").addEventListener("change", () => setPpe("shirt", choice("lockerShirt").value as AvatarSpec["ppe"]["shirt"]));
  choice("lockerTrousers").addEventListener("change", () => setPpe("trousers", choice("lockerTrousers").value as AvatarSpec["ppe"]["trousers"]));
  choice("lockerHat").addEventListener("change", () => setPpe("hat", choice("lockerHat").value as AvatarSpec["ppe"]["hat"]));
  choice("lockerBoots").addEventListener("change", () => setPpe("boots", choice("lockerBoots").value as AvatarSpec["ppe"]["boots"]));
  choice("lockerPatchShape").addEventListener("change", () => { draft = { ...draft, patch: { ...draft.patch, shape: choice("lockerPatchShape").value as AvatarSpec["patch"]["shape"] } }; scheduleAvatar(); });
  choice("lockerPatchField").addEventListener("change", () => { draft = { ...draft, patch: { ...draft.patch, field: choice("lockerPatchField").value as AvatarSpec["patch"]["field"] } }; scheduleAvatar(); });
  choice("lockerPatchEmblem").addEventListener("change", () => { draft = { ...draft, patch: { ...draft.patch, emblem: choice("lockerPatchEmblem").value as AvatarSpec["patch"]["emblem"] } }; scheduleAvatar(); });
  choice("lockerPatchEmblemColour").addEventListener("change", () => { draft = { ...draft, patch: { ...draft.patch, emblemColour: choice("lockerPatchEmblemColour").value as AvatarSpec["patch"]["emblemColour"] } }; scheduleAvatar(); });
  ( $("lockerGlasses") as HTMLInputElement ).addEventListener("change", (event) => setPpe("glasses", (event.currentTarget as HTMLInputElement).checked));
  ( $("lockerEarDefenders") as HTMLInputElement ).addEventListener("change", (event) => setPpe("earDefenders", (event.currentTarget as HTMLInputElement).checked));
  ( $("lockerGloves") as HTMLInputElement ).addEventListener("change", (event) => setPpe("gloves", (event.currentTarget as HTMLInputElement).checked));
  nameInput.addEventListener("input", () => {
    const caret = nameInput.selectionStart ?? nameInput.value.length;
    const safe = sanitizeTag(nameInput.value);
    if (safe !== nameInput.value) { nameInput.value = safe; nameInput.setSelectionRange(Math.min(caret, safe.length), Math.min(caret, safe.length)); }
    draft = { ...draft, nameTag: safe };
    $("lockerTagPreview").textContent = safe || "CREW";
    scheduleAvatar();
  });

  $("lockerRotateLeft").addEventListener("click", () => { yaw -= Math.PI / 5; dragging = true; window.setTimeout(() => { dragging = false; }, 550); });
  $("lockerRotateRight").addEventListener("click", () => { yaw += Math.PI / 5; dragging = true; window.setTimeout(() => { dragging = false; }, 550); });
  previewCanvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    dragging = true; dragX = event.clientX; previewCanvas.setPointerCapture(event.pointerId); previewCanvas.focus();
  });
  previewCanvas.addEventListener("pointermove", (event) => {
    if (!dragging || !previewCanvas.hasPointerCapture(event.pointerId)) return;
    yaw += (event.clientX - dragX) * 0.008; dragX = event.clientX;
  });
  const endDrag = (event: PointerEvent) => { if (previewCanvas.hasPointerCapture(event.pointerId)) previewCanvas.releasePointerCapture(event.pointerId); dragging = false; };
  previewCanvas.addEventListener("pointerup", endDrag);
  previewCanvas.addEventListener("pointercancel", endDrag);
  previewCanvas.addEventListener("lostpointercapture", () => { dragging = false; });
  previewCanvas.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); yaw += event.key === "ArrowLeft" ? -Math.PI / 10 : Math.PI / 10; }
    if (event.key === "Home") { event.preventDefault(); yaw = 0; }
  });
  $("lockerCancel").addEventListener("click", close);
  $("lockerCancelFooter").addEventListener("click", close);
  $("lockerSave").addEventListener("click", () => {
    draft = { ...draft, nameTag: sanitizeTag(nameInput.value) };
    try { onSave(fitSpec(normalizeSpec(draft), kit.meta.measures)); close(); }
    catch (error) { status.textContent = `Could not save this avatar: ${error instanceof Error ? error.message : String(error)}`; }
  });
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
  dialog.addEventListener("close", () => { if (!closed) close(); });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
    }
  });

  syncSelects();
  syncFit();
  try { dialog.showModal(); } catch (error) { close(); throw error; }
  range("lockerStature").focus();
  initFrameId = requestAnimationFrame(() => { initFrameId = 0; initPreview(); });
}
