import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import site from "../works/works-map.v3.json";
import {buildStepFreeAccess} from "../works/access";
import {railFit,readRailDatum} from "../works/mech/toys/rail";
import {worksSite} from "../works-site";
import {craneSite,D15_SPUR_ZONE_ID} from "../works-patches/d15";
import {HAUL_RAMP} from "../works-patches/haul-ramp";
import {modelSha} from "../spine/history";
// Freeze a small offline snapshot of the actual commissioned yard. Both Python
// checks read only this v4 file, never the reference model or a match state.
const {base,model}=worksSite(),crane=craneSite(undefined,true);
assert.ok(base.elements[HAUL_RAMP.surfaceId] && base.elements[D15_SPUR_ZONE_ID]);
const lanes=site.lanes.map(l=>l.id==="lane-crane-spur"?{...l,polylineM:[[crane.roadMin/1000,crane.laneY/1000],[crane.roadMax/1000,crane.laneY/1000]]}:l);
const data={revision:"BIG-3-v4",commissionedModelSha:modelSha(model),districts:site.districts,slots:site.slots,
 lightSources:site.lightSources,fleet:site.fleet,lanes:[...lanes,{id:"lane-haul-ramp",widthM:18.3,polylineM:HAUL_RAMP.centerlineMm.map(p=>p.map(n=>n/1000))}],
 accessDesign:buildStepFreeAccess().report,railFit:railFit(readRailDatum(site)),gatesM:site.gatesM,laydowns:site.laydowns};
assert.equal(data.districts.length,7);
writeFileSync("works-patches/night-site.json",JSON.stringify(data,null,2)+"\n");
console.log(data.revision,data.commissionedModelSha,data.districts.length,"districts",data.lanes.length,"lanes",data.railFit.consistSpanMm,"mm train");
