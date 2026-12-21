import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {inflateSync} from "node:zlib";
import {standardGrid} from "../prix/grid-tables";
import {site,tables} from "../dist/room-grid";
import {createLiveGame} from "../net/live";
import {roomPlan,type Frame} from "../net/protocol";
import {Grid} from "../net/race";
import {survey} from "../prix/course";
import {paddock} from "../prix/pit";
import {encode} from "../spine/history";

// Recompute independently, never regenerate here. Compare history bytes,
// including field order, signed zero, infinities and every variant witness.
const wire=(value:unknown)=>JSON.stringify(value,encode);
const fit=survey(false),shop=paddock(fit);
const {base,...course}=fit;
assert(site===wire(base),"stale room Works base");
assert(tables===wire({course,shop}),"stale room survey or paddock");
const manifest=JSON.parse(readFileSync("dist/web/manifest.json","utf8"));
const web=JSON.parse(inflateSync(readFileSync("dist/web/"+manifest.assets["works/site.bin"])).toString());
assert(wire(web.base)===site,"web Works base differs from the referee");

const solo=standardGrid(web.base);
assert(wire(solo.fit)===wire(fit)&&wire(solo.shop)===wire(shop),"solo grid hydration differs");

for(const toys of ["toybox-1",undefined] as const){
 const plan=roomPlan(false,{seed:5308,seats:[0,1],limit:1800},"fast",toys);
 const live=createLiveGame(plan),cold=new Grid(plan,fit);
 assert(live instanceof Grid);
 assert(wire(live.fit)===wire(fit)&&wire(live.shop)===wire(shop),"room hydration differs");
 assert.equal(!!live.toybox,!!toys);
 for(let seq=0;seq<60;seq++){
  const frame:Frame={seq,keys:[[1,1,1],[1,1,1]],idle:0};
  assert.deepEqual(live.play(frame),cold.play(frame));
  assert.deepEqual(live.toybox?.snapshot(),cold.toybox?.snapshot());
 }
}
console.log("Room grid matches fresh clearance, web base and cold replay with toys on/off",fit.id);
