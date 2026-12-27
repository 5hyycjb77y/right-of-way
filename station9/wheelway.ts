// Render and test one paved ribbon. The terrain and the driving road keep
// their original survey. Ease off the quay, then join the numbered rests.
import {path,half} from "./chester-path";
export const wheelway=[
 [471,-547,-4.5],[468,-547,-4.5],[465.5,-547,-4.5],[463.4,-547.3,-4.5],
 [462,-548.1,-4.5],...path.slice(4),
 [167,-564,17.4],[165.5,-564.4,17.4],[164.4,-565.5,17.4],[164,-567,17.4],
 [164,-606,17.4],[163.4,-608.5,17.4],[161.5,-610.4,17.4],[159,-611,17.4],
 [148,-611,17.4],[146.8,-611.3,17.4],[146,-612.2,17.4],[146,-614.8,17.4]
];
export const gateWidth=(s:number)=>half+Math.min(1,Math.max(0,(14-s)/6))*.82;
