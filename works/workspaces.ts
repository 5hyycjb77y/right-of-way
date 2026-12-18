import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import design from "./works-map.v3.json";
import {solidBounds} from "./spatial";

// Fixed horizontal bounds of the *entire* rig strokes. Retain all elevations
// (including no-overflight rules) and a further metre around the assemblies.
// The tilt radius, counterweight and any other new motion must fit this set
// before changing an assembly. The combined check checks every published pose.
const windows=Object.values(design.slots.rigWorkspacesM).map(rect=>rect.map(x=>1000*x));
if(!windows.every(([l,b,r,t])=>[l,b,r,t].every(Number.isFinite)&&l<r&&b<t))throw new Error("Invalid rig workspace");
export function nearEquipment(o:PathObstacle){
  const {left,bottom,right,top}=solidBounds(o);
  return windows.some(([l,b,r,t])=>right>=l-1000&&left<=r+1000&&top>=b-1000&&bottom<=t+1000);
}
export function insideEquipmentWorkspace(o:PathObstacle){
  const {left,bottom,right,top}=solidBounds(o);
  return windows.some(([l,b,r,t])=>left>=l&&right<=r&&bottom>=b&&top<=t);
}
