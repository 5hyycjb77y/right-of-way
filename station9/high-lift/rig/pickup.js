import * as THREE from "three";
import {
  ackermannAngles,
  addBox,
  addCyl,
  addHoseCurve,
  addMesh,
  clamp01,
  createExtrudedProfile,
  createPalette,
  createPinJoint,
  createRoofLightbar,
  createTowMirror,
  createWheelAssembly,
  lerp,
  makeLicensePlateTexture,
  makeLiveryDecalTexture,
  smoothstep,
} from "./rig-helpers.js";

/**
 * MWX-250 Utility Crew Pickup Truck
 * Origin: ground (Y=0) directly under rear axle center (X=0, Z=0).
 * +X forward, +Y up, +Z right. Units: metres.
 */
export function createRig(survey=false) {
  const WHEELBASE = 3.68;
  const TRACK = 1.74;
  const WHEEL_R = 0.41;
  const WHEEL_W = 0.28;
  const MAX_STEER = 0.62;

  const palette = createPalette();
  palette.whitePaint.color.set(survey?0xe79a22:0x184c4d);
  palette.darkSlate.color.set(0x172c32);
  palette.amberOrange.color.set(0xdc582d);
  palette.glass.opacity = 0.32;
  palette.glass.depthWrite = false;
  palette.glass.metalness = 0.28;
  const cream = palette.whitePaint.clone();
  cream.color.set(0xf5e9cf);

  // Original fleet livery & plate textures
  const liveryTex = makeLiveryDecalTexture({
    bg: "#f5e9cf",
    stripePrimary: "#dc582d",
    stripeSecondary: "#163d42",
    title: survey?"SURVEY":"SERVICE",
    subtitle: survey?"NORTH ROAD":"LIFT MAINTENANCE",
    unit: survey?"01":"07",
    fg: "#1d242d",
  });
  const liveryMat = new THREE.MeshStandardMaterial({
    color: liveryTex ? 0xffffff : 0xf0f2f5,
    map: liveryTex || null,
    roughness: 0.36,
    metalness: 0.14,
  });

  const plateTex = makeLicensePlateTexture(survey?"MWX-250":"SRV-07");
  const plateMat = new THREE.MeshStandardMaterial({
    color: plateTex ? 0xffffff : 0xebedf0,
    map: plateTex || null,
    roughness: 0.42,
    metalness: 0.12,
  });

  const root = new THREE.Group();
  root.name = survey?"MWX-250 · Survey 01":"Service pickup 07";

  // -------------------------------------------------------------------------
  // Unsprung Drivetrain & Wheel Assemblies
  // -------------------------------------------------------------------------
  const unsprung = new THREE.Group();
  unsprung.name = "UnsprungAxles";
  root.add(unsprung);

  // Rear solid live axle & central differential pumpkin
  addCyl(unsprung, 0.058, 0.058, TRACK - 0.16, 12, palette.chassisSteel, {
    axis: "z",
    pos: [0, WHEEL_R, 0],
  });
  addMesh(unsprung, new THREE.SphereGeometry(0.135, 14, 10), palette.chassisSteel, {
    pos: [0, WHEEL_R, 0],
  });
  // Driveshaft angling forward toward transmission
  addCyl(unsprung, 0.036, 0.036, 1.55, 10, palette.gunmetal, {
    axis: "x",
    pos: [0.78, WHEEL_R + 0.07, 0],
    rot: [0, 0, 0.09],
  });
  // Rear leaf spring packs
  for (const s of [-1, 1]) {
    addBox(unsprung, 1.18, 0.055, 0.07, palette.darkSlate, {
      pos: [0, WHEEL_R + 0.06, s * 0.58],
    });
    // Shock absorbers
    addCyl(unsprung, 0.026, 0.026, 0.38, 8, palette.amberOrange, {
      pos: [0.12, WHEEL_R + 0.2, s * 0.52],
      rot: [0, 0, -0.25],
      castShadow: false,
    });
  }

  // Front independent steering knuckles & steering rack
  addCyl(unsprung, 0.032, 0.032, TRACK - 0.34, 10, palette.chassisSteel, {
    axis: "z",
    pos: [WHEELBASE - 0.12, WHEEL_R - 0.02, 0],
  });
  for (const s of [-1, 1]) {
    addBox(unsprung, 0.26, 0.045, 0.44, palette.chassisSteel, {
      pos: [WHEELBASE, WHEEL_R - 0.06, s * 0.56],
      castShadow: false,
    });
    addBox(unsprung, 0.22, 0.038, 0.38, palette.chassisSteel, {
      pos: [WHEELBASE, WHEEL_R + 0.16, s * 0.56],
      castShadow: false,
    });
  }

  // Keep the two axle assemblies live through rigid batching. Pivot at
  // the hub centre so opposed suspension travel also tips the axle.
  const axles = [0, WHEELBASE].map(x => {
    const pivot = new THREE.Group();
    pivot.position.set(x, WHEEL_R, 0);
    pivot.name = x ? "Front suspension" : "Rear axle";
    unsprung.add(pivot);
    return pivot;
  });
  for (const mesh of [...unsprung.children]) if (mesh.isMesh) {
    const pivot = axles[mesh.position.x > WHEELBASE / 2 ? 1 : 0];
    mesh.position.sub(pivot.position);
    pivot.add(mesh);
  }

  // Front steering parent groups + 4 spin wheel groups [FL, FR, RL, RR]
  const flSteer = new THREE.Group();
  flSteer.name = "FL_Steer";
  flSteer.position.set(WHEELBASE, WHEEL_R, -TRACK * 0.5);
  root.add(flSteer);

  const frSteer = new THREE.Group();
  frSteer.name = "FR_Steer";
  frSteer.position.set(WHEELBASE, WHEEL_R, TRACK * 0.5);
  root.add(frSteer);

  const flWheel = createWheelAssembly(palette, {
    radius: WHEEL_R,
    width: WHEEL_W,
    treadCount: 24,
    lugCount: 6,
    sideSign: -1,
    treadStyle: "lug",
    name: "Wheel_FL",
  });
  flSteer.add(flWheel);

  const frWheel = createWheelAssembly(palette, {
    radius: WHEEL_R,
    width: WHEEL_W,
    treadCount: 24,
    lugCount: 6,
    sideSign: 1,
    treadStyle: "lug",
    name: "Wheel_FR",
  });
  frSteer.add(frWheel);

  const rlWheel = createWheelAssembly(palette, {
    radius: WHEEL_R,
    width: WHEEL_W,
    treadCount: 24,
    lugCount: 6,
    sideSign: -1,
    treadStyle: "lug",
    name: "Wheel_RL",
  });
  rlWheel.position.set(0, WHEEL_R, -TRACK * 0.5);
  root.add(rlWheel);

  const rrWheel = createWheelAssembly(palette, {
    radius: WHEEL_R,
    width: WHEEL_W,
    treadCount: 24,
    lugCount: 6,
    sideSign: 1,
    treadStyle: "lug",
    name: "Wheel_RR",
  });
  rrWheel.position.set(0, WHEEL_R, TRACK * 0.5);
  root.add(rrWheel);

  const wheels = [flWheel, frWheel, rlWheel, rrWheel];

  // -------------------------------------------------------------------------
  // Sprung Chassis, Cab, Bed & Details (compresses smoothly with q.load)
  // -------------------------------------------------------------------------
  const body = new THREE.Group();
  body.name = "SprungBody";
  root.add(body);

  // Heavy steel ladder frame rails & crossmembers
  for (const s of [-1, 1]) {
    addBox(body, 5.45, 0.14, 0.085, palette.chassisSteel, {
      pos: [1.66, 0.58, s * 0.44],
    });
  }
  for (const cx of [-0.95, 0.4, 1.85, 3.25, 4.35]) {
    addBox(body, 0.12, 0.11, 0.88, palette.chassisSteel, { pos: [cx, 0.58, 0] });
  }
  // Exhaust pipe & muffler exiting right rear behind tire
  addCyl(body, 0.09, 0.09, 0.7, 10, palette.gunmetal, {
    axis: "x",
    pos: [1.2, 0.48, 0.3],
    castShadow: false,
  });
  addCyl(body, 0.034, 0.034, 0.82, 10, palette.chrome, {
    axis: "z",
    pos: [-0.72, 0.46, 0.62],
    rot: [0, 0.35, 0],
    castShadow: false,
  });

  // ---- Crew Cab Lower Body & Front Clip ----
  // Lower cab tub (rocker to beltline)
  addBox(body, 2.22, 0.78, 1.98, palette.whitePaint, { pos: [2.14, 1.03, 0] });
  // Lower dark charcoal rocker & safety orange fleet stripe along cab
  addBox(body, 2.24, 0.14, 2.0, palette.darkSlate, { pos: [2.14, 0.71, 0] });
  addBox(body, 2.24, 0.065, 2.005, palette.amberOrange, { pos: [2.14, 0.82, 0] });

  // Front fenders & sculpted hood (clearing front wheel well X=3.18..4.18)
  addBox(body, 1.38, 0.52, 1.96, palette.whitePaint, { pos: [3.86, 1.18, 0] });
  // Front corner noses ahead of wheel well
  addBox(body, 0.4, 0.46, 1.96, palette.whitePaint, { pos: [4.38, 0.9, 0] });
  // Hood raised power dome
  const hoodProfile = createExtrudedProfile(
    [
      [3.16, 1.43],
      [4.52, 1.36],
      [4.56, 1.41],
      [3.2, 1.5],
    ],
    1.28,
    { bevelSize: 0.014, bevelThickness: 0.014 }
  );
  addMesh(body, hoodProfile, palette.whitePaint);

  // Sculpted wheel-arch fender flares (front & rear)
  const archProfile = createExtrudedProfile(
    [
      [-0.56, 0.0],
      [-0.45, 0.29],
      [-0.22, 0.41],
      [0.22, 0.41],
      [0.45, 0.29],
      [0.56, 0.0],
      [0.46, 0.0],
      [0.37, 0.23],
      [0.18, 0.33],
      [-0.18, 0.33],
      [-0.37, 0.23],
      [-0.46, 0.0],
    ],
    0.1,
    { bevelSize: 0.008, bevelThickness: 0.008 }
  );
  for (const ax of [0, WHEELBASE]) {
    for (const s of [-1, 1]) {
      addMesh(body, archProfile, palette.darkSlate, {
        pos: [ax, 0.62, s * 0.99],
      });
    }
  }

  // Rubber hangers can swing rearward over a small fold in the ground.
  const mudflaps = [];
  for (const [mx, my] of [
    [-0.52, 0.34],
    [WHEELBASE - 0.52, 0.34],
  ]) {
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(mx, my + 0.16, s * 0.87);
      body.add(pivot);
      mudflaps.push(pivot);
      addBox(pivot, 0.025, 0.32, 0.32, palette.rubberDark, {
        pos: [0, -0.16, 0],
        castShadow: false,
      });
    }
  }

  // Side diamond-plate running boards / cab steps
  for (const s of [-1, 1]) {
    addBox(body, 2.02, 0.055, 0.22, palette.darkSlate, { pos: [2.14, 0.54, s * 1.05] });
    addBox(body, 1.92, 0.016, 0.17, palette.diamondPlate, {
      pos: [2.14, 0.575, s * 1.06],
      castShadow: false,
    });
    // Step brackets
    for (const bx of [1.45, 2.14, 2.82]) {
      addBox(body, 0.08, 0.12, 0.22, palette.chassisSteel, {
        pos: [bx, 0.54, s * 0.88],
        castShadow: false,
      });
    }
  }

  // ---- Cab Greenhouse, Glazing & Visible Interior ----
  // Interior floor, dash, steering column & 2 rows of seats
  addBox(body, 1.88, 0.08, 1.66, palette.interiorDark, { pos: [2.12, 0.92, 0], castShadow: false });
  addBox(body, 0.44, 0.34, 1.62, palette.interiorDark, { pos: [2.84, 1.24, 0], castShadow: false });
  // Steering wheel (right-hand service cab = +Z)
  addCyl(body, 0.022, 0.022, 0.28, 8, palette.darkSlate, {
    axis: "x",
    pos: [2.62, 1.38, 0.44],
    rot: [0, 0, -0.35],
    castShadow: false,
  });
  addMesh(body, new THREE.TorusGeometry(0.16, 0.018, 8, 16), palette.rubberDark, {
    pos: [2.5, 1.42, 0.44],
    rot: [0, Math.PI * 0.5, 0.35],
    castShadow: false,
  });
  // Front bucket seats + rear crew bench
  for (const sz of [-0.44, 0.44]) {
    addBox(body, 0.46, 0.12, 0.5, palette.seatFabric, { pos: [2.24, 1.08, sz], castShadow: false });
    addBox(body, 0.12, 0.56, 0.48, palette.seatFabric, {
      pos: [2.02, 1.38, sz],
      rot: [0, 0, 0.16],
      castShadow: false,
    });
    addBox(body, 0.1, 0.18, 0.24, palette.seatFabric, { pos: [1.97, 1.72, sz], castShadow: false });
  }
  addBox(body, 0.44, 0.12, 1.48, palette.seatFabric, { pos: [1.46, 1.08, 0], castShadow: false });
  addBox(body, 0.12, 0.54, 1.48, palette.seatFabric, {
    pos: [1.24, 1.37, 0],
    rot: [0, 0, 0.12],
    castShadow: false,
  });

  // Cab roof cap
  const roofGeom = createExtrudedProfile(
    [
      [1.06, 1.89],
      [2.82, 1.89],
      [2.88, 1.94],
      [1.12, 1.96],
    ],
    1.76,
    { bevelSize: 0.02, bevelThickness: 0.02 }
  );
  addMesh(body, roofGeom, cream);

  // Cab rear bulkhead solid wall around rear window
  addBox(body, 0.12, 0.52, 1.82, palette.whitePaint, { pos: [1.1, 1.65, 0] });
  addBox(body, 0.04, 0.36, 1.24, palette.glass, { pos: [1.045, 1.68, 0], castShadow: false });

  // A-pillars (sloped), B-pillars (blackout), C-pillars
  for (const s of [-1, 1]) {
    // A-pillar
    addBox(body, 0.09, 0.62, 0.09, palette.whitePaint, {
      pos: [3.01, 1.66, s * 0.86],
      rot: [0, 0, 0.52],
    });
    // B-pillar blackout
    addBox(body, 0.14, 0.52, 0.07, palette.darkSlate, {
      pos: [2.06, 1.66, s * 0.89],
    });
    // C-pillar
    addBox(body, 0.16, 0.52, 0.09, palette.whitePaint, {
      pos: [1.14, 1.66, s * 0.88],
    });
    // Roof side drip rail trim
    addBox(body, 1.84, 0.045, 0.07, palette.whitePaint, {
      pos: [1.98, 1.9, s * 0.87],
    });
    // Side window glazing (front & rear doors)
    addBox(body, 0.82, 0.44, 0.03, palette.glass, {
      pos: [2.52, 1.65, s * 0.905],
      castShadow: false,
    });
    addBox(body, 0.78, 0.44, 0.03, palette.glass, {
      pos: [1.62, 1.65, s * 0.905],
      castShadow: false,
    });

    // Door seam reveals & handles
    for (const dx of [1.18, 2.06, 3.12]) {
      addBox(body, 0.014, 0.72, 0.012, palette.darkSlate, {
        pos: [dx, 1.05, s * 0.992],
        castShadow: false,
      });
    }
    for (const hx of [2.22, 1.34]) {
      addBox(body, 0.14, 0.042, 0.04, palette.darkSlate, {
        pos: [hx, 1.24, s * 1.005],
        castShadow: false,
      });
    }

    // Livery graphic panel on front cab doors
    addBox(body, 0.82, 0.4, 0.01, liveryMat, {
      pos: [2.6, 1.08, s * 0.996],
      castShadow: false,
    });

    // Dual-arm tow mirrors
    const mirror = createTowMirror(palette, { sideSign: s, heavyDuty: false });
    mirror.position.set(2.88, 1.46, s * 0.96);
    body.add(mirror);
  }

  // Sloped windshield glass + wiper blades
  addBox(body, 0.035, 0.62, 1.68, palette.glass, {
    pos: [3.02, 1.66, 0],
    rot: [0, 0, 0.52],
    castShadow: false,
  });
  for (const wz of [-0.32, 0.24]) {
    addBox(body, 0.02, 0.02, 0.54, palette.rubberDark, {
      pos: [3.18, 1.43, wz],
      rot: [0, 0.12, 0],
      castShadow: false,
    });
  }

  // ---- Headache Rack & Roof Amber LED Lightbar ----
  const lightbar = createRoofLightbar(palette, { width: 1.08 });
  lightbar.position.set(1.62, 1.95, 0);
  body.add(lightbar);
  lightbar.name = "Amber lightbar";
  const flash = lightbar.children.filter(m => m.material === palette.amberLens);
  for (const [i, lens] of flash.entries()) {
    lens.name = "Lightbar " + i;
    lens.material = lens.material.clone();
  }

  // Heavy black tubular headache rack right behind cab
  for (const s of [-1, 1]) {
    addBox(body, 0.075, 0.64, 0.075, palette.darkSlate, { pos: [0.96, 1.72, s * 0.88] });
  }
  addBox(body, 0.075, 0.075, 1.84, palette.darkSlate, { pos: [0.96, 2.02, 0] });
  addBox(body, 0.06, 0.05, 1.76, palette.darkSlate, { pos: [0.96, 1.48, 0] });
  // Vertical window-guard bars
  for (let i = -5; i <= 5; i++) {
    addBox(body, 0.022, 0.5, 0.022, palette.gunmetal, {
      pos: [0.96, 1.75, i * 0.14],
      castShadow: false,
    });
  }
  // Rear-facing LED bed work floodlights on headache rack
  for (const s of [-1, 1]) {
    addBox(body, 0.07, 0.08, 0.14, palette.darkSlate, { pos: [0.9, 2.08, s * 0.68], castShadow: false });
    addBox(body, 0.014, 0.06, 0.11, palette.headlight, { pos: [0.86, 2.08, s * 0.68], castShadow: false });
  }

  // ---- Front Grille, Bumper, Tow Hooks & LED Headlight Clusters ----
  // Recessed dark grille opening + 3D horizontal chrome/gunmetal bars
  addBox(body, 0.06, 0.44, 1.24, palette.darkSlate, { pos: [4.56, 1.13, 0] });
  for (let g = 0; g < 3; g++) {
    addBox(body, 0.075, 0.048, 1.2, palette.gunmetal, {
      pos: [4.585, 0.99 + g * 0.135, 0],
      castShadow: false,
    });
  }
  // Center MWX emblem block (original hex-badge silhouette)
  addBox(body, 0.06, 0.12, 0.28, palette.amberOrange, { pos: [4.6, 1.13, 0], castShadow: false });
  addBox(body, 0.068, 0.07, 0.2, palette.darkSlate, { pos: [4.602, 1.13, 0], castShadow: false });

  // Multi-element LED headlights (projector + C-DRL + amber turn marker)
  for (const s of [-1, 1]) {
    addBox(body, 0.07, 0.34, 0.3, palette.darkSlate, { pos: [4.56, 1.16, s * 0.8], castShadow: false });
    addBox(body, 0.025, 0.14, 0.19, palette.headlight, { pos: [4.59, 1.18, s * 0.78], castShadow: false });
    addBox(body, 0.025, 0.032, 0.26, palette.drl, { pos: [4.595, 1.29, s * 0.8], castShadow: false });
    addBox(body, 0.025, 0.12, 0.07, palette.amberLens, { pos: [4.59, 1.13, s * 0.91], castShadow: false });
  }

  // Heavy-duty matte gunmetal steel front bumper, skid plate, tow hooks & fog lamps
  addBox(body, 0.26, 0.28, 2.06, palette.darkSlate, { pos: [4.58, 0.72, 0] });
  addBox(body, 0.18, 0.14, 1.1, palette.gunmetal, {
    pos: [4.46, 0.52, 0],
    rot: [0, 0, 0.45],
    castShadow: false,
  });
  for (const s of [-1, 1]) {
    // Recovery tow shackles
    addMesh(body, new THREE.TorusGeometry(0.055, 0.018, 8, 12), palette.amberOrange, {
      pos: [4.72, 0.7, s * 0.44],
      rot: [Math.PI * 0.5, 0, 0],
      castShadow: false,
    });
    // Fog lamps
    addBox(body, 0.025, 0.09, 0.14, palette.headlight, { pos: [4.71, 0.73, s * 0.76], castShadow: false });
  }
  addBox(body, 0.016, 0.15, 0.3, plateMat, { pos: [4.715, 0.71, 0], castShadow: false });

  // ---- Pickup Cargo Bed ----
  // Bed spans X = -1.16 to +0.94 (length 2.10 m), floor Y = 0.86, wall top Y = 1.43
  addBox(body, 2.08, 0.06, 1.72, palette.bedLiner, { pos: [-0.1, 0.84, 0] });
  // Front bed bulkhead
  addBox(body, 0.08, 0.58, 1.94, palette.whitePaint, { pos: [0.92, 1.14, 0] });
  addBox(body, 0.02, 0.52, 1.66, palette.bedLiner, { pos: [0.875, 1.14, 0], castShadow: false });

  // Left & right bed outer fenders + inner bedliner walls + wheel well humps
  for (const s of [-1, 1]) {
    // Upper bed wall running full length above wheel cutout
    addBox(body, 2.1, 0.45, 0.19, palette.whitePaint, { pos: [-0.11, 1.2, s * 0.9] });
    // Rear lower quarter panel behind wheel well
    addBox(body, 0.64, 0.34, 0.19, palette.whitePaint, { pos: [-0.84, 0.82, s * 0.9] });
    // Front lower quarter panel ahead of wheel well
    addBox(body, 0.44, 0.34, 0.19, palette.whitePaint, { pos: [0.72, 0.82, s * 0.9] });
    // Matching dark rocker & amber fleet stripe
    addBox(body, 0.64, 0.12, 0.205, palette.darkSlate, { pos: [-0.84, 0.71, s * 0.9] });
    addBox(body, 0.44, 0.12, 0.205, palette.darkSlate, { pos: [0.72, 0.71, s * 0.9] });
    addBox(body, 0.64, 0.065, 0.208, palette.amberOrange, { pos: [-0.84, 0.82, s * 0.9] });
    addBox(body, 0.44, 0.065, 0.208, palette.amberOrange, { pos: [0.72, 0.82, s * 0.9] });

    // Top bed rail cap (black composite)
    addBox(body, 2.12, 0.04, 0.21, palette.darkSlate, { pos: [-0.11, 1.435, s * 0.9] });
    // Inner bedliner side wall
    addBox(body, 2.02, 0.56, 0.025, palette.bedLiner, { pos: [-0.1, 1.15, s * 0.805], castShadow: false });
    // Interior wheel-well hump inside bed
    addBox(body, 0.92, 0.26, 0.24, palette.bedLiner, { pos: [0.0, 0.99, s * 0.68], castShadow: false });
    // Tie-down cleat loops inside bed corners
    for (const cx of [-0.98, 0.76]) {
      addMesh(body, new THREE.TorusGeometry(0.032, 0.009, 6, 10), palette.gunmetal, {
        pos: [cx, 0.98, s * 0.78],
        rot: [0, Math.PI * 0.5, 0],
        castShadow: false,
      });
    }

    // Rear taillight clusters
    addBox(body, 0.07, 0.38, 0.18, palette.darkSlate, { pos: [-1.14, 1.15, s * 0.89], castShadow: false });
    addBox(body, 0.022, 0.19, 0.14, palette.taillight, { pos: [-1.175, 1.22, s * 0.89], castShadow: false });
    addBox(body, 0.022, 0.08, 0.14, palette.amberLens, { pos: [-1.175, 1.07, s * 0.89], castShadow: false });
    addBox(body, 0.022, 0.06, 0.12, palette.reverseLens, { pos: [-1.175, 0.99, s * 0.89], castShadow: false });
  }

  // Fuel filler door on left rear quarter (-Z)
  addBox(body, 0.19, 0.16, 0.012, palette.gunmetal, { pos: [0.56, 1.16, -1.0], castShadow: false });

  // Rear step bumper, hitch receiver & license plate
  addBox(body, 0.22, 0.22, 2.02, palette.darkSlate, { pos: [-1.2, 0.68, 0] });
  addBox(body, 0.16, 0.025, 1.02, palette.diamondPlate, { pos: [-1.23, 0.795, 0], castShadow: false });
  // Class IV receiver hitch + pin
  addBox(body, 0.18, 0.09, 0.09, palette.chassisSteel, { pos: [-1.26, 0.54, 0] });
  addBox(body, 0.016, 0.15, 0.3, plateMat, { pos: [-1.315, 0.68, 0], castShadow: false });
  // Rear corner hazard accents
  for (const s of [-1, 1]) {
    addBox(body, 0.016, 0.1, 0.24, palette.hazard, { pos: [-1.315, 0.68, s * 0.78], castShadow: false });
  }

  // -------------------------------------------------------------------------
  // Articulated Tailgate (q.tailgate: 0 closed -> 1 flat 90° down)
  // -------------------------------------------------------------------------
  const TAILGATE_X = -1.14;
  const TAILGATE_Y = 0.85;
  const tailgatePivot = new THREE.Group();
  tailgatePivot.name = "TailgatePivot";
  tailgatePivot.position.set(TAILGATE_X, TAILGATE_Y, 0);
  body.add(tailgatePivot);

  // Hinge pins at bottom corners
  for (const s of [-1, 1]) {
    createPinJoint(tailgatePivot, {
      pos: [0, 0.01, s * 0.76],
      radius: 0.018,
      length: 0.08,
      pinMat: palette.zincPin,
      capMat: palette.darkSlate,
    });
  }

  // Main tailgate panel (extends upward from hinge +Y by 0.56 m)
  addBox(tailgatePivot, 0.08, 0.55, 1.56, palette.whitePaint, { pos: [0, 0.285, 0] });
  // Top black protective cap & inner bedliner face
  addBox(tailgatePivot, 0.095, 0.045, 1.58, palette.darkSlate, { pos: [0, 0.565, 0] });
  addBox(tailgatePivot, 0.018, 0.5, 1.5, palette.bedLiner, { pos: [0.042, 0.285, 0], castShadow: false });
  // Outer embossed recessed band, latch handle & backup camera bezel
  addBox(tailgatePivot, 0.018, 0.07, 1.48, palette.amberOrange, { pos: [-0.042, 0.14, 0], castShadow: false });
  addBox(tailgatePivot, 0.025, 0.09, 0.24, palette.darkSlate, { pos: [-0.048, 0.44, 0], castShadow: false });
  addCyl(tailgatePivot, 0.014, 0.014, 0.02, 8, palette.chrome, {
    axis: "x",
    pos: [-0.06, 0.43, 0.06],
    castShadow: false,
  });

  // Two-segment articulated tailgate support cables on both sides (stay connected 0..1)
  const CABLE_SEG_LEN = 0.278;
  const cablePairs = [];
  for (const s of [-1, 1]) {
    const seg1 = new THREE.Group();
    const seg2 = new THREE.Group();
    addCyl(seg1, 0.008, 0.008, CABLE_SEG_LEN, 6, palette.gunmetal, {
      axis: "x",
      pos: [CABLE_SEG_LEN * 0.5, 0, 0],
      castShadow: false,
    });
    addCyl(seg2, 0.008, 0.008, CABLE_SEG_LEN, 6, palette.gunmetal, {
      axis: "x",
      pos: [CABLE_SEG_LEN * 0.5, 0, 0],
      castShadow: false,
    });
    // Anchor eyelets
    addCyl(body, 0.016, 0.016, 0.025, 8, palette.zincPin, {
      axis: "z",
      pos: [-1.12, 1.24, s * 0.77],
      castShadow: false,
    });
    body.add(seg1, seg2);
    cablePairs.push({ side: s, seg1, seg2 });
  }

  // -------------------------------------------------------------------------
  // Deterministic Update (zero per-call allocations)
  // -------------------------------------------------------------------------
  const anchorA = new THREE.Vector2(-1.12, 1.24);
  const anchorB = new THREE.Vector2();
  const mid = new THREE.Vector2();
  const knee = new THREE.Vector2();

  function update(q = {}) {
    const state = q || {};
    const tailgate = clamp01(state.tailgate ?? 0);
    const load = clamp01(state.load ?? 0);
    const { left, right } = ackermannAngles(state.steer ?? 0, WHEELBASE, TRACK, MAX_STEER);

    // Front wheel steering
    flSteer.rotation.y = left;
    frSteer.rotation.y = right;

    // Suspension squat & slight nose-up pitch under payload
    const rearDrop = 0.072 * load;
    const frontDrop = 0.016 * load;
    body.position.y = -rearDrop;
    body.rotation.z = (rearDrop - frontDrop) / WHEELBASE;

    // Tailgate hinge (+Z rotation lowers upright tailgate cleanly backward to -X)
    const tgAngle = tailgate * (Math.PI * 0.5);
    tailgatePivot.rotation.z = tgAngle;

    // Update two-segment folding tailgate cables (always anchored at both ends)
    const bx = TAILGATE_X - 0.36 * Math.sin(tgAngle);
    const by = TAILGATE_Y + 0.36 * Math.cos(tgAngle);
    anchorB.set(bx, by);
    const dx = anchorB.x - anchorA.x;
    const dy = anchorB.y - anchorA.y;
    const dist = Math.hypot(dx, dy);
    const halfD = dist * 0.5;
    const sag = Math.sqrt(Math.max(0, CABLE_SEG_LEN * CABLE_SEG_LEN - halfD * halfD));
    const invD = dist > 1e-5 ? 1 / dist : 0;
    const ux = dx * invD;
    const uy = dy * invD;
    // Normal pointing inward (+X forward into bed slot)
    const nx = -uy;
    const ny = ux;
    mid.set((anchorA.x + anchorB.x) * 0.5, (anchorA.y + anchorB.y) * 0.5);
    knee.set(mid.x + nx * sag, mid.y + ny * sag);

    const a1 = Math.atan2(knee.y - anchorA.y, knee.x - anchorA.x);
    const a2 = Math.atan2(anchorB.y - knee.y, anchorB.x - knee.x);
    const showCables = tailgate > 0.015;
    for (let i = 0; i < cablePairs.length; i++) {
      const { side, seg1, seg2 } = cablePairs[i];
      const z = side * 0.77;
      seg1.visible = showCables;
      seg2.visible = showCables;
      {
        seg1.position.set(anchorA.x, anchorA.y, z);
        seg1.rotation.z = a1;
        seg2.position.set(knee.x, knee.y, z);
        seg2.rotation.z = a2;
      }
    }

  }

  update({});

  return {
    root,
    update,
    wheels,
    platform: null,
    brake: palette.taillight,
    reverse: palette.reverseLens,
    joints: {body, flSteer, frSteer, tailgatePivot, cablePairs, axles, mudflaps},
    flash: flash.map(lens => lens.material),
  };
}
