import { steeringAngleForOuterTurnMm } from "../balance";
import ambulance from "./art/ambulance.json";
import pumper from "./art/pumper.json";
import hazmat from "./art/hazmat.json";
import type { Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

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
  readonly move?: readonly (
    | { readonly id: string; readonly layer?: never; readonly deltaMm: readonly [number, number, number] }
    | { readonly id?: never; readonly layer: string; readonly deltaMm: readonly [number, number, number] }
  )[];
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
  readonly dimensions: "sourced envelope";
  readonly heightSource?: "sourced (Muse)";
  readonly parts: readonly MachinePart[];
  readonly attachments: readonly AttachmentSlot[];
}
export type MachineConfig = Readonly<Record<string, string>>;

const box = (id: string, x: Range, y: Range, z: Range, material: Surface, layer?: string): MachinePart =>
  ({ id, shape: "box", bounds: { x, y, z }, material, swept: layer !== undefined, ...(layer ? { layer } : {}) });
const cylinder = (id: string, x: Range, y: Range, z: Range, material: Surface, axis: "y" | "z"): MachinePart =>
  ({ ...box(id, x, y, z, material), shape: "cylinder", axis });
const S = "painted-steel", H = "hi-vis-trim", G = "glass", R = "rubber", E = "beacon";
// Deliberately separate from MACHINE_SPECS and the ranked garage. Published
// reference builds are not measurements of the selected vehicle. Their OAL,
// wheelbase and roof choice on the pumper therefore remain ASSUMED.
export const responseSources={ambulance,pumper,hazmat};
export type ResponseType=keyof typeof responseSources;
type Provenance="AS BUILT"|"PLATFORM"|"DERIVED"|"ASSUMED"|"sourced"|"derived"|"suggested game rule"|"not found";
// The full 191-row, type-only ledger is in muse/spec.ts. The values below
// apply to play, in metres/seconds, mm and degrees. Keep unknowns unknown.
export const tuning={
  ambulance:[[12,"suggested game rule"],[1.6,"suggested game rule"],[4,"suggested game rule"]],
  pumper:[[11,"suggested game rule"],[1,"suggested game rule"],[3.5,"suggested game rule"]],
  hazmat:[[8,"suggested game rule"],[.7,"suggested game rule"],[3,"suggested game rule"]],
} as const;
export const rangeNotes={
  insideCut:[[42,52],"sourced"],outsideCut:[[32,39],"derived"],ambulanceInside:[36,"derived"],
  ambulanceWallFeet:[[58,61],"derived"],ambulanceCurbFeet:[54.5,"sourced"],
  rearAngle:[null,"not found"], rearClearMin:[[1118,1168],"sourced"],cot:[[2060,580],"sourced"],
  loaderFloor:[[559,914],"sourced"],floor:[756,"sourced"],rollDiameters:[[[760,152],[1525,203]],"sourced"],
  headers:[[67,171],"sourced"],rackDrop:[[787,1092],"sourced"],rotation:[[340,360],"sourced"],
  elevation:[[-45,90],"sourced"],waterway:[610,"sourced"],lamp:[[1800,4500],"sourced"],
  mast:[[8200,15300],"sourced"],mastTop:[15900,"derived"],roomTravel:[null,"not found"],
  customBodyFeet:[30,"AS BUILT"],catalogueMaxFeet:[26,"sourced"],rearCoveragePercent:[50,"sourced"],
  chevron:[[152,45],"sourced"],ambulanceSidePercent:[75,"sourced"],lightbar:[[1397,94],"sourced"],
} as const;
export const responseTypes=Object.keys(responseSources) as ResponseType[];
export const responseName={ambulance:"Ambulance",pumper:"Pumper",hazmat:"Hazmat walk-in"};
export function dimensions(t:ResponseType){
  const rows=responseSources[t].dimensions;
  for(const [value,label] of Object.values(rows))if(!Number.isFinite(value)||!["AS BUILT","PLATFORM","DERIVED","ASSUMED"].includes(String(label)))throw Error("Missing dimension provenance");
  return rows as unknown as Record<string,[number,Provenance]>;
}
// Both LODs are measured offline in millimetres. The first vector is the
// DERIVED (or ASSUMED hardware) pivot, the other two are DERIVED local extrema,
// rounded outwards. The runtime referee never reads a triangle or a GLB.
export type PartBox=[number[],number[],number[]];
export const partBoxes=(t:ResponseType)=>responseSources[t].derivedPartBoxesMm as unknown as Record<string,PartBox>;
export const responseHardware={
  check:[90,"suggested game rule"], holdOpen:[270,"suggested game rule"], entry:[90,"sourced"], cabDoor:[78,"ASSUMED"],
  tilt:[45,"sourced"], nozzle:[90,"sourced"], depression:[45,"sourced"], slew:[360,"sourced"], gunRise:[122,"derived"],
  liftAngle:[137,"ASSUMED"], liftLength:[630.7203426883578,"DERIVED"], liftBase:[160,"ASSUMED"],
  cotReach:[1810,"ASSUMED"], cotLength:[400,"ASSUMED"], cotAngle:[78,"ASSUMED"], cotBase:[850,"ASSUMED"],
  mastTravel:[11988.4,"DERIVED"], lampTravel:[4130,"DERIVED"], slideTravel:[830,"suggested game rule"],
  coilCore:[20,"ASSUMED"], slat:[14.5,"ASSUMED"], slack:[0,"ASSUMED"], maxCoilDiameter:[210,"ASSUMED"],
  dropTall:[1720,"DERIVED"], dropShort:[1092.2,"DERIVED"], dropTail:[936.625,"DERIVED"],
  bottomBar:[65,"ASSUMED"], ramLength:[510,"ASSUMED"], jackLength:[870,"ASSUMED"],
  crankPin:[290,"ASSUMED"], jackBelow:[580,"ASSUMED"],
} as const satisfies Record<string,readonly [number,Provenance]>;
export function responseSpec(t:ResponseType):MachineSpec {
  const d=dimensions(t),wheelbase=d.wb[0],track=d.track_f[0];
  // Curb circle is at the outside *edge* of the turned tyre, normal to
  // the tangent at its centre. This is not the mirror/body swept diameter.
  const radius=t==="ambulance"?Math.sqrt(((d.turn_diameter[0]-d.tyre_w[0])/2)**2-wheelbase**2)-track/2:
    wheelbase/Math.tan((t==="pumper"?d.cramp[0]:d.cut[0])*Math.PI/180)+track/2;
  const parts=Object.entries(partBoxes(t)).map(([id,[p,lo,hi]])=>{
    const range=(k:number):Range=>[p[k]+lo[k],p[k]+hi[k]];
    const z=range(2);
    return box(id,range(0),[-z[1],-z[0]],range(1),S,id);
  });
  const [[speed],[acceleration]]=tuning[t],maxSpeed=speed*1000,accel=acceleration*1000;
  return {type:t,name:responseName[t],note:t==="hazmat"?"Custom 30 ft walk-in · above 26 ft catalogue maximum":"Free drive · game tuning",wheelbase,track,parts,
    maxSpeed,accel,maxSteerDeg:1+Math.atan(wheelbase/radius)*180/Math.PI,
    dimensions:"sourced envelope",colour:t==="ambulance"?0xfafaf2:0xcf2027,cab:wheelbase,attachments:[],
    ...(t==="hazmat"?{tandem:{spread:d.tandem[0]}}:{})};
}
function runningGear(xs: readonly number[], track: number | readonly number[], r: number): MachinePart[] {
  return xs.flatMap((x, ix) => [-1, 1].map(side => {
    const y = side * (typeof track==="number"?track:track[ix]!) / 2;
    // The legacy drive proof is a clearance hull, not tyre/ground contact; tyres stay visual.
    return cylinder(`wheel-${ix}-${side < 0 ? "right" : "left"}`, [x-r,x+r], [y-150,y+150], [0,2*r], R, "y");
  }));
}
export function crewPlate(x: number, y: number, z: number): MachinePart[] {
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
// sources/true-stats.json. Outer dimensions and steering circles use the
// representative variants. Internal splits, hardware and cab offsets are
// game geometry. The abstract telescoping head stops at first-row lift,
// measured to the bottom of the spreader. It is not full boom extension.
function spreader(id:string,width:number):Attachment {
  return {id,add:[box("spreader",[9013,10513],[-width/2,width/2],[4110,4460],S,"spreader")]};
}
function reachHead(id:string,raised:boolean):Attachment {
  const bottom=raised?15190:4110,top=bottom+590;
  return {id,move:[{id:"spreader",deltaMm:[0,0,bottom-4110]}],add:[
    box("mast",[5930,6570],[-670,670],[1500,top],H,"mast"),
    box("boom nose",[6540,10513],[-620,620],[bottom+100,top],H,"spreader"),
  ]};
}
export const MACHINE_SPECS: Readonly<Record<string, MachineSpec>> = {
  flatbed: {
    type:"flatbed", name:"Yard flatbed", note:"Medium-duty chassis · open roads and low racks", colour:0xe8e8e8, cab:5170,
    wheelbase:4990, track:1800, maxSteerDeg:steeringAngleForOuterTurnMm(4990,7840,1050), maxSpeed:11000, accel:5200, dimensions:"sourced envelope",
    parts:[
      box("undercarriage", [-2200,6340], [-1200,1200], [50,450], S, "undercarriage"),
      box("flat deck", [-2200,4300], [-1200,1200], [400,1120], S, "body"),
      box("cab", [4300,6340], [-1095,1095], [400,2475], S, "body"),
      box("bulkhead", [4000,4300], [-1200,1200], [1120,2230], H, "body"),
      box("loaded crate", [-400,2350], [-1040,1040], [1120,2060], H),
      ...cabTrim([4300,6340], [-1095,1095], [400,2475],2475,5170),
      ...runningGear([0,4990],[1660,1800],500),
    ], attachments:gear(2475,-2200,1200,6340,5170),
  },
  tender: {
    type:"tender", name:"Crash tender", note:"Airport tender · high clearance routes", colour:0xc9d62a, cab:6300,
    wheelbase:4800, track:2800, maxSteerDeg:45, maxSpeed:7500, accel:3000, tandem:{spread:1500}, dimensions:"sourced envelope",
    parts:[
      box("undercarriage", [-4070,7700], [-1700,1700], [50,450], S, "undercarriage"),
      box("equipment body", [-4070,5200], [-1700,1700], [450,3650], S, "body"),
      box("cab", [5200,7700], [-1700,1700], [450,3300], S, "body"),
      box("left mirror", [5900,6200], [1560,1700], [2100,2700], R, "mirrors"),
      box("right mirror", [5900,6200], [-1700,-1560], [2100,2700], R, "mirrors"),
      ...cabTrim([5200,7700], [-1700,1700], [450,3300],3650,6300),
      ...runningGear([-750,750,4800],2800,590),
    ], attachments:gear(3650,-4070,1700,7700,6300),
  },
  broom: {
    type:"broom", name:"Runway broom", note:"Mid-mounted 4.2 m brush · 5.8 m wide setting", colour:0xf0c020, cab:5300,
    wheelbase:5000, track:2200, maxSteerDeg:steeringAngleForOuterTurnMm(5000,8755,1250), maxSpeed:8000, accel:3800, dimensions:"sourced envelope",
    parts:[
      box("undercarriage", [-3900,6500], [-1250,1250], [50,450], S, "undercarriage"),
      box("equipment body", [-3900,4000], [-1250,1250], [450,3300], S, "body"),
      box("cab", [4000,6500], [-1250,1250], [450,3775], S, "body"),
      box("brush shroud", [1450,3550], [-2100,2100], [1060,1300], S, "broom head"),
      { ...cylinder("brush roller",[1915,3085],[-2100,2100],[0,1170],R,"y"),swept:true,layer:"broom head" },
      ...cabTrim([4000,6500], [-1250,1250], [450,3775],3775,5300),
      ...runningGear([0,5000],2200,540),
    ], attachments:[...gear(3775,-3900,1250,6500,5300), {id:"brush", choices:[{id:"narrow"}, {id:"wide", remove:["brush shroud","brush roller"], add:[
      box("brush shroud", [1450,3550], [-2900,2900], [1060,1300], S, "broom head"),
      { ...cylinder("brush roller",[1915,3085],[-2900,2900],[0,1170],R,"y"),swept:true,layer:"broom head" },
    ]}]}],
  },
  reach: {
    type:"reach", name:"Reach stacker", note:"Rail apron · 4.70 m stowed · first-row lift to 15.19 m", colour:0xdd8828, cab:2200,
    wheelbase:6200, track:3703, maxSteerDeg:steeringAngleForOuterTurnMm(6200,8420,2001.5), maxSpeed:6300, accel:2400, dimensions:"sourced envelope", heightSource:"sourced (Muse)",
    parts:[
      box("undercarriage", [-1360,7000], [-2100,2100], [50,450], S, "undercarriage"),
      box("counterweight", [-1360,900], [-2100,2100], [490,1770], S, "body"),
      box("chassis", [900,7000], [-2100,2100], [490,1500], S, "body"),
      box("offset cab", [1230,2700], [130,2100], [1500,3720], S, "body"),
      ...cabTrim([1230,2700], [130,2100], [1500,3720],3720,2200),
      ...runningGear([0,6200],[3060,3703],610),
    ], attachments:[...gear(3720,-1360,2100,7000,2200), {id:"spreader",choices:[spreader("20ft",6100),spreader("40ft",12200)]},
    {id:"mast",choices:[reachHead("lowered",false),reachHead("raised",true)]}],
  },
  telehandler: {
    type:"telehandler", name:"Telehandler", note:"Compact carriage · stowed height 2.45 m", colour:0xdf982d, cab:800,
    wheelbase:3070, track:2060, maxSteerDeg:steeringAngleForOuterTurnMm(3070,3940,1180), maxSpeed:8000, accel:4100, dimensions:"sourced envelope", heightSource:"sourced (Muse)",
    parts:[
      box("undercarriage", [-1370,4230], [-1180,1180], [50,450], S, "undercarriage"),
      box("chassis", [-1370,4230], [-1180,1180], [430,1610], S, "body"),
      box("cab", [330,2070], [50,1180], [1610,2450], S, "body"),
      ...cabTrim([330,2070], [50,1180], [1610,2450],2450,800),
      ...runningGear([0,3070],2060,470),
      box("boom", [1800,4650], [-550,-50], [1490,2010], H, "boom"),
      box("bucket carrier", [4360,4650], [-550,-50], [950,2150], H, "bucket"),
    ], attachments:[...gear(2450,-1370,1180,4230,800), {id:"bucket", choices:[{id:"standard", add:[
      box("bucket", [4310,4760], [-920,920], [310,1030], S, "bucket"),
    ]}, {id:"wide", add:[
      box("wide bucket", [4310,4760], [-1470,1470], [310,1030], S, "bucket"),
    ]}]}, {id:"boom", choices:[{id:"low"}, {id:"high", move:[
      {id:"boom",deltaMm:[0,0,1550]},
      {layer:"bucket",deltaMm:[0,0,1550]},
    ]}]}],
  },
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
        : [...parts.values()].filter(part => part.swept && part.layer === move.layer);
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
