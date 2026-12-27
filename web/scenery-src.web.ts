import {assetUrl,fetchAssetBytes} from "./assets";
import {xlFile,xlUrl} from "./xl-files";

export const hasScenery=(name:string)=>!!xlUrl(name);
// The parked mixer is the same model as the playable one.
export function sceneryBytes(name:string){
 const key=name==="scenery/mixer-far.glb"?"yard/mixer-lod1.glb":name==="scenery/mixer.glb"?"yard/mixer.glb":undefined;
 return key&&assetUrl(key)?fetchAssetBytes(key):xlFile(name);
}
