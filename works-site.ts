import {buildWorks} from "./works/world";
import {seedWorksToys} from "./works/toys";
import {seedTrench} from "./works-patches/d17-host";
import {seedHaul} from "./works-patches/haul-ramp";
import {seedSpur,seedPick} from "./works-patches/d15";
import {seedRail} from "./works-patches/d18";
import {seedForge} from "./works-patches/d16";

// v4 always commissions the same roads, grading and plant for The Works.
// Only the static road scene feeds the spatial index. The yard supplies live
// poses for the installed equipment, never a second parked hull.
export function worksSite(){
 const base=seedHaul(seedSpur(seedTrench(buildWorks().model)));
 const model=seedRail(seedForge(seedPick(seedWorksToys(base))));
 return {base,model};
}
