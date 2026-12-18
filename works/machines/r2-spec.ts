import type { Vehicle } from "../../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

/** Machine coordinates in mm: +x forward, +y left, +z up. Origin at rear axle. */
export type Range = readonly [number, number];
export interface Bounds { readonly x: Range; readonly y: Range; readonly z: Range }
export type Surface = "painted-steel" | "hi-vis-trim" | "glass" | "rubber" | "beacon";
export interface MachinePart {
  readonly id: string;
  readonly shape: "box" | "cylinder";
  /** Cylinder has a bounding box and an axis; only its bounding box enters the referee. */
  readonly bounds: Bounds;
  readonly axis?: "y" | "z";
  readonly material: Surface;
  readonly swept: boolean;
  readonly layer?: string;
  /** Fixed seven-segment decal node: livery changes its paint, not this position. */
  readonly stencil?: { readonly digit: 0 | 1; readonly segment: number };
}
export interface Attachment {
  readonly id: string;
  readonly remove?: readonly string[];
  readonly add?: readonly MachinePart[];
  readonly move?: readonly { readonly id?: string; readonly layer?: string; readonly deltaMm: readonly [number, number, number] }[];
}
export interface AttachmentSlot {
  readonly id: string;
  /** First entry is the default. Choose at most one entry per slot. */
  readonly choices: readonly Attachment[];
}
export interface MachineSpec {
  readonly type: string;
  readonly name: string;
  readonly note: string;
  readonly colour: number;
  readonly cab: number;
  readonly wheelbase: number;
  readonly track: number;
  readonly maxSteerDeg: number;
  readonly maxSpeed: number;
  readonly accel: number;
  readonly tandem?: Vehicle["tandem"];
  readonly dimensions: "legacy" | "rough synthetic" | "sourced (Muse)";
  readonly parts: readonly MachinePart[];
  readonly attachments: readonly AttachmentSlot[];
}
export type MachineConfig = Readonly<Record<string, string>>;

const box = (id: string, x: Range, y: Range, z: Range, material: Surface, layer?: string): MachinePart =>
  ({ id, shape: "box", bounds: { x, y, z }, material, swept: layer !== undefined, ...(layer ? { layer } : {}) });
const cylinder = (id: string, x: Range, y: Range, z: Range, material: Surface, axis: "y" | "z"): MachinePart =>
  ({ ...box(id, x, y, z, material), shape: "cylinder", axis });
const S = "painted-steel", H = "hi-vis-trim", G = "glass", R = "rubber", E = "beacon";
function runningGear(xs: readonly number[], track: number, r: number): MachinePart[] {
  return xs.flatMap((x, ix) => [-1, 1].map(side => {
    const y = side * track / 2;
    // The legacy drive proof is a clearance hull, not tyre/ground contact; tyres stay visual.
    return cylinder(`wheel-${ix}-${side < 0 ? "right" : "left"}`, [x-r,x+r], [y-150,y+150], [0,2*r], R, "y");
  }));
}
/** Ruling 13: the game adds a conservative chassis and wheel band for
 * obstacles the R2 source models visually. It is a game clearance layer,
 * not a claim about any particular machine's true undercarriage. */
function undercarriage(x: Range, y: Range): MachinePart {
  return box("undercarriage", x, y, [50, 450], S, "undercarriage");
}
function crewPlate(x: number, y: number, z: number): MachinePart[] {
  const parts = [box("crew plate", [x,x+410], [y,y+5], [z,z+235], R)];
  const strokes = [[28,126,181,197], [121,138,105,181], [121,138,29,105],
    [28,126,15,31], [15,32,29,105], [15,32,105,181], [28,126,97,113]];
  for (const digit of [0,1] as const) for (const [segment, [x0,x1,z0,z1]] of strokes.entries()) {
    const at = x+38+digit*168;
    parts.push({ ...box(`crew stencil ${digit}.${segment}`,[at+x0!,at+x1!],[y+5,y+6],[z+10+z0!,z+10+z1!],H),
      stencil:{digit,segment} });
  }
  return parts;
}
function gear(top: number, rear: number, w: number, nose: number, cab: number): AttachmentSlot[] {
  return [
    { id: "beacon", choices: [{id:"standard"}, { id:"bar", remove:["roof-strobe"], add: [
      box("beacon bar", [cab-180,cab+180], [-640,640], [top,top+200], E, "beacon bar"),
    ] }] },
    { id: "rack", choices: [{id:"none"}, { id:"ladder", add: [
      box("ladder rack", [rear+250,rear+2050], [w-230,w+110], [top-430,top-20], H, "ladder rack"),
    ] }] },
    { id: "guard", choices: [{id:"none"}, { id:"rail", add: [
      box("cab guard", [nose,nose+140], [-w,w], [470,1200], H, "cab guard"),
    ] }] },
  ];
}
function cabTrim(x: Range, y: Range, z: Range, top: number, cab: number): MachinePart[] {
  const [left,right] = y;
  const pane: Range = [z[0] + (z[1]-z[0])*.47, z[0] + (z[1]-z[0])*.87];
  return [
    box("windscreen", [x[1],x[1]+4], [left+110,right-110], pane, G),
    box("left side glass", [x[0]+100,x[1]-60], [right,right+4], pane, G),
    box("right side glass", [x[0]+100,x[1]-60], [left-4,left], pane, G),
    ...crewPlate(x[0]+120,right,z[0]+130),
    cylinder("roof-strobe", [cab-105,cab+105], [-105,105], [top-80,top], E, "z"),
  ];
}
export const MACHINE_SPECS: Readonly<Record<string, MachineSpec>> = {
  flatbed: {
    type:"flatbed", name:"Yard flatbed", note:"quick and light: the fair pick", colour:0xe8e8e8, cab:4400,
    wheelbase:4200, track:2000, maxSteerDeg:40, maxSpeed:11000, accel:5200, dimensions:"legacy",
    parts:[
      undercarriage([-1800,5600],[-1250,1250]),
      box("flat deck", [-1800,3700], [-1250,1250], [400,1120], S, "body"),
      box("cab", [3700,5600], [-1250,1250], [400,2900], S, "body"),
      box("bulkhead", [3400,3700], [-1250,1250], [1120,2230], H, "body"),
      box("loaded crate", [-400,2350], [-1040,1040], [1120,2060], H),
      ...cabTrim([3700,5600], [-1250,1250], [400,2900],2900,4400),
      ...runningGear([0,4200],2000,500),
    ], attachments:gear(2900,-1800,1250,5600,4400),
  },
  tender: {
    type:"tender", name:"Crash tender", note:"hard mode: 11 m long in 6.7 m lanes", colour:0xc9d62a, cab:6300,
    wheelbase:5600, track:2600, maxSteerDeg:38, maxSpeed:7500, accel:3000, tandem:{spread:1500}, dimensions:"legacy",
    parts:[
      undercarriage([-3600,7300],[-1500,1500]),
      box("equipment body", [-3600,5200], [-1500,1500], [450,3600], S, "body"),
      box("cab", [5200,7300], [-1500,1500], [450,3300], S, "body"),
      box("left mirror", [5900,6200], [1500,1680], [2100,2700], R, "mirrors"),
      box("right mirror", [5900,6200], [-1680,-1500], [2100,2700], R, "mirrors"),
      ...cabTrim([5200,7300], [-1500,1500], [450,3300],3600,6300),
      ...runningGear([-750,750,5600],2600,590),
    ], attachments:gear(3600,-3600,1500,7300,6300),
  },
  broom: {
    type:"broom", name:"Runway broom", note:"hard mode: the 5.8 m head is the widest thing in the yard", colour:0xf0c020, cab:5300,
    wheelbase:5000, track:2200, maxSteerDeg:38, maxSpeed:8000, accel:3800, dimensions:"legacy",
    parts:[
      undercarriage([-2400,6200],[-1300,1300]),
      box("equipment body", [-2400,4000], [-1300,1300], [450,3300], S, "body"),
      box("cab", [4000,6200], [-1300,1300], [450,3500], S, "body"),
      box("brush shroud", [6300,8500], [-2900,2900], [1060,1300], S, "broom head"),
      { ...cylinder("brush roller",[6750,7970],[-2900,2900],[0,1220],R,"y"),swept:true,layer:"broom head" },
      ...cabTrim([4000,6200], [-1300,1300], [450,3500],3500,5300),
      ...runningGear([0,5000],2200,540),
    ], attachments:[...gear(3500,-2400,1300,6200,5300), {id:"brush", choices:[{id:"narrow", remove:["brush shroud","brush roller"], add:[
      box("brush shroud", [6300,8500], [-1900,1900], [1060,1300], S, "broom head"),
      { ...cylinder("brush roller",[6750,7970],[-1900,1900],[0,1220],R,"y"),swept:true,layer:"broom head" },
    ]}, {id:"wide"}]}],
  },
  reach: {
    type:"reach", name:"Reach stacker", note:"sourced (Muse): stowed height 4,600 mm; mast raises to 6,600 mm", colour:0xdd8828, cab:2200,
    wheelbase:4800, track:2780, maxSteerDeg:40, maxSpeed:6300, accel:2400, dimensions:"sourced (Muse)",
    parts:[
      undercarriage([-2360,6000],[-1550,1550]),
      box("counterweight", [-2360,900], [-1550,1550], [490,1770], S, "body"),
      box("chassis", [900,6000], [-1550,1550], [490,1500], S, "body"),
      box("offset cab", [1230,2700], [130,1550], [1500,3150], S, "body"),
      ...cabTrim([1230,2700], [130,1550], [1500,3150],3150,2200),
      ...runningGear([0,4800],2780,610),
    ], attachments:[...gear(3150,-2360,1550,6000,2200), {id:"mast", choices:[{id:"lowered", add:[
      // R2's authored 3,920 mm mast is below the sourced 4,600 mm stowed height.
      // Raise the lowered pose to the mission's sourced stowed envelope.
      box("mast", [4610,5180], [-670,670], [1500,4600], H, "mast"),
      // Keep the source mast-to-spreader offset while raising the lowered
      // assembly to the sourced 4.60 m stowed height.
      box("spreader", [5150,6650], [-2050,2050], [4010,4360], S, "spreader"),
    ]}, {id:"raised", add:[
      box("mast", [4610,5180], [-670,670], [1500,6600], H, "mast"),
      box("spreader", [5150,6650], [-2050,2050], [6010,6360], S, "spreader"),
    ]}]}],
  },
  telehandler: {
    type:"telehandler", name:"Telehandler", note:"sourced (Muse): stowed height 2,500 mm; live parked boom lift", colour:0xdf982d, cab:800,
    wheelbase:2950, track:1850, maxSteerDeg:42, maxSpeed:8000, accel:4100, dimensions:"sourced (Muse)",
    parts:[
      undercarriage([-1370,4230],[-1160,1160]),
      box("chassis", [-1370,4230], [-1160,1160], [430,1610], S, "body"),
      box("cab", [330,2070], [50,1160], [1610,2500], S, "body"),
      ...cabTrim([330,2070], [50,1160], [1610,2500],2500,800),
      ...runningGear([0,2950],1850,470),
      box("boom", [1800,4640], [-550,-50], [1490,2010], H, "boom"),
      box("bucket carrier", [4330,4620], [-550,-50], [950,2150], H, "bucket"),
    ], attachments:[...gear(2500,-1370,1160,4230,800), {id:"bucket", choices:[{id:"standard", add:[
      box("bucket", [4140,5010], [-920,920], [310,1030], S, "bucket"),
    ]}, {id:"wide", add:[
      box("wide bucket", [4140,5010], [-1470,1470], [310,1030], S, "bucket"),
    ]}]}, {id:"boom", choices:[{id:"low"}, {id:"high", move:[
      {id:"boom",deltaMm:[0,0,1550]},
      {layer:"bucket",deltaMm:[0,0,1550]},
    ]}]}],
  },
};

/** Source: MISSION-SWEET8 ruling 9. Reach stacker 4.60 m stowed and
 * telehandler 2.50 m. Model envelopes are intentionally conservative. */
export const SOURCED_STOWED_HEIGHT_MM: Readonly<Record<string, number>> = {
  reach: 4600,
  telehandler: 2500,
};

function translated(bounds: Bounds, [dx,dy,dz]: readonly [number, number, number]): Bounds {
  return { x:[bounds.x[0]+dx,bounds.x[1]+dx], y:[bounds.y[0]+dy,bounds.y[1]+dy], z:[bounds.z[0]+dz,bounds.z[1]+dz] };
}
export function resolveParts(spec: MachineSpec, attachments: MachineConfig = {}): MachinePart[] {
  const parts = new Map<string, MachinePart>();
  const add = (part: MachinePart) => {
    if (!part.id || parts.has(part.id)) throw new Error(`duplicate/missing part: ${part.id}`);
    if (Object.values(part.bounds).some(([a,b]) => !Number.isFinite(a) || !Number.isFinite(b) || a>=b))
      throw new Error(`non-finite or empty part: ${part.id}`);
    if (part.swept && !part.layer) throw new Error(`swept part missing layer: ${part.id}`);
    parts.set(part.id,part);
  };
  const slots = new Set(spec.attachments.map(slot=>slot.id));
  for (const id of Object.keys(attachments)) if (!slots.has(id)) throw new Error(`unknown attachment slot: ${id}`);
  spec.parts.forEach(add);
  for (const slot of spec.attachments) {
    const selection = Object.hasOwn(attachments,slot.id) ? slot.choices.find(c=>c.id===attachments[slot.id]) : slot.choices[0];
    if (!selection) throw new Error(`unknown attachment option for ${slot.id}`);
    for (const id of selection.remove ?? []) if (!parts.delete(id)) throw new Error(`attachment removes missing part: ${id}`);
    for (const move of selection.move ?? []) {
      const targets = move.id !== undefined
        ? [parts.get(move.id)].filter((part): part is MachinePart => part !== undefined)
        : [...parts.values()].filter((part) => part.swept && part.layer === move.layer);
      if (!targets.length) throw new Error(`attachment moves missing ${move.id ? `part: ${move.id}` : `layer: ${move.layer}`}`);
      for (const old of targets) {
        parts.delete(old.id);
        add({ ...old, bounds:translated(old.bounds,move.deltaMm) });
      }
    }
    for (const p of selection.add ?? []) add(p);
  }
  return [...parts.values()];
}
function hull(a: Bounds, b: Bounds): Bounds {
  const join = (ar:Range, br:Range): Range => [Math.min(ar[0],br[0]),Math.max(ar[1],br[1])];
  return {x:join(a.x,b.x),y:join(a.y,b.y),z:join(a.z,b.z)};
}
/** Bounding hull per declared clearance band; never union all parts into one box. */
export function toVehicle(spec: MachineSpec, attachments: MachineConfig = {}): Vehicle {
  const bands = new Map<string, Bounds>();
  for (const part of resolveParts(spec,attachments)) if (part.swept) {
    const id = part.layer!, old = bands.get(id);
    bands.set(id,old ? hull(old,part.bounds) : part.bounds);
  }
  return {
    wheelbase:spec.wheelbase, track:spec.track, maxSteerDeg:spec.maxSteerDeg,
    ...(spec.tandem ? {tandem:spec.tandem} : {}),
    layers:[...bands].map(([id, bounds])=>({id,...bounds})),
  };
}
