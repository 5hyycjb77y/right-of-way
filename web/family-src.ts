import arthur from "../family/arthur.glb";
import esme from "../family/esme.glb";
import aly from "../family/aly.glb";
import ethel from "../family/ethel.glb";

const files=[arthur,esme,aly,ethel];
/** One person's model, in cast order. */
export const familyFile=async(i:number)=>files[i];

import hero from "../family/hero/hero.glb";
import hi from "../family/hero/high-vis.glb";
import night from "../family/hero/night.glb";
import mara from "../family/hero/mara.glb";
import far from "../family/hero/hero-far.glb";
const workers:Record<string,Uint8Array>={hero,"high-vis":hi,night,mara,"hero-far":far};
export const heroFile=async(name:string)=>workers[name];
