import assert from "node:assert/strict";
import type { PathObstacle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import { DEFAULT_SPEC, fitSpec, normalizeSpec, type AvatarSpec } from "../avatar/spec";
import MEASURES from "../avatar/assets/crew-measures.json";
import CHAIR from "../avatar/wheelchair.json";
import { walkBindingFor } from "../avatar/walk";
import {readGarageFlights,type GarageFootPose} from "../garage-stairs";
import {buildGarageShed,garageShedScene} from "../garage-shed";
import { breakArea, garageMove, garageWalker } from "../garage-walk";

const box = (id: string, x: [number, number], y: [number, number], z: [number, number]): PathObstacle => ({ id, kind: "box", x, y, z });

const table = box("P9 test table · top 720–760 mm", [1000, 2000], [-500, 500], [720, 760]);
const bench = box("P9 test bench · 450 mm", [1000, 2000], [-500, 500], [0, 450]);
const threshold13 = box("P4 threshold · 13 mm", [900, 1000], [-1000, 1000], [0, 13]);
const threshold15 = box("P4 threshold · 15 mm", [900, 1000], [-1000, 1000], [0, 15]);
const walkerThreshold180 = box("P9 walker threshold · 180 mm", [900, 1000], [-1000, 1000], [0, 180]);
const walkerThreshold181 = box("P9 walker threshold · 181 mm", [900, 1000], [-1000, 1000], [0, 181]);
const start = { x: 0, y: 0, headingDeg: 0 };

function extent(vehicle: ReturnType<typeof garageWalker>) {
  const layers = vehicle.layers;
  return {
    x: [Math.min(...layers.map(layer => layer.x[0])), Math.max(...layers.map(layer => layer.x[1]))] as const,
    y: [Math.min(...layers.map(layer => layer.y[0])), Math.max(...layers.map(layer => layer.y[1]))] as const,
    z: [Math.min(...layers.map(layer => layer.z[0])), Math.max(...layers.map(layer => layer.z[1]))] as const,
  };
}

function blockedAt(result: ReturnType<typeof garageMove>, id: string) {
  assert.equal(result.state, "blocked", `expected a certified stop at ${id}, got ${result.state}`);
  assert(result.touch, `the stop at ${id} should name the first-touch pair`);
  assert.equal(result.touch.obstacle, id);
  assert(result.touch.lower <= 10, `the reported touch should be within the required 10 mm margin: ${result.touch.lower}`);
  assert(result.travelled < 1, `the move should stop short of ${id}`);
}

function run() {
  const walkerSpec = normalizeSpec(DEFAULT_SPEC);
  const chairSpec = normalizeSpec({ ...DEFAULT_SPEC, mobility: { mode: "manual-wheelchair", frame: "graphite" } });
  const walker = garageWalker(walkerSpec);
  const chair = garageWalker(chairSpec);

  const walkerExtent = extent(walker), chairExtent = extent(chair);
  assert(walker.layers.length > 0, "the walking avatar must have a collision layer");
  assert(walkerExtent.z[1] > 1500, "the walking collision hull must include the standing body");
  assert.equal(chairExtent.x[1] - chairExtent.x[0], 1025, "the certified chair length is 1,025 mm");
  assert.equal(chairExtent.y[1] - chairExtent.y[0], 680, "the certified chair width is 680 mm");

  const walkingBinding = walkBindingFor(walkerSpec, MEASURES, { match: "free-roam" });
  const chairBinding = walkBindingFor(chairSpec, MEASURES, { match: "free-roam" });
  assert.equal(walkingBinding.match, "free-roam");
  assert.equal(walkingBinding.standardised, false, "free-roam keeps body-true bindings");
  assert.equal(chairBinding.config.maxStepUpM, 0.013, "the chair step-up is limited to 13 mm");
  assert.equal(chairBinding.config.walkSpeedMps, walkingBinding.config.walkSpeedMps, "chair speed stays at walker parity");

  // P9: the table is low enough to sit under both walker horizontal rays, and
  // the bench exactly matches the old 0.45 m step-up loophole. Both bodies must
  // still be stopped by the walk referee.
  for (const [name, spec] of [["walker", walkerSpec], ["chair", chairSpec]] as const) {
    blockedAt(garageMove(spec, start, { kind: "roll", length: 2500 }, [table]), table.id);
    blockedAt(garageMove(spec, start, { kind: "roll", length: 2500 }, [bench]), bench.id);
    // Use the playable R1 coordinates too, approaching the actual tabletop and low seat from the north.
    blockedAt(garageMove(spec,{x:5400,y:9360,headingDeg:-90},{kind:"roll",length:2100},breakArea()),"crew-table-top");
    blockedAt(garageMove(spec,{x:6250,y:9360,headingDeg:-90},{kind:"roll",length:2100},breakArea()),"crew-low-bench");
    console.log(`${name}: table top and 450 mm bench blocked with a named first touch, both isolated and in the playable garage`);
  }

  // A 13 mm threshold is the chair rule; 15 mm remains a blocked move.
  assert.equal(garageMove(chairSpec, start, { kind: "roll", length: 500 }, [threshold13]).state, "clear");
  blockedAt(garageMove(chairSpec, start, { kind: "roll", length: 500 }, [threshold15]), threshold15.id);
  assert.equal(garageMove(walkerSpec, start, { kind: "roll", length: 1200 }, [walkerThreshold180]).state, "clear",
    "the 180 mm walker step cap preserves the garage stair riser");
  blockedAt(garageMove(walkerSpec, start, { kind: "roll", length: 1200 }, [walkerThreshold181]), walkerThreshold181.id);

  // Exercise each certified move form, both unobstructed and at a named contact.
  const empty = [] as PathObstacle[];
  assert.equal(garageMove(chairSpec, start, { kind: "roll", length: 500 }, empty).state, "clear");
  assert.equal(garageMove(chairSpec, start, { kind: "spin", deg: 90 }, empty).state, "clear");
  assert.equal(garageMove(chairSpec, start, { kind: "arc", radius: 1500, side: "left", deg: 45 }, empty).state, "clear");
  const spinBlock = box("P5 spin wall", [-300, 300], [750, 950], [0, 1800]);
  const arcBlock = box("P5 arc wall", [900, 1200], [300, 600], [0, 1800]);
  blockedAt(garageMove(chairSpec, start, { kind: "spin", deg: 360 }, [spinBlock]), spinBlock.id);
  blockedAt(garageMove(chairSpec, start, { kind: "arc", radius: 1500, side: "left", deg: 90 }, [arcBlock]), arcBlock.id);

  // The largest configured chair body is fitted before it reaches the free-roam
  // binding. The mesh stays body-true while the one-size chair hull stays fixed.
  const largeChair = normalizeSpec({
    ...chairSpec,
    body: { ...chairSpec.body, statureMm: 1930, build: 4 },
  } satisfies AvatarSpec);
  const fitted = fitSpec(largeChair, MEASURES);
  assert(fitted.body.build < largeChair.body.build, "chair-fit must cap the requested build before walking");
  const fittedBinding = walkBindingFor(fitted, MEASURES, { match: "free-roam" });
  assert.equal(fittedBinding.standardised, false, "free-roam preserves the fitted body's own binding");
  assert(fittedBinding.config.eyeHeightM > 1.28, "the tall fitted free-roam body keeps its own seated eye height");
  assert.equal(extent(garageWalker(fitted)).x[1] - extent(garageWalker(fitted)).x[0], 1025,
    "body fitting does not change the one-size chair hull");
  const tallWalker = normalizeSpec({ ...walkerSpec, body: { ...walkerSpec.body, statureMm: 1930, build: 4 } });
  const tallWalkerExtent = extent(garageWalker(tallWalker));
  assert.equal(tallWalkerExtent.z[1], 1930, "the free-roam walking hull follows the selected stature");
  assert(tallWalkerExtent.x[1] - tallWalkerExtent.x[0] > walkerExtent.x[1] - walkerExtent.x[0],
    "the free-roam walking hull follows the selected body breadth");

  const jsonChairWidth = CHAIR.occupant.handsHalfWidth * 2;
  const jsonChairLength = CHAIR.occupant.kneesFeetX[1] + CHAIR.chair.driveWheelDiameter / 2;
  assert.equal(jsonChairWidth, 680, "wheelchair.json confirms the 680 mm overall width");
  assert.equal(jsonChairLength, 1025, "wheelchair.json confirms the 1,025 mm occupied length");
  console.log("garage-walk passed: P9 furniture, 13/15 mm threshold, spin/roll/arc, first touch, body-true fitted free-roam chair");
}

run();

// Authored R1 flight: no rise until the foot, then one height step per tread.
{
 const model=buildGarageShed(),scene=garageShedScene(model),fs=readGarageFlights(model,scene.stairs);
 assert.equal(fs.length,1,"native straight flight with named arrival");
 const f=fs[0]!.flight, walker=normalizeSpec(DEFAULT_SPEC);
 const chair=normalizeSpec({...DEFAULT_SPEC,mobility:{mode:"manual-wheelchair",frame:"graphite"}});
 const p0={x:f.foot.x,y:f.foot.y-1000,headingDeg:90};
 let p:GarageFootPose=p0, previous=0;
 const rise:number[]=[];
 for(let i=0;i<Math.ceil((1000+(f.risers-1)*f.treadMm+700)/100);i++){
  const r=garageMove(walker,p,{kind:"roll",length:100},scene.obstacles,fs);
  assert.equal(r.travelled,1,JSON.stringify({i,p,obstacle:r.nearest,stairCall:r.stairCall}));
  p=r.end;
  const n=p.stair?.riser??0;
  if(n!==previous){assert.equal(n,previous+1);rise.push(n);assert.equal(p.stair?.heightMm,n*f.riserMm);previous=n}
 }
 assert.equal(rise.length,f.risers);
 for(const stride of [100,180])for(const reverse of [false,true]){
  const steps=Math.ceil((1000+(f.risers-1)*f.treadMm+675)/stride);
  let at:GarageFootPose=p0;
  const roll=(length:number)=>{
   const result=garageMove(walker,at,{kind:"roll",length},scene.obstacles,fs);
   assert.equal(result.travelled,1,JSON.stringify({at,length,touch:result.touch}));
   at=result.end;
  };
  for(let i=0;i<steps;i++)roll(stride);
  assert.equal(at.stair?.riser,f.risers);
  if(!reverse)for(let i=0;i<20;i++){
   const turn=garageMove(walker,at,{kind:"spin",deg:9},scene.obstacles,fs);
   assert.equal(turn.travelled,1);at=turn.end;
  }
  let toe=false;
  for(let i=0;i<steps;i++){
   roll(reverse?-stride:stride);
   if(at.y<f.foot.y&&at.stair){
    toe=true;assert.equal(at.stair.heightMm,0);
    assert.equal(garageMove(walker,at,{kind:"spin",deg:9},scene.obstacles,fs).travelled,1);
   }
  }
  assert(toe);assert.equal(at.stair,undefined);
  assert(Math.hypot(at.x-p0.x,at.y-p0.y)<.001);
  assert.equal(garageMove(walker,at,{kind:"spin",deg:9},scene.obstacles,fs).travelled,1);
 }
 assert(p.y>f.foot.y+(f.risers-1)*f.treadMm && p.stair?.riser===f.risers);
 assert.equal(garageMove(chair,p0,{kind:"roll",length:1900},scene.obstacles,fs).state,"blocked");
 assert.equal(garageMove(walker,{x:f.foot.x+900,y:f.foot.y+700,headingDeg:180},{kind:"roll",length:900},scene.obstacles,fs).state,"blocked");
 const blockage=box("unrelated stair obstruction",[11000,12000],[f.foot.y+30,f.foot.y+90],[0,2500]);
 assert.equal(garageMove(walker,p0,{kind:"roll",length:1200},[...scene.obstacles,blockage],fs).state,"blocked");
 const noSlab={...model,elements:Object.fromEntries(Object.entries(model.elements).filter(([id])=>id!=="shed-mezz-slab"))};
 assert.equal(readGarageFlights(noSlab,scene.stairs).length,0);
 console.log("authored R1 stair ascends each tread through the native landing; wheelchair, side entry, absent landing and unrelated obstruction controls pass");
}
