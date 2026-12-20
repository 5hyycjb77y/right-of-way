/**
 * Reusable camera input & rig-orbit contract for Free Drive and Station 9.
 * Pure TypeScript (no DOM globals required) so it can be unit-tested in Node
 * and bound to PointerEvent / WheelEvent in any Three.js viewport.
 */

export type FreeCameraMode = "follow" | "manual";

export interface FreeCameraLimits {
  readonly minZoom: number;
  readonly maxZoom: number;
  readonly minPitch: number;
  readonly maxPitch: number;
  readonly maxPan: number;
  readonly tapSlopPx: number;
  readonly orbitSpeed: number;
  readonly pitchSpeed: number;
  readonly wheelZoomSpeed: number;
}

export interface FreeCameraFocus {
  readonly id: string;
  readonly target: readonly [number, number, number];
  readonly zoom?: number;
}

export interface FreeCameraState {
  mode: FreeCameraMode;
  yaw: number;
  pitch: number;
  zoom: number;
  pan: [number, number, number];
  focus: FreeCameraFocus | null;
  wide: boolean;
}

export interface FreeCameraPose {
  readonly eye: readonly [number, number, number];
  readonly target: readonly [number, number, number];
}

export interface CameraPointerEvent {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly button?: number;
  readonly shiftKey?: boolean;
  readonly altKey?: boolean;
  readonly pointerType?: string;
}

export interface CameraWheelEvent {
  readonly clientX: number;
  readonly clientY: number;
  readonly deltaY: number;
}

export interface CameraViewportBounds {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly split: boolean;
}

export type CameraInputAction =
  | { readonly type: "none" }
  | { readonly type: "camera"; readonly viewport: number }
  | { readonly type: "tap"; readonly viewport: number; readonly x: number; readonly y: number };

export const DEFAULT_CAMERA_LIMITS: FreeCameraLimits = {
  minZoom: 5.3,
  maxZoom: 26,
  minPitch: 0.08,
  maxPitch: 1.25,
  maxPan: 28,
  tapSlopPx: 8,
  orbitSpeed: 0.008,
  pitchSpeed: 0.006,
  wheelZoomSpeed: 0.008,
};

export const DEFAULT_YAW = -0.72;
export const DEFAULT_PITCH = Math.atan(0.414);

const IS_DOOR = /^(door|entry|front|back)/;

/**
 * Maps a rendered rig mesh name to an operable tool ID from the rig's allowed tool list.
 * Keeps picking pure and reusable across Free Drive and Station 9.
 */
export function toolForPart(allowed: readonly string[], name: string): string | undefined {
  if (!allowed.length || !name) return undefined;
  let candidate: string | undefined;
  if (IS_DOOR.test(name) || name.startsWith("shutter") || name.startsWith("slide")) candidate = name;
  else if (name.startsWith("pull") || name.startsWith("coil")) candidate = name.replace(/^(pull|coil)/, "shutter");
  else if (name === "strut") candidate = "entry";
  else if (name === "cot" || name === "loader" || name.startsWith("link")) candidate = "cot";
  else if (name === "ladder" || name.startsWith("arm") || name.startsWith("follow") || name.startsWith("jack")) candidate = "ladder";
  else if (name === "cab" || name === "ram") candidate = "tilt";
  else if (name === "turret") candidate = "slew";
  else if (name === "nozzle") candidate = "elevation";
  else if (name === "camera" || name.startsWith("mast")) candidate = "mast";
  else if (name === "lamp" || name === "post") candidate = "lamp";
  return candidate && allowed.includes(candidate) ? candidate : undefined;
}

const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));

export function createFreeCameraState(options?: {
  zoom?: number;
  wide?: boolean;
  yaw?: number;
  pitch?: number;
}): FreeCameraState {
  return {
    mode: "follow",
    yaw: options?.yaw ?? DEFAULT_YAW,
    pitch: options?.pitch ?? DEFAULT_PITCH,
    zoom: options?.zoom ?? 9.1,
    pan: [0, 0, 0],
    focus: null,
    wide: options?.wide ?? false,
  };
}

export function resetFreeCamera(
  state: FreeCameraState,
  defaults?: { zoom?: number; yaw?: number; pitch?: number }
): void {
  state.mode = "follow";
  state.yaw = defaults?.yaw ?? DEFAULT_YAW;
  state.pitch = defaults?.pitch ?? DEFAULT_PITCH;
  state.zoom = defaults?.zoom ?? 9.1;
  state.pan = [0, 0, 0];
  state.focus = null;
  state.wide = false;
}

export function focusFreeCamera(
  state: FreeCameraState,
  focus: FreeCameraFocus,
  limits: FreeCameraLimits = DEFAULT_CAMERA_LIMITS
): void {
  state.mode = "manual";
  state.wide = false;
  state.focus = {
    id: focus.id,
    target: [focus.target[0], focus.target[1], focus.target[2]],
    ...(focus.zoom !== undefined ? { zoom: clamp(focus.zoom, limits.minZoom, limits.maxZoom) } : {}),
  };
  state.pan = [
    clamp(focus.target[0], -limits.maxPan, limits.maxPan),
    clamp(focus.target[1], -limits.maxPan, limits.maxPan),
    clamp(focus.target[2], -limits.maxPan, limits.maxPan),
  ];
  if (focus.zoom !== undefined) {
    state.zoom = clamp(focus.zoom, limits.minZoom, limits.maxZoom);
  }
}

export function orbitFreeCamera(
  state: FreeCameraState,
  dx: number,
  dy: number,
  limits: FreeCameraLimits = DEFAULT_CAMERA_LIMITS
): void {
  state.mode = "manual";
  state.wide = false;
  state.yaw += dx * limits.orbitSpeed;
  state.pitch = clamp(state.pitch + dy * limits.pitchSpeed, limits.minPitch, limits.maxPitch);
}

export function panFreeCamera(
  state: FreeCameraState,
  dx: number,
  dy: number,
  limits: FreeCameraLimits = DEFAULT_CAMERA_LIMITS
): void {
  state.mode = "manual";
  state.wide = false;
  state.focus = null;
  const scale = Math.max(0.004, state.zoom * 0.0014);
  const sinYaw = Math.sin(state.yaw);
  const cosYaw = Math.cos(state.yaw);
  // Camera eye sits at (-cosYaw, +sinYaw) relative to target in rig (x=forward, y=left, z=up) coords.
  // Screen-right in rig XY is (+sinYaw, +cosYaw); dragging right pulls the view right (target moves left).
  const rightX = sinYaw;
  const rightY = cosYaw;
  state.pan[0] = clamp(state.pan[0] - dx * scale * rightX, -limits.maxPan, limits.maxPan);
  state.pan[1] = clamp(state.pan[1] - dx * scale * rightY, -limits.maxPan, limits.maxPan);
  state.pan[2] = clamp(state.pan[2] + dy * scale, -2, limits.maxPan);
}

export function zoomFreeCamera(
  state: FreeCameraState,
  nextZoom: number,
  limits: FreeCameraLimits = DEFAULT_CAMERA_LIMITS
): void {
  state.mode = "manual";
  state.wide = false;
  state.zoom = clamp(nextZoom, limits.minZoom, limits.maxZoom);
}

/**
 * Computes rig-local eye & target coordinates in Free Drive's rig frame:
 * +x forward, +y left, +z up (metres).
 * When state.mode === "follow" and mastLift > 0, smoothly frames the rising mast.
 * When state.mode === "manual", manual input wins immediately with zero auto-lerp.
 */
export function computeFreeCameraPose(
  state: FreeCameraState,
  options: { split: boolean; mastLift?: number }
): FreeCameraPose {
  const baseTargetX = 1.55;
  const baseTargetZ = options.split ? 1.15 : 0.63;
  const tx = baseTargetX + state.pan[0];
  const ty = state.pan[1];
  const tz = Math.max(0.25, baseTargetZ + state.pan[2]);

  const horiz = state.zoom * Math.cos(state.pitch);
  const vert = state.zoom * Math.sin(state.pitch);
  let ex = tx - Math.cos(state.yaw) * horiz;
  let ey = ty + Math.sin(state.yaw) * horiz;
  let ez = Math.max(0.35, tz + vert + 0.52);
  let fx = tx;
  let fy = ty;
  let fz = tz;

  if (state.mode === "follow" && options.mastLift && options.mastLift > 0) {
    const f = clamp(options.mastLift, 0, 1);
    ex = ex + (-16 - ex) * f;
    ey = ey + (21 - ey) * f;
    ez = ez + (10 - ez) * f;
    fx = fx + (0 - fx) * f;
    fy = fy + (0 - fy) * f;
    fz = fz + (6.7 - fz) * f;
  }

  return {
    eye: [ex, ey, ez],
    target: [fx, fy, fz],
  };
}

interface ActivePointer {
  readonly pointerId: number;
  readonly viewport: number;
  readonly button: number;
  readonly gesture: "orbit" | "pan";
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  suppressed: boolean;
}

export function viewportForPoint(clientX: number, bounds: CameraViewportBounds): number {
  if (!bounds.split || bounds.width <= 0) return 0;
  return clientX - bounds.left >= bounds.width / 2 ? 1 : 0;
}

/**
 * Stateful pointer & wheel controller shared across one or two viewports.
 * Enforces:
 * - Single primary tap (<= tapSlopPx, no drag/pinch/cancel/lost-capture) emits "tap".
 * - Drag, secondary/middle/Shift pan, 2-finger pinch, cancel, lost capture, or wheel
 *   during press all suppress tap activation.
 * - Split viewports route gestures strictly to the owning viewport's camera.
 */
export class FreeCameraInput {
  private readonly pointers = new Map<number, ActivePointer>();
  private readonly pinch = new Map<number, { dist: number; mid: [number, number] }>();

  constructor(
    private readonly getCamera: (viewport: number) => FreeCameraState,
    private readonly limits: FreeCameraLimits = DEFAULT_CAMERA_LIMITS
  ) {}

  get activePointerCount(): number {
    return this.pointers.size;
  }

  pointerDown(e: CameraPointerEvent, bounds: CameraViewportBounds): CameraInputAction {
    const viewport = viewportForPoint(e.clientX, bounds);
    const button = e.button ?? 0;
    const isPan = button === 1 || button === 2 || (button === 0 && Boolean(e.shiftKey || e.altKey));
    const entry: ActivePointer = {
      pointerId: e.pointerId,
      viewport,
      button,
      gesture: isPan ? "pan" : "orbit",
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      suppressed: isPan || button !== 0,
    };
    this.pointers.set(e.pointerId, entry);

    const sameViewport = this.pointersInViewport(viewport);
    if (sameViewport.length >= 2) {
      for (const p of sameViewport) p.suppressed = true;
      const [a, b] = sameViewport;
      this.pinch.set(viewport, {
        dist: Math.hypot(b.lastX - a.lastX, b.lastY - a.lastY),
        mid: [(a.lastX + b.lastX) / 2, (a.lastY + b.lastY) / 2],
      });
      const cam = this.getCamera(viewport);
      cam.mode = "manual";
      cam.wide = false;
      return { type: "camera", viewport };
    }
    return { type: "none" };
  }

  pointerMove(e: CameraPointerEvent, _bounds: CameraViewportBounds): CameraInputAction {
    const entry = this.pointers.get(e.pointerId);
    if (!entry) return { type: "none" };

    const dx = e.clientX - entry.lastX;
    const dy = e.clientY - entry.lastY;
    entry.lastX = e.clientX;
    entry.lastY = e.clientY;

    const sameViewport = this.pointersInViewport(entry.viewport);
    if (sameViewport.length >= 2) {
      for (const p of sameViewport) p.suppressed = true;
      const [a, b] = sameViewport;
      const dist = Math.hypot(b.lastX - a.lastX, b.lastY - a.lastY);
      const mid: [number, number] = [(a.lastX + b.lastX) / 2, (a.lastY + b.lastY) / 2];
      const cam = this.getCamera(entry.viewport);
      const prev = this.pinch.get(entry.viewport);
      if (prev && prev.dist > 1 && dist > 1) {
        zoomFreeCamera(cam, cam.zoom * (prev.dist / dist), this.limits);
      }
      if (prev) {
        const mdx = mid[0] - prev.mid[0];
        const mdy = mid[1] - prev.mid[1];
        if (mdx !== 0 || mdy !== 0) {
          panFreeCamera(cam, mdx, mdy, this.limits);
        }
      }
      this.pinch.set(entry.viewport, { dist, mid });
      return { type: "camera", viewport: entry.viewport };
    }

    const travel = Math.hypot(e.clientX - entry.startX, e.clientY - entry.startY);
    if (!entry.moved && travel > this.limits.tapSlopPx) {
      entry.moved = true;
      entry.suppressed = true;
    }

    if (entry.gesture === "pan") {
      entry.suppressed = true;
      if (dx !== 0 || dy !== 0) {
        panFreeCamera(this.getCamera(entry.viewport), dx, dy, this.limits);
        return { type: "camera", viewport: entry.viewport };
      }
      return { type: "none" };
    }

    if (entry.moved) {
      orbitFreeCamera(this.getCamera(entry.viewport), dx, dy, this.limits);
      return { type: "camera", viewport: entry.viewport };
    }

    return { type: "none" };
  }

  pointerUp(e: CameraPointerEvent, bounds: CameraViewportBounds): CameraInputAction {
    const entry = this.pointers.get(e.pointerId);
    if (!entry) return { type: "none" };
    this.pointers.delete(e.pointerId);
    this.resetPinchIfNeeded(entry.viewport);

    const releaseViewport = viewportForPoint(e.clientX, bounds);
    const travel = Math.hypot(e.clientX - entry.startX, e.clientY - entry.startY);
    if (
      entry.button === 0 &&
      !entry.moved &&
      !entry.suppressed &&
      travel <= this.limits.tapSlopPx &&
      releaseViewport === entry.viewport
    ) {
      return {
        type: "tap",
        viewport: entry.viewport,
        x: e.clientX - bounds.left,
        y: e.clientY - bounds.top,
      };
    }
    return { type: "none" };
  }

  pointerCancel(pointerId: number): void {
    const entry = this.pointers.get(pointerId);
    if (!entry) return;
    entry.suppressed = true;
    this.pointers.delete(pointerId);
    this.resetPinchIfNeeded(entry.viewport);
  }

  lostPointerCapture(pointerId: number): void {
    this.pointerCancel(pointerId);
  }

  clearAll(): void {
    this.pointers.clear();
    this.pinch.clear();
  }

  wheel(e: CameraWheelEvent, bounds: CameraViewportBounds): CameraInputAction {
    const viewport = viewportForPoint(e.clientX, bounds);
    for (const p of this.pointersInViewport(viewport)) {
      p.suppressed = true;
    }
    const cam = this.getCamera(viewport);
    zoomFreeCamera(cam, cam.zoom + e.deltaY * this.limits.wheelZoomSpeed, this.limits);
    return { type: "camera", viewport };
  }

  private pointersInViewport(viewport: number): ActivePointer[] {
    const out: ActivePointer[] = [];
    for (const p of this.pointers.values()) {
      if (p.viewport === viewport) out.push(p);
    }
    return out;
  }

  private resetPinchIfNeeded(viewport: number): void {
    const remaining = this.pointersInViewport(viewport);
    if (remaining.length < 2) {
      this.pinch.delete(viewport);
    }
  }
}
