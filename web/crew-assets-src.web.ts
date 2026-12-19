import {fetchAssetBytes} from "./assets";

export async function loadAvatarFiles(){
 const [lod0,lod1,lod2,props,clips]=await Promise.all([
  fetchAssetBytes("avatar/crew-lod0.glb"),
  fetchAssetBytes("avatar/crew-lod1.glb"),
  fetchAssetBytes("avatar/crew-lod2.glb"),
  fetchAssetBytes("avatar/props.glb"),
  fetchAssetBytes("avatar/clips-m2m-game.glb"),
 ]);
 return {lod0,lod1,lod2,props,clips};
}
