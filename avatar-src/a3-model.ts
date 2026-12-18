// Right of Way · rung A3 test model: a crew room, a corridor and a washroom, built with the kernel's own commands
// (create_level, add_architecture), as world.ts builds the yard. The stair is PLAIN DATA: the kernel has no stair kind
// (KNOWN_COMPONENT_CATEGORIES: furniture, casework, ceiling, floor_finish, curtain_panel, mullion, footing).
//
// Coordinates are wall CENTRE LINES (the kernel authors walls by centre line), mm, x east, y north. Walls are 150 mm
// (game rule, as world.ts's offices), so the brief's rectangles give these clear (face to face) sizes:
//   crew room  0..4500 × 0..3800  → 4350 × 3650 clear
//   corridor   4500..5700         → 1050 clear (open to the bay at its south end, closed at the north)
//   washroom   5700..7700 × 0..3800 → 1850 × 3650 clear
// The bay floor lies south (y < 0) and west (x < 0). The mezzanine (+3000) sits over the rooms; ST1 climbs to it
// along the crew room's west side.
import { DEFAULT_SETTINGS, executeCommand, withUpgradePolicy, type Command, type ModelState, type Revision } from "../../../moves-answer/packages/bim-kernel/src/index";
import type { ChairStair, SceneOptions } from "../avatar/wheelchair";

export const G0 = "a3-ground", M1 = "a3-mezzanine";
export const WALL_T = 150, WALL_H = 2850;
/** 17 risers to +3000: 3000 / 17 = 176.47 mm each (the brief's "176" rounded). Tread 280 (game rule). */
export const ST1: ChairStair = { id: "ST1", label: "Stair to the mezzanine (plain data)", foot: { x: -900, y: -4480 }, ascentDeg: 90, width: 1200, risers: 17, riserMm: 3000 / 17, treadMm: 280 };
/** How the doors hang (the kernel's Opening has no hinge or swing): D1 hinged on its west jamb, swinging into the crew
 * room; D2 hinged on its north jamb, swinging into the washroom. Game rule. */
export const DOORS: SceneOptions["doors"] = { D1: { hinge: "start", swing: "left" }, D2: { hinge: "end", swing: "right" } };

function run(model: ModelState, commands: readonly Command[]): ModelState {
  return withUpgradePolicy(() => true, () => {
    let m = model;
    for (const c of commands) { const r = executeCommand(m, c); if (!r.ok) throw new Error(`${c.type}: ${r.error.code} ${r.error.message}`); m = r.model; }
    return m;
  });
}
const P = (x: number, y: number) => ({ x, y });
const rect = (x0: number, y0: number, x1: number, y1: number) => [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)];

/** The test model. corridorEastX moves the corridor / washroom wall (5700 by default; 5850 gives a 1200 mm clear corridor). */
export function buildA3Model(opts: { corridorEastX?: number } = {}): ModelState {
  const ce = opts.corridorEastX ?? 5700;
  const w = (wallId: string, x0: number, y0: number, x1: number, y1: number, wallType: string) => ({ wallId, start: P(x0, y0), end: P(x1, y1), thicknessMm: WALL_T, heightMm: WALL_H, wallType });
  const walls = [
    w("crew-s", 0, 0, 4500, 0, "Crew room · south wall"),
    w("crew-w", 0, 0, 0, 3800, "Crew room · west wall"),
    w("crew-n", 0, 3800, 4500, 3800, "Crew room · north wall"),
    w("crew-e", 4500, 0, 4500, 3800, "Crew room / corridor wall"),
    w("corr-e", ce, 0, ce, 3800, "Corridor / washroom wall"),
    w("corr-n", 4500, 3800, ce, 3800, "Corridor · north end"),
    w("wash-s", ce, 0, 7700, 0, "Washroom · south wall"),
    w("wash-e", 7700, 0, 7700, 3800, "Washroom · east wall"),
    w("wash-n", ce, 3800, 7700, 3800, "Washroom · north wall"),
  ];
  const openings = [
    { openingId: "a3-d1", wallId: "crew-s", kind: "door" as const, offsetMm: 2250, widthMm: 915, mark: "D1" },
    { openingId: "a3-d2", wallId: "corr-e", kind: "door" as const, offsetMm: 2000, widthMm: 810, mark: "D2" },
    { openingId: "a3-w1", wallId: "crew-w", kind: "window" as const, offsetMm: 1900, widthMm: 1500, heightMm: 1200, mark: "W1" },
  ];
  const rooms = [
    { roomId: "a3-crew", number: "C-01", name: "Crew room", outline: rect(0, 0, 4500, 3800) },
    { roomId: "a3-corr", number: "C-02", name: "Corridor", outline: rect(4500, 0, ce, 3800) },
    { roomId: "a3-wash", number: "C-03", name: "Washroom", outline: rect(ce, 0, 7700, 3800) },
  ];
  // Lockers along the north wall, a bench along the east wall (plan sizes as the Dot R1 shed: 550-deep lockers, a 1700 bench).
  const casework = [
    { componentId: "a3-lockers", typeName: "Crew lockers", position: P(1200, 3800 - WALL_T / 2 - 275), size: P(1800, 550) },
    { componentId: "a3-bench", typeName: "Crew bench", position: P(4500 - WALL_T / 2 - 200, 2450), size: P(400, 1700) },
  ];
  const empty: ModelState = { modelId: "right-of-way-a3", revision: 0 as Revision, elements: {}, connections: [], settings: DEFAULT_SETTINGS };
  return run(empty, [
    { type: "create_level", levelId: G0, name: "Ground", elevationMm: 0 } as Command,
    { type: "create_level", levelId: M1, name: "Mezzanine", elevationMm: 3000 } as Command,
    { type: "add_architecture", levelId: G0, walls, rooms, openings, casework } as Command,
    { type: "add_architecture", levelId: M1, walls: [], openings: [], casework: [], rooms: [{ roomId: "a3-mezz", number: "M-01", name: "Mezzanine store", outline: rect(-1500, 0, 7700, 3800) }] } as Command,
  ]);
}
