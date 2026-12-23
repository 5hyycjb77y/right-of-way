export { createExcavator, HOME as EXCAVATOR_HOME, BUCKET_DRAWN_FULL_M3, type Excavator, type ExcavatorReport } from "./excavator";
export { createTipper, type Tipper, type TipperReport } from "./tipper";
export { createDumpTruck, TRUCK, type DumpTruck } from "./dump-truck";
export { EXCAVATOR, RIG, TIPPER, solveExcavator, solveTipper, type ExcavatorPose, type TipperPose } from "./linkage";
export { CONTACT_SHAPES, type ContactShape } from "./contact";
export { LOD_DISTANCE, lodFor } from "./rig";
export type { Lod } from "./kit";
