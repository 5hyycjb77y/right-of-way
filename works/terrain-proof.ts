import type {ModelState} from "../../../moves-answer/packages/bim-kernel/src/index";
import {decodeGradingRecord} from "../../../moves-answer/packages/bim-pack-civil/src/surfaces";
import {to} from "../../../moves-answer/packages/bim-units/src/index";
import {readBox} from "./mech/toys/solids";

// Independent vertical separation check, never a substitute for Moves. Both
// native endpoint pivots are on the local -X end. For s in [0,length] and
// 0 <= theta <= 90, z = pivotZ + s sin(theta) + dz cos(theta).
export function terrainBounds(model:ModelState) {
  const armFloorMm=Math.min(...["north","south"].map(side=>{
    const b=readBox(model,"d13-arm-"+side);
    if(b.tilt!==0||!b.size.every(v=>v>0))throw Error("Unsupported arm frame");
    return b.centre[2]-b.size[2]/2;
  }));
  return Object.values(model.elements).filter(e=>String(e.kind)==="civil.grading_surface").map(e=>{
    const record=decodeGradingRecord(e);
    if(!record.ok||!record.surface.faces.length||!record.surface.points.length)
      throw Error("Unresolved terrain "+e.id);
    const heights=record.surface.points.map(p=>to(p.elevation,"mm"));
    if(!heights.every(Number.isFinite))throw Error("Invalid elevation "+e.id);
    // A TIN triangle cannot rise above its highest vertex. Civil underfill
    // only extends downward. The other two terms above are bounded by 0 and -75.
    const summitMm=Math.max(...heights);
    return {id:e.id,vertices:heights.length,triangles:record.surface.faces.length,
      summitMm,armFloorMm,verticalGapMm:armFloorMm-summitMm};
  });
}
