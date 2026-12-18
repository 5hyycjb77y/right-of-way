// Shared tuning, in millimetres and ticks. The kernel owns collision geometry.
import script from "./scripts/v02-reference.json";
export const STOP_MARGIN=60;
export const PICKUP={...script.rules.beaconSpawnMm,r:4200};
export const PADS=Object.values(script.rules.pads).map(p=>({...p.centerMm,half:p.halfSizeMm.x}));
