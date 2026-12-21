import type { RampSample, RampSurvey, RampWitness, RoofRunPose } from "./ramp-contract";

const TOE = 268, LIP = 236, CENTER = 96, HALF = 2.5, CREST = 6.72;
const AXLE = 4.99, ROOF = 6.475, WEST = 213.5, EAST = 233.5;
const G = 9.81, DT = 1 / 60, EPS = 1e-8, MAX_SPEED = 8.96;
const FRONT = 6.34, TAIL = -2.20, BOTTOM = 0.05, TOP = 2.475;
const SOURCE = "D89 surveyed ramp / four nominal XL roof slabs; synthetic game fixture";
const STATIONS = Array.from({ length: 65 }, (_, i) => {
  const stationM = i / 2;
  return { stationM, east: TOE - stationM, up: CREST * (stationM / 32) ** 2 };
});

export function rampSurvey(): RampSurvey {
  const line = (sign: number, foot: boolean): RampSample[] => STATIONS.map(p => ({
    ...p, north: CENTER + sign * (HALF + (foot ? 2 * p.up : 0)), up: foot ? 0 : p.up,
  }));
  return { south: line(-1, false), north: line(1, false), southFoot: line(-1, true), northFoot: line(1, true) };
}

/** Null is outside surveyed ramp, not extrapolated ground or support. */
export function sampleRamp(east: number, north: number): number | null {
  if (!Number.isFinite(east) || !Number.isFinite(north) || east < LIP || east > TOE) return null;
  const i = Math.min(63, Math.floor(2 * (TOE - east)));
  const a = STATIONS[i]!, b = STATIONS[i + 1]!;
  const height = a.up + (b.up - a.up) * (a.east - east) * 2;
  const outside = Math.max(0, Math.abs(north - CENTER) - HALF);
  return outside > 2 * height ? null : Math.max(0, height - outside / 2);
}

export type RoofRunFrame = {
  /** Signed rack curvature in inverse metres. Absent for the original straight fixture. */
  curvature?: number;
  minimumEntryMps?: number;
  requireIntact?: boolean;
  tick: number; ground: RoofRunPose; roofMask: number; drive?: boolean; brake: boolean; paused: boolean; occupied: boolean;
};
export type RoofRunResult = { pose: RoofRunPose; witness?: RampWitness; ownsMotion: boolean; contactBay: number | null };
type Flight = { westSpeed?: number; east: number; up: number; speed: number; vy: number; pitch: number; time: number; departure: boolean; tipping?: boolean };
type Supports = { rear: number | null; front: number | null };
type Mode = "ground" | "ramp" | "air" | "roof" | "fall" | "held";

function bayAt(east: number, mask: number): number | null {
  for (let i = 0; i < 4; i++) if ((mask & (1 << i)) && east >= WEST + i * 5 - EPS && east <= WEST + (i + 1) * 5 + EPS) return i;
  return null;
}
function supports(p: RoofRunPose, mask: number): Supports {
  const halfN = Math.abs(p.north - CENTER);
  return {
    rear: halfN + 0.83 <= 3 + EPS ? bayAt(p.east, mask) : null,
    front: halfN + 0.90 <= 3 + EPS ? bayAt(p.east - AXLE * Math.cos(p.pitch), mask) : null,
  };
}

// Front-lip transfer starts at the exact rear station where the supported
// wheelbase touches the lip, using the same polyline as contact sampling.
let loft = AXLE;
for (let i = 0; i < 12; i++) {
  const h = sampleRamp(LIP + loft, CENTER)!;
  loft = Math.sqrt(AXLE * AXLE - (CREST - h) ** 2);
}
const LAST_FRONT_SLOPE = (CREST - sampleRamp(LIP + loft, CENTER)!) / loft;
const ROOF_EDGES = [WEST, WEST + 5, WEST + 10, WEST + 15, EAST];

// Fit the two axle heights to the wheelbase where both axles are on the
// authored grade. Once the leading axle leaves, blend from the last secant
// to the rear-contact tangent: rear-drive attitude is an explicit game rule.
function rampPose(p: RoofRunPose, east: number): RoofRunPose {
  const up = sampleRamp(east, p.north);
  if (up === null) throw new Error("Rear axle has no ramp sample");
  const blendStart = LIP + loft;
  const tangent = 0.42 * (TOE - east) / 32;
  let pitch = 0;
  for (let i = 0; i < 6; i++) {
    const front = east - AXLE * Math.cos(pitch);
    const frontUp = sampleRamp(front, p.north);
    pitch = frontUp === null
      ? Math.atan(LAST_FRONT_SLOPE + (0.42 - LAST_FRONT_SLOPE) * Math.min(1, Math.max(0, (blendStart - east) / (blendStart - LIP))))
      : Math.atan2(frontUp - up, AXLE * Math.cos(pitch));
  }
  // Keep the incoming chassis level at the toe; ease into the two-axle
  // attitude over the first 0.5 m as a suspension/entry presentation rule.
  if (east > TOE - 0.5) pitch *= (TOE - east) * 2;
  if (east === LIP) pitch = Math.atan(tangent);
  return { ...p, east, up, pitch, phase: "ramp" };
}

// Intersect the 2-D pitched body rectangle with an east interval by clipping
// its edges. The manual run bounds the yawed body separately inside the reserved strip.
function section(p: RoofRunPose, lo: number, hi: number): [number, number] | null {
  const draw = ([f, u]: number[]) => [
    p.east - f! * Math.cos(p.pitch) + u! * Math.sin(p.pitch),
    p.up + f! * Math.sin(p.pitch) + u! * Math.cos(p.pitch),
  ] as const;
  const corners = [[TAIL, BOTTOM], [FRONT, BOTTOM], [FRONT, TOP], [TAIL, TOP]].map(draw);
  const heights: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = corners[i]!, [xx, yy] = corners[(i + 1) % 4]!;
    if (x >= lo && x <= hi) heights.push(y);
    for (const e of [lo, hi]) if ((x < e && xx > e) || (x > e && xx < e)) heights.push(y + (yy - y) * (e - x) / (xx - x));
  }
  return heights.length ? [Math.min(...heights), Math.max(...heights)] : null;
}

function heightAt(t: number, a: Flight) { return a.up + a.vy * t - G * t * t / 2; }
function airborne(p: RoofRunPose, a: Flight, t: number): RoofRunPose {
  const clearTailTime = (Math.abs(TAIL) + 0.30) / Math.max(a.speed, 0.25);
  const taper = Math.max(0, 1 - Math.max(0, t - clearTailTime) / 0.20);
  const pitch = a.departure ? (a.tipping ? -Math.atan2(G * t, Math.max(a.speed, 0.25)) * taper : 0)
    : a.pitch * Math.max(0, 1 - t / 0.20);
  return { ...p, east: a.east - (a.westSpeed??a.speed) * t, up: heightAt(t, a), pitch, speedMps: a.speed, phase: a.departure ? "fall" : "air" };
}
function firstCross(a: Flight, height: number): number | null {
  const discriminant = a.vy ** 2 + 2 * G * (a.up - height);
  if (discriminant < 0) return null;
  const t = (a.vy + Math.sqrt(discriminant)) / G;
  return t > EPS ? t : null;
}

export function createRoofRun(allowRackResidual=false) {
  let lastTick: number | null = null;
  let lastGround: RoofRunPose | undefined;
  let mode: Mode = "ground", pose: RoofRunPose | undefined, flight: Flight | undefined;
  let firstWitness: RampWitness | undefined, firstFailure: RampWitness | undefined, lastBay: number | null = null;
  let lastMask = 0, mustRearm = false, departedRoof = false;
  function reset(): RoofRunResult | null {
    const terminalHold: RoofRunResult | null = mode !== "ground" && pose && lastTick !== null
      ? { pose: { ...pose, tick: lastTick, phase: "held" }, ownsMotion: true, contactBay: lastBay }
      : null;
    lastTick = null; lastGround = undefined; mode = "ground"; pose = undefined;
    flight = undefined; firstWitness = undefined; firstFailure = undefined; lastBay = null; lastMask = 0;
    mustRearm = false; departedRoof = false;
    return terminalHold;
  }
  function snapshot() {
    return {
      tick: lastTick, pose: pose && { ...pose }, ownsMotion: mode !== "ground",
      contact: mode === "roof" && pose ? supports(pose, lastMask) : { rear: null, front: null },
      rampAxles: mode === "ramp" && pose ? {
        rear: sampleRamp(pose.east, pose.north), front: sampleRamp(pose.east - AXLE * Math.cos(pose.pitch), pose.north),
      } : null,
      contactBay: lastBay, firstWitness: firstWitness && { ...firstWitness },
      firstFailure: firstFailure && { ...firstFailure }, flightSeconds: flight?.time ?? null,
    };
  }
  function step(frame: RoofRunFrame): RoofRunResult {
    const { tick, roofMask, ground, brake, paused, occupied } = frame;
    if (!Number.isSafeInteger(tick) || tick < 0 || (lastTick !== null && tick !== lastTick + 1) ||
      !Number.isInteger(roofMask) || roofMask < 0 || roofMask > 15 || ground.tick !== tick ||
      ![ground.east, ground.north, ground.up, ground.heading, ground.pitch, ground.roll, ground.speedMps].every(Number.isFinite) ||
      typeof brake !== "boolean" || typeof paused !== "boolean" || typeof occupied !== "boolean") throw new Error("Invalid or non-contiguous Roof Run frame");

    lastTick = tick;
    let witness: RampWitness | undefined;
    const emit = (reason: string, feature: string, measured: number | null, limit: number | null, units = "m", failure = false, eventPose?: RoofRunPose) => {
      const at = eventPose ?? pose ?? ground;
      witness = { tick, feature, reason, stationM: TOE - at.east, east: at.east, north: at.north, up: at.up, measured, limit, units, source: SOURCE };
      firstWitness ??= witness;
      if (failure) firstFailure ??= witness;
    };
    const result = (override?: RoofRunPose): RoofRunResult => ({
      pose: { ...(override ?? pose ?? ground), tick }, ...(witness ? { witness } : {}),
      ownsMotion: mode !== "ground", contactBay: lastBay,
    });
    if (paused) {
      // A pause after a valid approach cancels arming; airborne owns the exact
      // last pose and clock until resumed. Presentation phase does not mutate.
      if (mode === "ground") { lastGround = undefined; mustRearm = true; }
      return result({ ...(pose ?? ground), phase: "held" });
    }
    if (mode === "held") return result();
    if (mode !== "ground" && frame.requireIntact && roofMask!==15) {
      stop("roof incomplete, reset required","roof:incomplete",roofMask,15,"mask");
      return result();
    }
    if (mode !== "ground" && occupied) {
      emit("occupied during owned motion; host must pause clear and resume, or reset", "roof-run:occupancy", null, null, "boolean", true);
      return result({ ...pose!, phase: "held" });
    }

    const manual=frame.curvature!==undefined;
    const west=(p:RoofRunPose)=>manual?-Math.cos(p.heading):1;
    const width=(p:RoofRunPose)=>Math.max(...[TAIL,FRONT].map(f=>Math.abs(p.north-CENTER+f*Math.sin(p.heading))))+1.2*Math.abs(Math.cos(p.heading));
    // Retain the surveyed west-section contact model. No steering impulse in flight.
    function travel(p:RoofRunPose,q:RoofRunPose,rolling:boolean):boolean{
      if(!manual)return true;
      const dx=q.east-p.east;
      const turn=rolling?dx*frame.curvature!/Math.cos(p.heading):0;
      q.heading=p.heading+turn;
      q.north=p.north+dx*Math.tan(p.heading+turn/2);
      if(width(q)<=HALF+EPS&&Math.cos(q.heading)<-.98)return true;
      // A shoulder miss returns to normal graded wheel contact at the actual
      // pose. Keep inertia and steering. Never put an airborne rig on the ground.
      if(mode==="ramp"&&q.east>TOE-25){
        pose={...q,phase:"ground"};mode="ground";lastGround=undefined;
        emit("ran onto the shoulder","ramp:edge",width(q),HALF,"m",true,q);
        return false;
      }
      if(mode==="air"||mode==="fall")return true;
      // At the lip the cab may overhang but the rear wheels still launch.
      // Keep the tangent bounded to the authored west-facing cross-section.
      if(mode==="ramp"&&Math.abs(q.north-CENTER)+.83<=HALF&&Math.cos(q.heading)<-.94)return true;
      if(mode==="roof"){
        const lostFront=Math.abs(q.north+AXLE*Math.sin(q.heading)-CENTER)+.90>3;
        const lostRear=Math.abs(q.north-CENTER)+.83>3;
        const bay=lostFront?bayAt(q.east+AXLE*Math.cos(q.heading),roofMask):lostRear?bayAt(q.east,roofMask):null;
        if(bay!==null&&q.speedMps>2){
          pose=q;stop("tyre left the roof edge","roof:side-strike",width(q),3,"m",q,bay);return false;
        }
        if(!lostFront&&!lostRear&&Math.cos(q.heading)<-.94)return true;
      }
      stop("outside surveyed run, reset required","ramp:edge",width(q),HALF,"m",q);
      return false;
    }
    if (mode === "ground") {
      const prev = lastGround;
      lastGround = { ...ground };
      pose = { ...ground, phase: "ground" };
      lastMask = roofMask;
      if (ground.east > TOE + EPS) mustRearm = false;
      if (mustRearm || !prev || prev.east <= TOE || ground.east > TOE || ground.east >= prev.east) return result();
      mustRearm = true;
      const drift = Math.abs(ground.north - prev.north);
      const angle = Math.abs(Math.atan2(Math.sin(ground.heading - Math.PI), Math.cos(ground.heading - Math.PI)));
      // A released steering rack can leave a tiny yaw. Bound the whole remaining
      // 81 m corridor plus overhang, retaining lateral travel through the stunt.
      const aligned = manual ? angle < .2 && drift <= MAX_SPEED*DT*.21 : allowRackResidual && angle < .004 && drift < .001 &&
        Math.abs(ground.north-CENTER)+88*Math.abs(Math.tan(angle)) <= 1.29;
      const speed = ground.speedMps;
      if (occupied) emit("occupied toe; did not take ownership", "ramp:toe-occupied", null, null, "boolean", true);
      else if(frame.requireIntact&&roofMask!==15)
        emit("roof incomplete","roof:incomplete",roofMask,15,"mask",true);
      else if(frame.minimumEntryMps!==undefined&&speed<frame.minimumEntryMps)
        emit("below launch speed","ramp:too-slow",speed,frame.minimumEntryMps,"m/s",true);
      else if ((manual?width(ground):Math.abs(ground.north - CENTER)+1.2)>HALF+EPS)
        emit("side miss: body outside usable ramp edge", "ramp:toe-side", manual?width(ground):Math.abs(ground.north - CENTER)+1.2, HALF, "m", true);
      else if (!aligned && (drift > EPS || angle > EPS))
        emit("oblique approach: due west only in this prototype", "ramp:toe-heading", angle, 0, "rad", true);
      else if (speed <= 0 || speed > MAX_SPEED + EPS || Math.abs(ground.up) > EPS || Math.abs(ground.pitch) > EPS || Math.abs(ground.roll) > EPS ||
        Math.abs(prev.east - ground.east - speed * DT*(manual?-Math.cos(ground.heading):1)) > 0.001 || (!aligned && drift > EPS))
        emit("non-level, invalid or discontinuous measured approach; no ownership", "ramp:toe-input", speed, MAX_SPEED, "m/s", true);
      else {
        pose = { ...ground, phase: "ramp", east: TOE };
        mode = "ramp"; departedRoof = false; lastBay = null; firstWitness = undefined; firstFailure = undefined;
        const residual = Math.min(DT, (TOE - ground.east) / (speed*west(ground)));
        if(manual)pose.north+=(TOE-ground.east)*Math.tan(ground.heading);
        advance(residual);
        if(!manual&&aligned)pose.north=ground.north+(pose.east-ground.east)*Math.tan(ground.heading);
        if (!witness) emit("ramp ownership acquired at measured toe crossing", "ramp:toe", speed, MAX_SPEED, "m/s");
      }
      return result();
    }

    if ((roofMask & ~lastMask) !== 0) {
      stop("standing roof mask cannot be restored during owned motion; reset outside the stunt", "roof:mask-restored", roofMask, lastMask, "mask");
      return result();
    }
    lastMask = roofMask;
    const previousEast=pose!.east;
    advance(DT);
    if(!manual&&allowRackResidual)pose!.north+=(pose!.east-previousEast)*Math.tan(pose!.heading);
    return result();

    function stop(reason: string, feature: string, measured: number | null, limit: number | null, units = "m", eventPose?: RoofRunPose, impactBay?: number) {
      mode = "held";
      pose = { ...pose!, phase: "held", speedMps: 0 };
      if (impactBay !== undefined) lastBay = impactBay;
      emit(reason, feature, measured, limit, units, true, eventPose);
    }

    function collision(p: RoofRunPose, previous: RoofRunPose, roofDepart = false): number | null {
      for (let i = 0; i < 4; i++) {
        if (!(roofMask & (1 << i)) || Math.abs(p.north - CENTER) > 4.2) continue;
        const l = WEST + 5 * i, r = l + 5;
        const cut = section(p, l, r), before = section(previous, l, r);
        if (!cut) continue;
        if ((cut[0] <= ROOF - EPS && cut[1] >= ROOF - EPS) ||
            (!roofDepart && cut[1] < ROOF - EPS && (!before || before[1] >= ROOF - EPS))) return i;
      }
      return null;
    }

    function advance(seconds: number) {
      if (seconds <= EPS) return;
      const p = { ...pose!, tick };
      if (mode === "ramp") {
        const speed = brake ? Math.max(0, p.speedMps - 5 * seconds) : p.speedMps;
        if (speed <= EPS) {
          if(manual&&p.east>243){
            mode="ground";pose={...p,phase:"ground",speedMps:0};lastGround=undefined;
            emit("stopped on the approach","ramp:stop",0,0,"m/s");return;
          }
          stop("braked to a hold on the ramp; reset required, no rollback modeled", "ramp:brake-hold", 0, 0, "m/s"); return;
        }
        const atLip = (p.east - LIP) / (speed*west(p));
        const duration = Math.min(seconds, atLip);
        for (let k = 1; k <= 8; k++) {
          const q = rampPose({ ...p, speedMps: speed }, Math.max(LIP, p.east - speed * west(p) * duration * k / 8));
          if(!travel(p,q,true))return;
          const hit = collision(q, pose!);
          if (hit !== null) { stop("body does not clear the roof while the rear axle is on the ramp", "roof:bay-" + hit, q.up, ROOF, "m", q, hit); return; }
          pose = q;
        }
        if (atLip <= seconds + EPS) {
          pose = rampPose({ ...pose!, speedMps: speed }, LIP);
          flight = { east: LIP, up: CREST, speed, westSpeed:speed*west(pose), vy: 0.42 * speed*west(pose), pitch: pose.pitch, time: 0, departure: false };
          mode = "air"; pose = { ...pose, phase: "air" };
          emit("last supported axle left the lip; no thrust after release", "ramp:lip", speed, MAX_SPEED, "m/s");
          advance(Math.max(0, seconds - atLip));
        }
        return;
      }
      if (mode === "roof") {
        const now = supports(p, roofMask);
        if (now.rear === null || (!departedRoof && now.front === null && now.front !== supports(p, 15).front)) {
          flight = { east: p.east, up: ROOF, speed: p.speedMps, westSpeed:p.speedMps*west(p), vy: 0, pitch: 0, time: 0, departure: true };
          mode = "fall"; lastBay = null;
          emit("a required parked support disappeared; gravity resumes at the recorded pose", "roof:removed-support", roofMask, null, "mask", true);
          advance(seconds); return;
        }
        const speed = brake ? Math.max(0, p.speedMps - 5 * seconds)
          : frame.drive ? Math.min(MAX_SPEED,p.speedMps+4*seconds) : p.speedMps;
        if (speed <= EPS && now.front === null) {
          stop("stopped with the front axle beyond the west edge; rear support only, recovery required", "roof:front-off", p.east - AXLE - WEST, 0); return;
        }
        const east = p.east - speed * west(p) * seconds;
        const next = { ...p, east, speedMps: speed };
        if(!travel(p,next,true))return;
        const changed = supports(next, roofMask);
        if (changed.front === null && supports(next, 15).front !== null) {
          stop("roof roll encountered a missing forward span; no crossing", "roof:missing-forward-span", roofMask, 15, "mask"); return;
        }
        if (east < WEST && speed > 0) {
          const t = (p.east - WEST) / (speed*west(p));
          pose = { ...next, east: WEST, phase: "fall" };
          if(!travel(p,pose,true))return;
          flight = { east: WEST, up: ROOF, speed, westSpeed:speed*west(pose), vy: 0, pitch: 0, time: 0, departure: true, tipping: true };
          mode = "fall"; departedRoof = true; lastBay = null;
          emit("last axle rolled off the west roof edge", "roof:west-edge", east, WEST);
          advance(Math.max(0, seconds - t)); return;
        }
        if (changed.rear === null) {
          stop("roof roll reached a missing rear span; no unsupported travel", "roof:missing-rear-span", roofMask, 15, "mask"); return;
        }
        pose = next; lastBay = changed.rear;
        if (now.front !== null && changed.front === null) emit("front axle off west edge; rear axle still supports", "roof:front-off", east - AXLE - WEST, 0);
        return;
      }
      if ((mode !== "air" && mode !== "fall") || !flight) return;
      const a = flight, start = a.time, end = start + seconds;
      const roofTime = !a.departure && firstCross(a, ROOF);
      const groundTime = firstCross(a, 0);
      const events = Array.from({ length: 8 }, (_, i) => start + seconds * (i + 1) / 8);
      // Insert bracketed east-edge crossings for the two tyre lines and the
      // four longitudinal body corners, in addition to temporal samples.
      // Roots are refined only within the current substep, not across the gap.
      const projected = (q: RoofRunPose) => {
        const c = Math.cos(q.pitch), sn = Math.sin(q.pitch);
        return [q.east, q.east - AXLE * c, q.east - TAIL*c + BOTTOM*sn, q.east - FRONT*c + BOTTOM*sn,
          q.east - FRONT*c + TOP*sn, q.east - TAIL*c + TOP*sn];
      };
      let leftTime = start, left = projected(airborne(p, a, start));
      for (const rightTime of [...events]) {
        const right = projected(airborne(p, a, rightTime));
        for (let i = 0; i < left.length; i++) {
          for (const edge of ROOF_EDGES) {
            if ((left[i]! - edge) * (right[i]! - edge) >= 0) continue;
            let lo = leftTime, hi = rightTime;
            const ascending = left[i]! < right[i]!;
            for (let j = 0; j < 20; j++) {
              const m = (lo + hi) * .5;
              const pos = projected(airborne(p, a, m))[i]!;
              if ((pos < edge) === ascending) lo = m; else hi = m;
            }
            events.push(hi);
          }
        }
        left = right; leftTime = rightTime;
      }
      if (roofTime && roofTime > start && roofTime <= end) events.push(roofTime);
      if (groundTime && groundTime > start && groundTime <= end) events.push(groundTime);
      events.sort((x, y) => x - y);
      for (const time of events) {
        const q = airborne(p, a, time);
        if(!travel(p,q,false))return;
        if (time === roofTime) {
          const hit = supports(q, roofMask), potential = supports(q, 15);
          if(manual){
            const frontN=q.north+AXLE*Math.sin(q.heading);
            hit.front=Math.abs(frontN-CENTER)+.90<=3?bayAt(q.east+AXLE*Math.cos(q.heading),roofMask):null;
            if(width(q)>3&&Math.abs(q.north-CENTER)<4.2){
              const bay=hit.rear??hit.front??bayAt(q.east,roofMask);
              if(bay!==null){
                pose=q;stop("off-centre landing","roof:side-strike",width(q),3,"m",q,bay);return;
              }
            }
          }
          if (hit.rear !== null && hit.front !== null && Math.abs(q.pitch) <= EPS) {
            pose = { ...q, up: ROOF, pitch: 0, phase: "roof" };
            mode = "roof"; lastBay = hit.rear; flight = undefined;
            emit("both axle lines supported; drive or brake normally", "roof:bay-" + hit.rear, Math.min(q.east - WEST - AXLE, EAST - q.east), 0);
            advance(end - time); return;
          }
          if (hit.front !== null || hit.rear !== null) {
            pose = q;
            const bay = hit.front ?? hit.rear!;
            stop(hit.front !== null ? "front-only catch; no supported park" : "rear-only catch; no supported park",
              "roof:bay-" + bay, q.east, EAST, "m", q, bay); return;
          }
          pose = q;
          if (potential.rear !== null || potential.front !== null) {
            emit("roof plane crossed over a dropped or missing bay", "roof:missing", roofMask, 15, "mask", true);
          } else {
            const why = Math.abs(q.north - CENTER) + .90 > 3 ? "side miss" : q.east > EAST ? "undershoot" : "overshoot";
            emit(why, "roof:miss", q.east, q.east > EAST ? EAST : WEST, "m", true);
          }
        }
        const hit = collision(q, pose!, a.departure);
        if (hit !== null) {
          stop("swept body crossed a standing roof plane; do not continue or force collapse", "roof:bay-" + hit, q.up, ROOF, "m", q, hit); return;
        }
        const body = section(q, -Infinity, Infinity)!;
        if (body[0] < -EPS) {
          stop("body reached the receiving grade before a level axle handoff", "recovery:body", body[0], 0, "m", q); return;
        }
        pose = q;
        if (time === groundTime) {
          if (Math.abs(q.pitch) > EPS) {
            stop("body could not level before the receiving grade; explicit reset or recovery required",
              "recovery:attitude", Math.abs(q.pitch), 0, "rad"); return;
          }
          pose = { ...q, up: 0, pitch: 0, phase: "ground", speedMps: a.speed };
          mode = "ground"; lastBay = null; flight = undefined; lastGround = undefined;
          emit("ground handoff; seed host from returned pose and recheck ordinary blockers", "recovery:ground", a.speed, null, "m/s");
          return;
        }
      }
      a.time = end;
    }
  }
  return { reset, snapshot, step };
}
