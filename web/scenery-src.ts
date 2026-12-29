// The offline build must draw every solid in the service courts and along the creek.
// Keep one low-detail mesh per required part. Optional scenery retains its existing fallback.
// The web builder substitutes scenery-src.web.ts and streams its own assets.
const parts:Record<string,()=>Promise<{default:Uint8Array}>>={
 "scenery/barrel-far.glb":()=>import("../machines/scenery/barrel-far.glb"),
 "scenery/barrier-far.glb":()=>import("../machines/scenery/barrier-far.glb"),
 "scenery/creek-gauge-far.glb":()=>import("../machines/scenery/creek-gauge-far.glb"),
 "scenery/culvert-far.glb":()=>import("../machines/scenery/culvert-far.glb"),
 "scenery/delineator-far.glb":()=>import("../machines/scenery/delineator-far.glb"),
 "scenery/fuel-canopy-far.glb":()=>import("../machines/scenery/fuel-canopy-far.glb"),
 "scenery/fuel-island-far.glb":()=>import("../machines/scenery/fuel-island-far.glb"),
 "scenery/gabion-far.glb":()=>import("../machines/scenery/gabion-far.glb"),
 "scenery/gravel-far.glb":()=>import("../machines/scenery/gravel-far.glb"),
 "scenery/gravel-2-far.glb":()=>import("../machines/scenery/gravel-2-far.glb"),
 "scenery/gravel-3-far.glb":()=>import("../machines/scenery/gravel-3-far.glb"),
 "scenery/guardrail-far.glb":()=>import("../machines/scenery/guardrail-far.glb"),
 "scenery/guardrail-end-far.glb":()=>import("../machines/scenery/guardrail-end-far.glb"),
 "scenery/hay-far.glb":()=>import("../machines/scenery/hay-far.glb"),
 "scenery/light-tree-far.glb":()=>import("../machines/scenery/light-tree-far.glb"),
 "scenery/manhole-far.glb":()=>import("../machines/scenery/manhole-far.glb"),
 "scenery/overhead-far.glb":()=>import("../machines/scenery/overhead-far.glb"),
 "scenery/pallet-load-far.glb":()=>import("../machines/scenery/pallet-load-far.glb"),
 "scenery/pipe-length-far.glb":()=>import("../machines/scenery/pipe-length-far.glb"),
 "scenery/ride-pad-far.glb":()=>import("../machines/scenery/ride-pad-far.glb"),
 "scenery/ride-post-far.glb":()=>import("../machines/scenery/ride-post-far.glb"),
 "scenery/riprap-far.glb":()=>import("../machines/scenery/riprap-far.glb"),
 "scenery/riprap-2-far.glb":()=>import("../machines/scenery/riprap-2-far.glb"),
 "scenery/riprap-3-far.glb":()=>import("../machines/scenery/riprap-3-far.glb"),
 "scenery/road-plate-far.glb":()=>import("../machines/scenery/road-plate-far.glb"),
 "scenery/ruts-far.glb":()=>import("../machines/scenery/ruts-far.glb"),
 "scenery/service-rack-far.glb":()=>import("../machines/scenery/service-rack-far.glb"),
 "scenery/sign-blank-far.glb":()=>import("../machines/scenery/sign-blank-far.glb"),
 "scenery/sign-curve-far.glb":()=>import("../machines/scenery/sign-curve-far.glb"),
 "scenery/site-box-far.glb":()=>import("../machines/scenery/site-box-far.glb"),
 "scenery/slab-far.glb":()=>import("../machines/scenery/slab-far.glb"),
 "scenery/speed-board-far.glb":()=>import("../machines/scenery/speed-board-far.glb"),
 "scenery/spoil-far.glb":()=>import("../machines/scenery/spoil-far.glb"),
 "scenery/spoil-2-far.glb":()=>import("../machines/scenery/spoil-2-far.glb"),
 "scenery/spoil-3-far.glb":()=>import("../machines/scenery/spoil-3-far.glb"),
 "scenery/start-gate-far.glb":()=>import("../machines/scenery/start-gate-far.glb"),
 "scenery/street-light-far.glb":()=>import("../machines/scenery/street-light-far.glb"),
 "scenery/trash-rack-far.glb":()=>import("../machines/scenery/trash-rack-far.glb"),
 "scenery/trench-box-far.glb":()=>import("../machines/scenery/trench-box-far.glb"),
 "scenery/tyre-wall-far.glb":()=>import("../machines/scenery/tyre-wall-far.glb"),
};
export const hasScenery=(name:string)=>Object.hasOwn(parts,name);
export async function sceneryBytes(name:string):Promise<Uint8Array>{
 if(!hasScenery(name))throw Error("No scenery model: "+name);
 return (await parts[name]()).default;
}
