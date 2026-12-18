import type { MachineDef } from "./spine/contract";
import { MACHINE_SPECS, toVehicle, type MachineSpec } from "./machines/spec";
import { RIG_BALANCE, minimumTurnRadiusMm, type BalancedRig } from "./balance";

const ids = ["flatbed", "tender", "broom", "reach", "telehandler"] as const;
export interface GarageMachine extends MachineDef {
  readonly dimensions: MachineSpec["dimensions"];
  readonly heightSource?: MachineSpec["heightSource"];
  readonly note: string;
  readonly stowedHeightMm: number;
  readonly raisedHeightMm: number;
  readonly turnRadiusMm: number;
  readonly laserReachMm: number;
}
const axisByMachine = { reach: { slot: "mast", layer: "mast", raised: "raised" }, telehandler: { slot: "boom", layer: "boom", raised: "high" } } as const;

export const garage: GarageMachine[] = ids.map(id => {
  const s = MACHINE_SPECS[id]!;
  const v = toVehicle(s, id === "reach" ? { mast: "lowered" } : {});
  const axis = id === "reach" || id === "telehandler" ? axisByMachine[id] : undefined;
  const layer = axis ? v.layers.find(x => x.id === axis.layer) : undefined;
  const raised = axis ? toVehicle(s, { [axis.slot]: axis.raised }) : v;
  const raisedLayer = axis ? raised.layers.find(x => x.id === axis.layer) : undefined;
  const cabPart = s.parts.find(p => p.id === "cab" || p.id === "offset cab");
  if (axis && (!layer || !raisedLayer)) throw new Error(`${id} moving layer is missing`);
  const height = (vehicle: typeof v) => Math.max(...vehicle.layers.map(item => item.z[1]));
  const tuning = RIG_BALANCE[id as BalancedRig];
  return { ...v, maxSteerDeg: s.maxSteerDeg, type: id, name: s.name, maxSpeed: tuning.maxSpeed, accel: tuning.accel,
    dimensions: s.dimensions, ...(s.heightSource ? { heightSource: s.heightSource } : {}),
    note: s.note, stowedHeightMm: height(v), raisedHeightMm: height(raised),
    turnRadiusMm: minimumTurnRadiusMm(s.wheelbase, s.maxSteerDeg), laserReachMm: tuning.laserReachMm,
    cab: cabPart ? (cabPart.bounds.z[0]+cabPart.bounds.z[1]*2)/3 : s.cab, cabX: s.cab,
    ...(axis && layer && raisedLayer ? { mast: { layer: axis.layer, loweredTop: layer.z[1], raisedTop: raisedLayer.z[1], speed: id==="reach"?6800:1200 } } : {}) };
});
export const walker: MachineDef = { type: "walker", name: "On-foot walker", wheelbase: 10, track: 500, maxSteerDeg: 89.5, maxSpeed: 1800, accel: 2400, cab: 1700, cabX: 0, layers: [{ id: "body", x: [-250,250], y: [-250,250], z: [0,1800] }] };
export function machine(id: string): GarageMachine {
  const result = garage.find(x => x.type === id);
  if (!result) throw new Error(`Unknown machine type: ${id}`);
  return result;
}
