import arthur from "../family/arthur.glb";
import esme from "../family/esme.glb";
import aly from "../family/aly.glb";
import ethel from "../family/ethel.glb";

const files=[arthur,esme,aly,ethel];
/** One person's model, in cast order. */
export const familyFile=async(i:number)=>files[i];
