import type { PathObstacle, Vehicle } from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {machine} from "../garage";
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";

import { proveTrap } from "../mech/trap";
import { sampleEscapes } from "../mech/escapes";

const vehicle = machine("flatbed") as unknown as Vehicle;
const G = 300, hw = 45000, hh = 32000;
// Preserve the same 300 mm witness gaps for the sourced flatbed.
const frontReach=Math.max(...vehicle.layers.map(l=>l.x[1]));
const rearReach=-Math.min(...vehicle.layers.map(l=>l.x[0]));
const halfWidth=Math.max(...vehicle.layers.map(l=>l.y[1]));
export const start = { z:0,level:"yard", x: -hw + G + frontReach, y: -hh + G + halfWidth, h: 180 };
const rear = start.x + rearReach, right = start.y + halfWidth;
const dump: PathObstacle = { id: "dump truck (parked)", kind: "box", x: [rear + G, rear + G + 2500], y: [-hh + 200, -hh + 9200], z: [0, 3200] };
const forklift: PathObstacle = { id: "forklift (parked)", kind: "box", x: [-hw + 200, rear + G - 100], y: [right + G, right + G + 1300], z: [0, 2300] };
const near:PathObstacle[]=[
 {id:"west",kind:"box",x:[-hw-200,-hw],y:[-hh-200,-hh+20000],z:[0,5000]},
 {id:"south",kind:"box",x:[-hw-200,-hw+21000],y:[-hh-200,-hh],z:[0,5000]}
];
export const open = [...near, dump], closed = [...near, dump, forklift];
const check = (obstacles: readonly PathObstacle[]) => proveTrap(vehicle, start, obstacles);
function equal<T>(actual: T, expected: T, why: string): void {
  if (actual !== expected) throw new Error(why + `: expected ${String(expected)}, received ${String(actual)}`);
}
function ok(condition: boolean, why: string): void { if (!condition) throw new Error(why); }

let before=performance.now();const openResult = check(open);const openMs=performance.now()-before;before=performance.now();
const closedResult = check(closed);const closedMs=performance.now()-before;
console.log("open pocket:", JSON.stringify(openResult));
console.log("closed box:", JSON.stringify(closedResult));
equal(openResult.status, "not-proven", "the open pocket must leave a route to the 3 m ring");
equal(closedResult.status, "trapped", "the four-sided box should be certified trapped within 3 m");
ok(closedMs < 1000, "closed-box proof must finish under one second");
ok(openMs < 1000, "open-pocket flood must finish under one second");
equal(proveTrap(vehicle, start, closed, { headingCellDeg: 5.000000000001 }).reason, "invalid-input", "no angular seam gap");
equal(proveTrap(vehicle, start, closed, { budgetNodes: 1 }).reason, "budget", "budget must never certify a trap");

const openSamples = sampleEscapes(vehicle, start, open), closedSamples = sampleEscapes(vehicle, start, closed);
equal(openSamples.count, 0, "the grounded open pocket fixture should keep all 18 single-step probes cramped");
equal(closedSamples.count, 0, "the grounded closed fixture should keep all 18 single-step probes cramped");
console.log("18 checked escapes: open roomy", openSamples.count, "| closed roomy", closedSamples.count);

// A forklift shifted 1.5 m farther from the machine still closes the rectangle, so it stays trapped.
const movedFork = { ...forklift, y: [forklift.y[0] + 1500, forklift.y[1] + 1500] as const };
const stillClosed = check([...near, dump, movedFork]);
console.log("forklift moved 1.5 m farther away:", JSON.stringify(stillClosed));
equal(stillClosed.status, "trapped", "1800 mm lateral slack still leaves the footprint enclosed");

// Move the dump truck 1.5 m beyond the rear. Reverse is then a roomy, checker-certified exit.
const movedDump = { ...dump, x: [dump.x[0] + 1500, dump.x[1] + 1500] as const };
const opened = check([...near, movedDump, forklift]);
const openedSamples = sampleEscapes(vehicle, start, [...near, movedDump, forklift]);
console.log("dump moved 1.5 m:", JSON.stringify(opened), "| roomy checked escapes", openedSamples.count);
ok(openedSamples.count > 0, "the shifted dump must expose the reverse exit");
equal(opened.status, "not-proven", "a roomy escape must prevent a trapped verdict");
equal(opened.reason, "roomy-escape", "a roomy escape uses the early-out reason");

// Translation and the ±180° representation seam must preserve the enclosed verdict.
const seam = check(closed);
const reversedSeam = proveTrap(vehicle, { ...start, h: -180 }, closed);
equal(seam.status, "trapped", "positive seam encoding is trapped");
equal(reversedSeam.status, "trapped", "−180° and +180° encode the same heading");
const atOrigin = closed.map(o => ({
  ...o,
  x: [o.x[0] - start.x, o.x[1] - start.x] as const,
  y: [o.y[0] - start.y, o.y[1] - start.y] as const,
}));
equal(proveTrap(vehicle, { ...start,x: 0, y: 0, h: 180 }, atOrigin).status, "trapped", "translation to the origin preserves the result");

const distantOuter = { id: "outer door", kind: "box", x: [20000, 22000], y: [20000, 21000], z: [0, 3000], grade: "outer" } as const;
const withDistantOuter = proveTrap(vehicle, start, [...closed, distantOuter]);
const openWithOuterFork = proveTrap(vehicle, start, [...open, { ...forklift, grade: "outer" }]);
equal(withDistantOuter.status, "trapped", "a distant outer door is not a blocker");
equal(openWithOuterFork.status, "not-proven", "an outer forklift cannot close the open escape");
console.log("outer bodies: distant door", withDistantOuter.status, "| outer forklift", openWithOuterFork.status);
const flood=proveTrap(vehicle,start,[...near,movedDump,forklift],{skipVeto:true});
console.log("moved-dump flood without sample veto",flood);ok(flood.visited>0,"flood exercised");
let tested=0,rng=151;const random=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296);
for(let i=0;i<32;i++){
 const d=i%2?1:-1,p={...start,x:0,y:0,h:0};
 const obstacle:PathObstacle={id:"wall",kind:"box",x:[-2400,5800],y:[1800+random()*1500,4300],z:[0,3000]};
 const seg=i%4<2?{kind:"straight" as const,length:d*3150}:{kind:"arc" as const,radius:8800,side:"right" as const,deg:d*21};
 const r=checkSweptPath({vehicle,start:{x:0,y:0,headingDeg:0},segments:[seg],obstacles:[obstacle]});
 if(r.state==="clear"){tested++;equal(proveTrap(vehicle,p,[obstacle],{skipVeto:true,budgetNodes:500}).status,"not-proven","clear path veto")}
}
ok(tested>=16,"expected clear controls");console.log("clear path comparisons",tested);
for(const dir of [1,-1])for(const curved of [false,true]){
 const p={...start,x:0,y:0,h:0};
 const seg=curved?{kind:"arc" as const,radius:8800,side:"left" as const,deg:dir*21}:{kind:"straight" as const,length:dir*3300};
 const path=checkSweptPath({vehicle,start:{x:0,y:0,headingDeg:0},segments:[seg],obstacles:[]});
 equal(path.state,"clear","clear motion over 3 m");
 const f=proveTrap(vehicle,p,[],{skipVeto:true});equal(f.reason,"flood-reached-radius","full-budget empty yard");
}
console.log("Flood reached ring in all 4 full-budget controls.");
