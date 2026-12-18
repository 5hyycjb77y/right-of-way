import assert from "node:assert/strict";
import {chairStep} from "../avatar/wheelchair";
import {buildGarageShed,garageShedScene} from "../garage-shed";
import {buildWorldCore,obstaclesFromModel} from "../world";

const yard=obstaclesFromModel(buildWorldCore());
const window=yard.filter(o=>o.id.includes("office-s-window-1"));
assert.equal(window.length,2,"world obstacles should cut around each hosted window");
assert(window.some(o=>o.z[0]===1200&&o.z[1]===2100),"the wall remains below the window sill");
assert(window.some(o=>o.z[0]===3900&&o.z[1]===4400),"the wall remains above the window head");

const model=buildGarageShed();
const scene=garageShedScene(model);
const ids=scene.obstacles.map(o=>o.id);
assert.equal(new Set(ids).size,ids.length,"R1 scene obstacle IDs must be unique");

const pass=scene.doors.find(d=>d.id==="shed-crew-pass");
assert(pass,"R1 crew-room personnel door must be read from the native model");
assert.equal(pass.personnel,true);
assert.equal(pass.clearWidth,890,"door clear width comes from the open leaf and latch stop");
assert(scene.obstacles.some(o=>o.id.includes("shed-crew-pass · leaf (open 90°)")),"the pass door should be represented open, not as a closed fill");
assert(!scene.obstacles.some(o=>o.id.includes("Opening fill [shed-crew-pass]")),"the closed personnel-door fill must not seal the crew room");

assert(scene.obstacles.some(o=>o.id.includes("Crew lockers [shed-crew-lockers]")),"native place_part locker boxes must be read");
assert(scene.obstacles.some(o=>o.id.includes("Crew bench [shed-crew-bench]")),"native place_part bench boxes must be read");
assert(scene.obstacles.some(o=>o.id.includes("shed-stair · riser 1")),"native architecture stair must produce its first riser");
assert(scene.obstacles.some(o=>o.id.includes("shed-stair · riser 26")),"native architecture stair must produce its upper floor edge");

const entered=chairStep({x:10500,y:8900,headingDeg:180},{kind:"roll",length:5100},scene.obstacles,{margin:10,stopShort:true});
assert.equal(entered.state,"clear","680 × 1,025 mm chair should roll through the open 890 mm clear crew door");
assert.equal(entered.travelled,1);

console.log(JSON.stringify({status:"passed",worldWindowCut:{boxes:window.length,belowSill:900,aboveHead:500},level:"shed-ground",doors:scene.doors.map(d=>({id:d.id,clearWidth:d.clearWidth,personnel:d.personnel})),
  partObstacles:scene.obstacles.filter(o=>o.id.includes("Crew lockers")||o.id.includes("Crew bench")).map(o=>o.id),
  stairRisers:scene.obstacles.filter(o=>o.id.includes("shed-stair · riser ")).length,
  crewDoorRoll:{state:entered.state,travelled:entered.travelled}}));
