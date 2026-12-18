import type { Command, ModelState } from "../../../../../moves-answer/packages/bim-kernel/src/index";
import type { Call, LogEntry, MachineDef, Match } from "../../spine/contract";
import { TICK_HZ } from "../../spine/contract";
import { rigidSlideScene, shifted } from "./carrier";
import { assertForgeGantryModel, forgeGantryCommands } from "./forge";
import { HeatGate } from "./heat";
import { checkChuteSlide, checkChuteYaw, checkKeeper, chuteAtSlideEnd, chuteAtYawEnd, type ChutePartIds } from "./chute";
import { boxPart, localScene, underHookReservations } from "./parts";
import { CONTACT_HZ, ToyRig, staticProof, type ToyJoint as Joint } from "./rig";
import { boxSight, obstacle, readBox, type LiveBox } from "./solids";
import type { ToyVerdict } from "./movers";

// Rough game geometry. Future's 10 t listing gives a 1510 mm mouth and 1890 mm body.
// https://www.futmetal.com/foundry-ladles-product/ . The certified body here is a rectangular pot.
export const LADLE = "forge-trunnion", RECEIVER = "casting-bed";
export const POUR_RULES = { basis: "game-rule", speed: 5000, degPerSecond: 70, duration: 2.75 } as const;
export const MIXER: MachineDef = {
  type: "transit mixer", name: "Eleven-yard mixer", maxSpeed: 5000, accel: 1800, cab: 2700,
  wheelbase: 4100, track: 2050, maxSteerDeg: 38,
  // Synthetic truck layers. No claim that No. 192 certifies its illustrated rolling stock.
  layers: [
    { id: "chassis", x: [-4300,5000], y: [-1250,1250], z: [0,1400] },
    { id: "cab", x: [2550,5000], y: [-1270,1270], z: [1400,3450] },
    { id: "drum", x: [-4300,2450], y: [-1300,1300], z: [1400,4150] },
  ],
};
const RUN = 20000, TILT = 105;

/** At the dispatch pad only. Transfer the checked, latched rigid chute into the rolling crew's
 * longitudinal frame. No. 192 uses rearward X and places the tandem at −2.95 m (model.mjs:94). */
export function dispatchMixer(dock: ModelState, ids: ChutePartIds, keeperInput: boolean): MachineDef {
  const start = readBox(dock,ids.carrier);
  if (start.centre[0] !== 1400 || start.centre[1] !== 0 || start.centre[2] !== 1950 || start.yaw !== 0)
    throw new Error("Unexpected chute mounting");
  const yaw = checkChuteYaw(dock,ids.carrier);
  if (yaw.state !== "clear") throw new Error("Yaw interlock: " + yaw.state);
  const yawed = chuteAtYawEnd(dock,ids.carrier);
  const slide = checkChuteSlide(yawed,ids.carrier);
  if (slide.state !== "clear") throw new Error("Slide interlock: " + slide.state);
  const stow = chuteAtSlideEnd(yawed,ids.carrier);
  const keeper = checkKeeper(stow,ids,keeperInput);
  if (!keeper.allowed) throw new Error(keeper.call.text);
  const { centre:[x,y,z], size:[l,d,h] } = readBox(stow,ids.carrier);
  const cx = -2950-x;
  return { ...MIXER, layers: [...MIXER.layers,{ id:"packed-chute",x:[cx-l/2,cx+l/2],y:[-y-d/2,-y+d/2],z:[z-h/2,z+h/2] }] };
}
const lo = [0,-2000,-500] as const, hi = [27000,20000,12000] as const;

type XYZ=readonly [number,number,number];
function assembly(originMm:readonly [number,number]=[0,0],levelId="yard") {
  const at=(x:number,y:number,z:number):XYZ=>[originMm[0]+x,originMm[1]+y,z];
  return [...forgeGantryCommands(levelId, 6800, originMm),
    boxPart("hoist-fall-a", at(2790,3000,8270), [48,48,1910],0,levelId),
    boxPart("hoist-fall-b", at(3210,3000,8270), [48,48,1910],0,levelId),
    boxPart("hook-eye", at(3000,3000,6560), [120,120,520],0,levelId),
    boxPart("bail-head", at(3000,3000,6300), [180,2080,180],0,levelId),
    boxPart("bail-a", at(3000,2050,5075), [160,140,2530],0,levelId),
    boxPart("bail-b", at(3000,3950,5075), [160,140,2530],0,levelId),
    boxPart("trunnion-a", at(3000,2124,3900), [150,150,150],0,levelId),
    boxPart("trunnion-b", at(3000,3876,3900), [150,150,150],0,levelId),
    boxPart(LADLE, at(3000,3000,3900), [1600,1600,1800],0,levelId),
  ];
}
export function pourCommands(originMm:readonly [number,number]=[0,0],levelId="yard"): Command[] {
  const at=(x:number,y:number,z:number):XYZ=>[originMm[0]+x,originMm[1]+y,z];
  return [...assembly(originMm,levelId), boxPart(RECEIVER, at(24000,3000,410), [3000,3000,820],0,levelId),
    boxPart("forge-pad", at(14000,4000,-75), [38000,42000,150],0,levelId)];
}

function refusal(v: ToyVerdict): Call {
  if (v.state === "blocked" && v.kind === "straight" && v.answer.firstContactMm !== null) {
    const hit = v.answer.contacts.find(c => c.enterMm === v.answer.firstContactMm)!;
    const label = hit.obstacleId.startsWith("reservation/") ? "no overflight (game rule) · " : "";
    return { basis: "certified", text: "Crane waiting · " + label + hit.obstacleId + " at " + hit.enterMm.toFixed(1) + " mm",
      ref: "bim-lint/src/moves.ts:291", detail: hit };
  }
  if (v.state === "blocked" && v.kind === "turn" && v.answer.firstContactDeg) {
    const bracket = v.answer.firstContactDeg;
    const hit = v.answer.contacts.find(c => c.loDeg <= bracket.hiDeg && c.hiDeg >= bracket.loDeg);
    if (hit) return { basis: "certified", text: "Tip stopped · " + hit.obstacleId + " at " + bracket.loDeg.toFixed(4)
      + "–" + bracket.hiDeg.toFixed(4) + "°", ref: "bim-lint/src/moves.ts:425", detail: { hit, bracket } };
  }
  return { basis: "game-rule", text: "Hold · first contact not proven", detail: v };
}

export function createPour(m: Match,originMm:readonly [number,number]=[0,0]) {
  assertForgeGantryModel(m.model,6800,originMm);
  const ids = assembly(originMm).map(c => {
    if (c.type !== "place_part") throw new Error("Unexpected gantry command");
    const box = readBox(m.model,c.partId), g = c.partType?.geometry[0];
    if (g?.kind !== "box" || box.yaw !== 0 || box.centre[0] !== c.position.x || box.centre[1] !== c.position.y ||
        box.centre[2] !== c.offsetMm || box.size.some((v,i) => v !== g.size[i])) throw new Error("Changed load " + c.partId);
    return c.partId;
  });
  const bridge = ids[0]!;
  const joints: Map<string, Joint> = m.mech;
  const slide: Joint = { elementId: bridge, kind: "toy-slide", value: 0, target: 0 };
  const tilt: Joint = { elementId: LADLE, kind: "toy-turn", value: 0, target: 0 };
  if (joints.has(bridge) || joints.has(LADLE)) throw new Error("Gantry already installed");
  const read = (model: ModelState) => ids.map(id => readBox(model, id));
  const rest = read(m.model), original = JSON.stringify(rest);
  let slideScene: ModelState, tipScene: ModelState, receiver = readBox(m.model, RECEIVER);
  const pot = rest.find(b => b.id === LADLE)!;
  let problem: Call | undefined, last: ToyVerdict | undefined, call: Call | undefined, pouredAt: number | undefined;
  function rebuild(match: Match) {
    try {
      if (JSON.stringify(read(match.model)) !== original) throw new Error("Gantry geometry changed. Rebind the driver.");
      receiver = readBox(match.model, RECEIVER);
      const localLo:XYZ=[lo[0]+originMm[0],lo[1]+originMm[1],lo[2]];
      const localHi:XYZ=[hi[0]+originMm[0],hi[1]+originMm[1],hi[2]];
      const local = localScene(match.model, localLo, localHi, ids);
      slideScene = rigidSlideScene(local, LADLE, ids);
      tipScene = shifted(local, ids, RUN);
      problem = undefined;
    } catch (e) {
      problem = { basis: "game-rule", text: "Hold · gantry model unresolved", detail: String(e) };
    }
    call = undefined;
    last = undefined;
  }
  rebuild(m);
  joints.set(bridge, slide);
  joints.set(LADLE, tilt);
  const boxes = (): LiveBox[] => [...rest.map(b => ({ ...b,
    centre: [b.centre[0]+slide.value, b.centre[1], b.centre[2]] as const, tilt: b.id === LADLE ? tilt.value : 0 })), receiver];
  const rig = ToyRig.controlled({
    id: "forge-carrier", onModelChange: rebuild,
    ready: () => !problem && (Math.abs(slide.value-slide.target)>1e-8 ||
      (slide.value === RUN && Math.abs(tilt.value-tilt.target)>1e-8)),
    propose(match) {
      // Recheck all remaining travel against this tick's exact crew poses. A clear answer covers
      // the entire interval, including the smaller endpoint advanced on this clock tick.
      const tilting = slide.value === RUN && Math.abs(tilt.value-tilt.target)>1e-8;
      const travelling = !tilting, joint = travelling ? slide : tilt;
      const speed = travelling ? POUR_RULES.speed : POUR_RULES.degPerSecond;
      const next = joint.value + Math.sign(joint.target-joint.value)*
        Math.min(speed/CONTACT_HZ,Math.abs(joint.target-joint.value));
      return {
        scene: travelling ? underHookReservations(slideScene, match.crews, pot.centre[2] - pot.size[2]/2) : tipScene,
        move: travelling
          ? { kind: "straight", mode: "slide", partId: LADLE, localAxis: [1,0,0], fromMm: slide.value, toMm: slide.target }
          : { kind: "turn", partId: LADLE, localAxis: [0,1,0], localPivotMm: [0,0,0], fromDeg: tilt.value, toDeg: next },
        accept(result): LogEntry[] {
          last = result;
          joint.value = next;
          call = undefined;
          if (!travelling && next === TILT && pouredAt === undefined) pouredAt = match.tick;
          return [{ tick: match.tick, mech: { elementId: joint.elementId, value: next } }];
        },
        hold(result) {
          last = result;
          call = refusal(result);
          return [{ tick: match.tick, call }];
        },
      };
    },
    obstaclesFor: () => problem
      ? [{ id: "unresolved-gantry", kind: "box", x: [lo[0]+originMm[0],hi[0]+originMm[0]], y: [lo[1]+originMm[1],hi[1]+originMm[1]], z: [lo[2],hi[2]], grade: "outer" }]
      : boxes().map(obstacle),
    sight: (_match,a,b) => problem ? { transmittance: 0, call: problem } : boxSight(boxes(),a,b),
    hud: () => problem ? [problem] : call ? [call] : [],
  });
  return {
    rig, boxes, heat: new HeatGate(),
    // Commission the same unoccupied stages without advancing a live joint.
    prepare(){
      if(problem)return;
      for(const forward of [true,false]){
        const dir=forward?1:-1;
        for(let x=forward?0:RUN;x!==(forward?RUN:0);x+=dir*POUR_RULES.speed/CONTACT_HZ)
          staticProof(slideScene,{kind:"straight",mode:"slide",partId:LADLE,localAxis:[1,0,0],fromMm:x,toMm:forward?RUN:0});
        for(let a=forward?0:TILT;a!==(forward?TILT:0);a+=dir*POUR_RULES.degPerSecond/CONTACT_HZ)
          staticProof(tipScene,{kind:"turn",partId:LADLE,localAxis:[0,1,0],localPivotMm:[0,0,0],
            fromDeg:a,toDeg:a+dir*POUR_RULES.degPerSecond/CONTACT_HZ});
      }
    },
    requestTravel() { slide.target = RUN; },
    requestTip() { tilt.target = TILT; },
    requestReturn() { tilt.target = 0; slide.target = 0; },
    get x() { return originMm[0]+3000 + slide.value; }, get angle() { return tilt.value; },
    get verdict() { return last; }, get call() { return problem ?? call; },
    get pourStart() { return pouredAt; },
    pouring(tick: number) { return !problem && pouredAt !== undefined && tick >= pouredAt && tick < pouredAt + POUR_RULES.duration*TICK_HZ; },
  };
}
