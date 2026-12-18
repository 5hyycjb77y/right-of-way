import assert from "node:assert/strict";
import { MACHINE_SPECS, resolveParts, toVehicle, type MachinePart, type MachineSpec } from "../machines/spec";
import { machine } from "../garage";

function part(spec: MachineSpec, id: string): MachinePart {
  const found = resolveParts(spec).find(item => item.id === id);
  assert.ok(found, `${spec.type} has ${id}`);
  return found;
}
function layer(spec: MachineSpec, id: string, attachments: Record<string, string> = {}) {
  const found = toVehicle(spec, attachments).layers.find(item => item.id === id);
  assert.ok(found, `${spec.type} has swept layer ${id}`);
  return found;
}
const extent = (bounds: readonly [number, number]) => bounds[1] - bounds[0];
function reconstructedOuterTurnMm(spec: MachineSpec): number {
  const axleRadius = spec.wheelbase / Math.tan((spec.maxSteerDeg - 1) * Math.PI / 180);
  // Wheel cylinder bounds extend 150 mm beyond the tread on each side.
  return Math.hypot(axleRadius + spec.track / 2 + 150, spec.wheelbase);
}

for (const [id, spec] of Object.entries(MACHINE_SPECS)) {
  assert.equal(spec.dimensions, "sourced envelope", `${id} geometry is not a tuning envelope`);
  assert.deepEqual(layer(spec, "undercarriage").z, [50, 450], `${id} undercarriage collision band`);
}

const flatbed = MACHINE_SPECS.flatbed!;
assert.equal(flatbed.wheelbase, 4990, "sourced flatbed wheelbase");
assert.equal(extent(layer(flatbed, "undercarriage").x), 8540, "sourced flatbed overall length");
assert.equal(part(flatbed, "cab").bounds.z[1], 2475, "sourced flatbed overall height");
assert.equal(extent(layer(flatbed, "undercarriage").y), 2400, "sourced flatbed maximum body width");

const tender = MACHINE_SPECS.tender!;
assert.equal(tender.wheelbase, 4800, "sourced crash-tender wheelbase");
assert.deepEqual([extent(layer(tender, "undercarriage").y), part(tender, "equipment body").bounds.z[1]],
  [3400, 3650], "sourced tender width and overall height");

const broom = MACHINE_SPECS.broom!;
assert.equal(extent(layer(broom, "undercarriage").y), 2500, "sourced broom chassis width");
assert.equal(part(broom, "cab").bounds.z[1], 3775, "sourced broom overall height");
const narrowBrush = layer(broom, "broom head");
const wideBrush = layer(broom, "broom head", { brush: "wide" });
assert.equal(extent(narrowBrush.y), 4200, "sourced narrow broom working width");
assert.equal(extent(wideBrush.y), 5800, "sourced maximum broom working width");
assert(narrowBrush.x[0] > 0 && narrowBrush.x[1] < broom.wheelbase,
  "the broom brush is between the axles, not ahead of the chassis");

const reach = MACHINE_SPECS.reach!;
assert.equal(reach.heightSource, "sourced (Muse)");
assert.equal(reach.wheelbase, 6200, "sourced reach-stacker wheelbase");
assert.equal(extent(layer(reach, "undercarriage").y), 4200, "sourced reach-stacker width");
assert.equal(machine("reach").stowedHeightMm, 4700, "sourced reach-stacker stowed height");
assert(Math.abs(reconstructedOuterTurnMm(reach) - 8420) < 1e-8,
  "sourced reach-stacker outer turning radius is reconstructed from the drive lock and tire envelope");
assert.equal(extent(layer(reach, "spreader", { mast: "lowered" }).y), 6100,
  "sourced 20 ft reach-stacker spreader width");
assert.equal(extent(layer(reach, "spreader", { spreader: "40ft" }).y), 12200,
  "sourced 40 ft reach-stacker spreader width");

const telehandler = MACHINE_SPECS.telehandler!;
assert.equal(telehandler.heightSource, "sourced (Muse)");
assert.equal(telehandler.wheelbase, 3070, "sourced telehandler wheelbase");
assert.equal(extent(layer(telehandler, "undercarriage").y), 2360, "sourced telehandler width");
assert.equal(machine("telehandler").stowedHeightMm, 2450, "sourced telehandler stowed height");
assert(Math.abs(reconstructedOuterTurnMm(telehandler) - 3940) < 1e-8,
  "sourced telehandler outer turning radius is reconstructed from the drive lock and tire envelope");
assert(Math.abs(reconstructedOuterTurnMm(flatbed) - 7840) < 1e-8,
  "sourced flatbed outer tire turning radius is reconstructed from the drive lock and tire envelope");

console.log(JSON.stringify({
  dimensions: {
    flatbed: { lengthMm: extent(layer(flatbed, "undercarriage").x), heightMm: part(flatbed, "cab").bounds.z[1], wheelbaseMm: flatbed.wheelbase },
    tender: { widthMm: extent(layer(tender, "undercarriage").y), heightMm: part(tender, "equipment body").bounds.z[1], wheelbaseMm: tender.wheelbase },
    broom: { chassisWidthMm: extent(layer(broom, "undercarriage").y), heightMm: part(broom, "cab").bounds.z[1], brushWidthsMm: [extent(narrowBrush.y), extent(wideBrush.y)], brushBetweenAxles: true },
    reach: { widthMm: extent(layer(reach, "undercarriage").y), wheelbaseMm: reach.wheelbase, stowedHeightMm: machine("reach").stowedHeightMm, spreaderWidthsMm: [extent(layer(reach, "spreader", { spreader: "20ft" }).y), extent(layer(reach, "spreader", { spreader: "40ft" }).y)] },
    telehandler: { widthMm: extent(layer(telehandler, "undercarriage").y), wheelbaseMm: telehandler.wheelbase, stowedHeightMm: machine("telehandler").stowedHeightMm },
  },
  undercarriageBandMm: [50, 450],
}, null, 2));
