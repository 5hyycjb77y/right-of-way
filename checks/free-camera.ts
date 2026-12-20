import assert from "node:assert/strict";
import {
  DEFAULT_CAMERA_LIMITS,
  DEFAULT_PITCH,
  DEFAULT_YAW,
  FreeCameraInput,
  computeFreeCameraPose,
  createFreeCameraState,
  focusFreeCamera,
  orbitFreeCamera,
  panFreeCamera,
  resetFreeCamera,
  toolForPart,
  zoomFreeCamera,
  type CameraViewportBounds,
} from "../render/free-camera";
import { MACHINE_SPECS, crewPlate } from "../machines/spec";
import { toMesh } from "../machines/mesh";
import { practiceTools } from "../machines/free";

const soloBounds: CameraViewportBounds = { left: 0, top: 0, width: 1280, height: 720, split: false };
const splitBounds: CameraViewportBounds = { left: 0, top: 0, width: 1280, height: 720, split: true };

// 1. Tap vs drag
{
  const cam = createFreeCameraState({ zoom: 9.1, wide: true });
  const input = new FreeCameraInput(() => cam);
  input.pointerDown({ pointerId: 1, clientX: 400, clientY: 300, button: 0 }, soloBounds);
  input.pointerMove({ pointerId: 1, clientX: 404, clientY: 303, button: 0 }, soloBounds);
  const up = input.pointerUp({ pointerId: 1, clientX: 404, clientY: 303, button: 0 }, soloBounds);
  assert.deepEqual(up, { type: "tap", viewport: 0, x: 404, y: 303 });
  assert.equal(cam.mode, "follow");

  // Drag beyond tapSlopPx orbits and suppresses tap
  input.pointerDown({ pointerId: 2, clientX: 400, clientY: 300, button: 0 }, soloBounds);
  const move = input.pointerMove({ pointerId: 2, clientX: 460, clientY: 330, button: 0 }, soloBounds);
  assert.equal(move.type, "camera");
  assert.equal(cam.mode, "manual");
  assert.equal(cam.wide, false);
  assert.notEqual(cam.yaw, DEFAULT_YAW);
  assert.notEqual(cam.pitch, DEFAULT_PITCH);
  const dragUp = input.pointerUp({ pointerId: 2, clientX: 460, clientY: 330, button: 0 }, soloBounds);
  assert.equal(dragUp.type, "none");
}

// 2. Pan (right button & Shift+left) suppresses tap
{
  const cam = createFreeCameraState({ zoom: 10 });
  const input = new FreeCameraInput(() => cam);
  input.pointerDown({ pointerId: 3, clientX: 500, clientY: 300, button: 2 }, soloBounds);
  const move = input.pointerMove({ pointerId: 3, clientX: 540, clientY: 260, button: 2 }, soloBounds);
  assert.equal(move.type, "camera");
  assert.equal(cam.mode, "manual");
  assert(cam.pan.some(v => Math.abs(v) > 1e-4), "pan should move target offset");
  assert.equal(input.pointerUp({ pointerId: 3, clientX: 540, clientY: 260, button: 2 }, soloBounds).type, "none");

  const beforePan = [...cam.pan];
  input.pointerDown({ pointerId: 4, clientX: 500, clientY: 300, button: 0, shiftKey: true }, soloBounds);
  input.pointerMove({ pointerId: 4, clientX: 502, clientY: 300, button: 0, shiftKey: true }, soloBounds);
  assert.equal(input.pointerUp({ pointerId: 4, clientX: 502, clientY: 300, button: 0, shiftKey: true }, soloBounds).type, "none");
  assert.notDeepEqual(cam.pan, beforePan);
}

// 3. Pinch zoom + two-finger pan suppresses tap on both fingers
{
  const cam = createFreeCameraState({ zoom: 12 });
  const input = new FreeCameraInput(() => cam);
  input.pointerDown({ pointerId: 10, clientX: 300, clientY: 300, button: 0 }, soloBounds);
  const down2 = input.pointerDown({ pointerId: 11, clientX: 400, clientY: 300, button: 0 }, soloBounds);
  assert.equal(down2.type, "camera");
  assert.equal(cam.mode, "manual");
  const zoomBefore = cam.zoom;
  input.pointerMove({ pointerId: 11, clientX: 500, clientY: 300, button: 0 }, soloBounds);
  assert(cam.zoom < zoomBefore, "spreading fingers should zoom in");
  assert.equal(input.pointerUp({ pointerId: 11, clientX: 500, clientY: 300, button: 0 }, soloBounds).type, "none");
  assert.equal(input.pointerUp({ pointerId: 10, clientX: 300, clientY: 300, button: 0 }, soloBounds).type, "none");
}

// 4. Cancel, lostPointerCapture, and wheel during press all suppress tap
{
  const cam = createFreeCameraState({ zoom: 9.1 });
  const input = new FreeCameraInput(() => cam);
  input.pointerDown({ pointerId: 20, clientX: 300, clientY: 300, button: 0 }, soloBounds);
  input.pointerCancel(20);
  assert.equal(input.pointerUp({ pointerId: 20, clientX: 300, clientY: 300, button: 0 }, soloBounds).type, "none");

  input.pointerDown({ pointerId: 21, clientX: 300, clientY: 300, button: 0 }, soloBounds);
  input.lostPointerCapture(21);
  assert.equal(input.pointerUp({ pointerId: 21, clientX: 300, clientY: 300, button: 0 }, soloBounds).type, "none");

  input.pointerDown({ pointerId: 22, clientX: 300, clientY: 300, button: 0 }, soloBounds);
  input.wheel({ clientX: 300, clientY: 300, deltaY: -10000 }, soloBounds);
  assert.equal(cam.zoom, DEFAULT_CAMERA_LIMITS.minZoom);
  assert.equal(input.pointerUp({ pointerId: 22, clientX: 300, clientY: 300, button: 0 }, soloBounds).type, "none");

  input.wheel({ clientX: 300, clientY: 300, deltaY: 100000 }, soloBounds);
  assert.equal(cam.zoom, DEFAULT_CAMERA_LIMITS.maxZoom);
}

// 5. Manual input wins immediately while hazmat mast moves, and reset-to-follow restores follow
{
  const cam = createFreeCameraState({ zoom: 9.1 });
  const lowFollow = computeFreeCameraPose(cam, { split: false, mastLift: 0 });
  const highFollow = computeFreeCameraPose(cam, { split: false, mastLift: 1 });
  assert(highFollow.target[2] > lowFollow.target[2] + 4, "follow mode should frame rising mast");

  orbitFreeCamera(cam, 25, 10);
  assert.equal(cam.mode, "manual");
  const manualAt0 = computeFreeCameraPose(cam, { split: false, mastLift: 0 });
  const manualAtHalf = computeFreeCameraPose(cam, { split: false, mastLift: 0.5 });
  const manualAtFull = computeFreeCameraPose(cam, { split: false, mastLift: 1 });
  assert.deepEqual(manualAt0, manualAtHalf);
  assert.deepEqual(manualAt0, manualAtFull);

  focusFreeCamera(cam, { id: "mast", target: [0, 0, 5.5], zoom: 11.5 });
  assert.equal(cam.mode, "manual");
  assert.equal(cam.focus?.id, "mast");
  assert.equal(cam.zoom, 11.5);

  resetFreeCamera(cam, { zoom: 9.1 });
  assert.equal(cam.mode, "follow");
  assert.equal(cam.focus, null);
  assert.deepEqual(cam.pan, [0, 0, 0]);
  assert.equal(cam.zoom, 9.1);
}

// 6. Split ownership: independent cameras & cross-viewport release suppression
{
  const cams = [createFreeCameraState({ zoom: 13 }), createFreeCameraState({ zoom: 13 })];
  const input = new FreeCameraInput(vp => cams[vp]);
  input.wheel({ clientX: 200, clientY: 300, deltaY: -400 }, splitBounds);
  assert(cams[0].zoom < 13);
  assert.equal(cams[1].zoom, 13);
  assert.equal(cams[0].mode, "manual");
  assert.equal(cams[1].mode, "follow");

  // Pointer down in viewport 0, released in viewport 1 -> suppressed
  input.pointerDown({ pointerId: 30, clientX: 638, clientY: 300, button: 0 }, splitBounds);
  assert.equal(input.pointerUp({ pointerId: 30, clientX: 642, clientY: 300, button: 0 }, splitBounds).type, "none");

  // Clean tap in viewport 1 routes to viewport 1
  input.pointerDown({ pointerId: 31, clientX: 900, clientY: 300, button: 0 }, splitBounds);
  assert.deepEqual(
    input.pointerUp({ pointerId: 31, clientX: 901, clientY: 300, button: 0 }, splitBounds),
    { type: "tap", viewport: 1, x: 901, y: 300 }
  );
}

// 7. Part-to-tool mapping covers doors, shutters, mast, lamp, slides, cot, ladder, tilt, gun
{
  const amb = practiceTools("ambulance");
  const pump = practiceTools("pumper");
  const haz = practiceTools("hazmat");
  const flat = practiceTools("flatbed");
  assert.equal(toolForPart(amb, "doorL"), "doorL");
  assert.equal(toolForPart(amb, "strut"), "entry");
  assert.equal(toolForPart(amb, "loader"), "cot");
  assert.equal(toolForPart(pump, "shutterTail"), "shutterTail");
  assert.equal(toolForPart(pump, "pullL1"), "shutterL1");
  assert.equal(toolForPart(pump, "armL"), "ladder");
  assert.equal(toolForPart(pump, "turret"), "slew");
  assert.equal(toolForPart(pump, "nozzle"), "elevation");
  assert.equal(toolForPart(haz, "mast3"), "mast");
  assert.equal(toolForPart(haz, "camera"), "mast");
  assert.equal(toolForPart(haz, "post"), "lamp");
  assert.equal(toolForPart(haz, "slideA"), "slideA");
  assert.equal(toolForPart(haz, "body"), undefined);
  assert.equal(toolForPart(flat, "doorL"), undefined);
  for (const t of ["ambulance", "pumper", "hazmat"] as const) {
    const allowed = practiceTools(t);
    for (const k of allowed) {
      if (k !== "tilt" && k !== "slew" && k !== "elevation" && k !== "depress") {
        assert.equal(toolForPart(allowed, k), k, `${t}:${k} should map to itself`);
      }
    }
  }
}

// 8. Mesh validation remains strict for invalid crew numbers
{
  const spec = MACHINE_SPECS.flatbed;
  const plateSpec = { ...spec, parts: crewPlate(0, 0, 1000), attachments: [] };
  assert.throws(() => toMesh(plateSpec, {}, { crewNumber: Number.NaN }), /0–99/);
  assert.throws(() => toMesh(plateSpec, {}, { crewNumber: -1 }), /0–99/);
  assert.throws(() => toMesh(plateSpec, {}, { crewNumber: 100 }), /0–99/);
  const ok = toMesh(plateSpec, {}, { crewNumber: 1 });
  assert(ok.children.length > 0);
}

// 9. Pan and zoom clamping bounds
{
  const cam = createFreeCameraState({ zoom: 10 });
  zoomFreeCamera(cam, 0.1);
  assert.equal(cam.zoom, DEFAULT_CAMERA_LIMITS.minZoom);
  zoomFreeCamera(cam, 999);
  assert.equal(cam.zoom, DEFAULT_CAMERA_LIMITS.maxZoom);
  panFreeCamera(cam, 1e6, 1e6);
  assert(cam.pan.every(v => Math.abs(v) <= DEFAULT_CAMERA_LIMITS.maxPan));
}

console.log("FREE-CAM unit & contract checks: PASS");
