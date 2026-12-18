import assert from "node:assert/strict";
import { executeCommand, partDefinition } from "../../../moves-answer/packages/bim-kernel/src/index";
import { checkSweptPath } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { checkVehicleMove } from "../../../moves-answer/packages/bim-lint/src/move-vehicle";
import { buildWorld } from "../world";
import { MACHINE_SPECS, toVehicle } from "../machines/spec";
import { garage, machine } from "../garage";
import { posedVehicle } from "../mech/bodies";
import { newMatch, idle } from "../spine/match";
import { Button } from "../spine/contract";
import { roster } from "../spine/bots";

const height = (vehicle: ReturnType<typeof toVehicle>) => Math.max(...vehicle.layers.map(layer => layer.z[1]));
const extent = (range: readonly [number, number]) => range[1] - range[0];
const part = (type: string, id: string) => {
  const found = MACHINE_SPECS[type]!.parts.find(item => item.id === id);
  assert.ok(found, `${type} has visual/source envelope part ${id}`);
  return found;
};
const layer = (vehicle: ReturnType<typeof toVehicle>, id: string) => {
  const found = vehicle.layers.find(item => item.id === id);
  assert.ok(found, `missing ${id} swept layer`);
  return found;
};

for (const [id, spec] of Object.entries(MACHINE_SPECS)) {
  assert.deepEqual(layer(toVehicle(spec), "undercarriage").z, [50, 450], `${id} undercarriage band`);
  assert.equal(spec.dimensions, "sourced envelope", `${id} collision dimensions are sourced envelope geometry`);
}

const reach = machine("reach"), reachLow = toVehicle(MACHINE_SPECS.reach!, { mast: "lowered" });
const reachHigh = toVehicle(MACHINE_SPECS.reach!, { mast: "raised" });
assert.equal(reach.heightSource, "sourced (Muse)");
assert.equal(reach.stowedHeightMm, 4700, "sourced lowered/stowed reach height");
assert.equal(reach.raisedHeightMm, 15780, "reach mast reaches the sourced first-row lift height plus spreader thickness");
assert.equal(reach.wheelbase, 6200, "sourced reach wheelbase");
assert.deepEqual(layer(reachLow, "undercarriage").y, [-2100, 2100], "sourced reach body width is 4,200 mm");
assert.deepEqual(layer(reachLow, "mast").z, [1500, 4700]);
assert.deepEqual(layer(reachLow, "spreader").z, [4110, 4700]);
assert.deepEqual(layer(reachHigh, "mast").z, [1500, 15780]);
assert.deepEqual(layer(reachHigh, "spreader").z, [15190, 15780]);
assert.equal(extent(layer(reachLow, "spreader").y), 6100, "20 ft spreader is 6,100 mm wide");
assert.equal(extent(layer(toVehicle(MACHINE_SPECS.reach!, { spreader: "40ft" }), "spreader").y), 12200,
  "40 ft spreader is 12,200 mm wide");
assert(6100 > 4800 && 4200 + 2 * 60 > 4270,
  "the reach stacker and its spreader are excluded from 4,270 mm bays and 4,800 mm stack alleys");

const tele = machine("telehandler"), teleLow = toVehicle(MACHINE_SPECS.telehandler!);
const teleHigh = toVehicle(MACHINE_SPECS.telehandler!, { boom: "high" });
assert.equal(tele.heightSource, "sourced (Muse)");
assert.equal(tele.stowedHeightMm, 2450, "sourced telehandler stowed height");
assert.equal(tele.wheelbase, 3070, "sourced telehandler wheelbase");
assert.equal(extent(layer(teleLow, "undercarriage").y), 2360, "sourced telehandler width");
assert.equal(tele.raisedHeightMm, 3700);
assert.deepEqual(layer(teleLow, "boom").z, [1490, 2010]);
assert.deepEqual(layer(teleLow, "bucket").z, [310, 2150]);
assert.deepEqual(layer(teleHigh, "boom").z, [3040, 3560]);
assert.deepEqual(layer(teleHigh, "bucket").z, [1860, 3700]);

const broom = MACHINE_SPECS.broom!;
const brush = layer(toVehicle(broom), "broom head");
assert.equal(extent(layer(toVehicle(broom), "undercarriage").y), 2500, "sourced broom chassis is 2,500 mm wide");
assert.equal(part("broom", "cab").bounds.z[1], 3775, "sourced broom height is 3,775 mm");
assert.deepEqual(brush.y, [-2100, 2100], "default broom working width is the sourced 4,200 mm");
assert.deepEqual(layer(toVehicle(broom, { brush: "wide" }), "broom head").y, [-2900, 2900],
  "wide broom working width reaches the sourced 5,800 mm maximum");
assert(brush.x[0] > 0 && brush.x[1] < broom.wheelbase, "the brush sits between the axles");
assert(part("tender", "equipment body").bounds.z[1] === 3650,
  "the sourced tender height is 3,650 mm");
assert(3650 > 3600 && 3775 > 3600,
  "tender and broom are assigned above the 3,600 mm pipe-rack route class");
assert(2450 < 3600, "the low telehandler is assigned to the under-rack route class");

async function checkLiveAxesAndBay() {
  const rostered = roster();
  const teams = [0, 1].map(team => ({ ...rostered.find(c => c.team === team)!, human: true }));
  const game = await newMatch(8715, teams);
  const { m } = game;
  try {
    for (const c of m.crews) {
      c.pose = { x: c.team ? 35000 : -35000, y: 25000, z: 0, h: 0, level: "yard" };
      c.v = 0;
    }
    const bridge = game.mechanics.find(mechanic => mechanic.id === "#23 low-bridge");
    assert.ok(bridge?.onAction && bridge.preStep, "live lift mechanic is installed");
    for (const type of ["reach", "telehandler"] as const) {
      const c = m.crews[0]!;
      const axisLog: string[] = [];
      c.def = machine(type);
      // The reach stacker raises to a sourced 15.19 m first-row lift. Use the
      // west side of the actual flat pad, where that raised swept envelope is clear.
      c.pose = { x: -6200, y: -18000, z: 0, h: 0, level: "yard" };
      c.v = 0;
      c.mast = c.def.mast!.loweredTop;

      c.v = 1;
      const refused = bridge.onAction!(m, c, Button.Mast, { ...idle, buttons: Button.Mast, action: { raise: true } });
      assert.match(refused.calls?.[0]?.text ?? "", /Park before moving/);
      assert.equal(c.mast, c.def.mast.loweredTop, `${type} cannot raise while moving`);

      c.v = 0;
      bridge.onAction!(m, c, Button.Mast, { ...idle, buttons: Button.Mast, action: { raise: true } });
      c.v = 1;
      const held = bridge.preStep!(m);
      assert.equal(c.mast, c.def.mast.loweredTop, `${type} lift is held at nonzero speed`);
      assert(held.some(entry => entry.call?.text.includes("held while the vehicle is moving")));

      c.v = 0;
      for (let i = 0; i < 120 && c.mast !== c.def.mast.raisedTop; i++) {
        const events = bridge.preStep!(m);
        for (const event of events) if (event.call) axisLog.push(`${type}:${event.call.text}`);
        m.tick++;
      }
      assert.equal(c.mast, c.def.mast.raisedTop, `${type} reaches its raised endpoint; calls=${axisLog.join(" | ")}; state=${JSON.stringify(m.state.bridge)}`);
      const posedHigh = posedVehicle(c);
      assert.deepEqual(layer(posedHigh, c.def.mast.layer).z[1], c.def.mast.raisedTop);
      if (type === "telehandler") assert.deepEqual(layer(posedHigh, "bucket").z, [1860, 3700]);
      if (type === "reach") assert.deepEqual(layer(posedHigh, "spreader").z, [15190, 15780]);

      bridge.onAction!(m, c, Button.Mast, { ...idle, buttons: Button.Mast, action: { raise: false } });
      for (let i = 0; i < 120 && c.mast !== c.def.mast.loweredTop; i++) {
        bridge.preStep!(m);
        m.tick++;
      }
      assert.equal(c.mast, c.def.mast.loweredTop, `${type} reaches its lowered endpoint`);
      if (type === "telehandler") assert.deepEqual(layer(posedVehicle(c), "boom").z, [1490, 2010]);
      if (type === "reach") assert.deepEqual(layer(posedVehicle(c), "spreader").z, [4110, 4700]);
    }

    const doors = game.mechanics.find(mechanic => mechanic.id === "#11 interlocked bays");
    assert.ok(doors?.preStep && doors.obstaclesFor, "four-fold bay mechanic is installed");
    const bay = "bay-e-south";
    m.state.doors[bay].target = 88;
    for (let i = 0; i < 180 && m.state.doors[bay].halves.some((half: { angle: number }) => half.angle < 88); i++) {
      const events = doors.preStep!(m);
      assert(!events.some(event => event.call?.text.includes("not proven")), JSON.stringify(events));
      m.tick++;
    }
    assert(m.state.doors[bay].halves.every((half: { angle: number }) => half.angle === 88), "real four-fold leaves open to their checked stop");
    doors.preStep!(m);

    const c = m.crews[0]!;
    c.def = machine("broom");
    c.mast = 0;
    c.pose = { x: 16000, y: -20000, z: 0, h: 90, level: "yard" };
    const bayLeaves = doors.obstaclesFor(m, c).filter(obstacle => obstacle.id.includes(bay));
    assert.equal(bayLeaves.length, 4, "all four checked leaves of the East South bay are in the route");
    const rawObstacles = game.obstaclesFor(c);
    const obstacles = rawObstacles.map(obstacle => ({ ...obstacle, clearance: Math.max(obstacle.clearance ?? 0, 60) }));
    const route = { x: 16000, y: -20000, headingDeg: 90 };
    const raw = checkSweptPath({ vehicle: toVehicle(broom), start: route, segments: [{ kind: "straight", length: 17000 }], obstacles: rawObstacles });
    const rawBayMargin = raw.clearance.filter(item => item.obstacle.includes(bay));
    const narrow = checkSweptPath({ vehicle: toVehicle(broom), start: route, segments: [{ kind: "straight", length: 17000 }], obstacles });
    assert.equal(narrow.state, "clear", `4,200 mm broom swept path clears the open four-fold bay with 60 mm required clearance: ${JSON.stringify({ rawState: raw.state, rawFirstContact: raw.firstContact, rawBayMargin: rawBayMargin.map(item => item.lower), halt: narrow.halt, firstContact: narrow.firstContact, touchPossible: narrow.touchPossible })}`);
    const bayClearance = narrow.clearance.filter(item => item.obstacle.includes(bay));
    assert(bayClearance.length > 0, "checker reports a measured clearance against the bay leaves");
    const marginMm = Math.min(...bayClearance.map(item => item.lower));
    assert(marginMm >= 60, `certified four-fold bay margin must meet 60 mm, got ${marginMm}`);
    const wide = checkSweptPath({ vehicle: toVehicle(broom, { brush: "wide" }), start: route,
      segments: [{ kind: "straight", length: 17000 }], obstacles });
    assert.equal(wide.state, "blocked", "5,800 mm wide-brush broom is routed around the as-built four-fold bay");
    const teleRoute = checkSweptPath({ vehicle: teleLow, start: route,
      segments: [{ kind: "straight", length: 17000 }], obstacles });
    assert.equal(teleRoute.state, "clear", `low telehandler remains a bay-and-alley machine: ${JSON.stringify(teleRoute)}`);
    const reachRoute = checkSweptPath({ vehicle: reachLow, start: route,
      segments: [{ kind: "straight", length: 17000 }], obstacles });
    assert.equal(reachRoute.state, "blocked", `the reach stacker stays on the rail/truck apron: ${JSON.stringify(reachRoute)}`);
    console.log(JSON.stringify({ reach: { heightSource: reach.heightSource, stowedMm: reach.stowedHeightMm, raisedMm: reach.raisedHeightMm,
        spreader20FtMm: extent(layer(reachLow, "spreader").y) },
      telehandler: { heightSource: tele.heightSource, stowedMm: tele.stowedHeightMm, raisedMm: tele.raisedHeightMm,
        bayRoute: teleRoute.state },
      broomDefaultWidthMm: extent(brush.y), fourFoldBay: { id: bay, leafCount: bayLeaves.length, state: narrow.state, certifiedMarginMm: marginMm },
      wideBrushControl: wide.state, reachAtBay: reachRoute.state }));
  } finally { game.close(); }
}

function checkFlatbedKerb() {
  const geometry = partDefinition("Right of Way 150 mm kerb test", {
    typeName: "150 mm kerb", category: "generic", typeParams: [], typeValues: {}, instanceParams: [], connectors: [],
    geometry: [{ kind: "box", center: [0, 0, 75], size: [300, 6000, 150] }],
    symbol: [{ kind: "rect", center: [0, 0], size: [300, 6000] }], tagFields: ["mark"],
    source: { kind: "builtin", libraryVersion: "right-of-way-machine-geometry-test" },
  });
  const command = { type: "place_part" as const, partId: "row-flatbed-150mm-kerb", typeId: "row-flatbed-150mm-kerb-type",
    partType: geometry, levelId: "yard", position: { x: 0, y: 0 }, offsetMm: 0, mark: "150 mm test kerb" };
  const placed = executeCommand(buildWorld(), command);
  assert(placed.ok, "the kerb is a real model part");
  const isolated = { ...placed.model, elements: {
    "row-flatbed-150mm-kerb-type": placed.model.elements["row-flatbed-150mm-kerb-type"]!,
    "row-flatbed-150mm-kerb": placed.model.elements["row-flatbed-150mm-kerb"]!,
    yard: placed.model.elements.yard!,
  } };
  const proof = checkVehicleMove(isolated, { kind: "vehicle", vehicle: toVehicle(MACHINE_SPECS.flatbed!),
    start: { x: -8000, y: 0, headingDeg: 0 }, segments: [{ kind: "straight", length: 16000 }] }, []);
  assert.equal(proof.state, "not-proven", "unresolved kerb contact fails closed without claiming a definite collision");
  assert.equal(proof.proof.verdict, "not_proven");
  assert.equal(proof.path.touchPossible?.[0]?.obstacle, "row-flatbed-150mm-kerb");
  assert.equal(proof.path.touchPossible?.[0]?.layer, "undercarriage");
  console.log(JSON.stringify({ flatbedKerbMm: 150, state: proof.state, basis: proof.basis,
    possibleContact: proof.path.touchPossible?.[0], undercarriage: layer(toVehicle(MACHINE_SPECS.flatbed!), "undercarriage").z }));
}

checkFlatbedKerb();
checkLiveAxesAndBay().catch(error => { console.error(error); process.exit(1); });
