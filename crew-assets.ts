import lod0 from "./avatar/assets/crew-lod0.glb";
import lod1 from "./avatar/assets/crew-lod1.glb";
import lod2 from "./avatar/assets/crew-lod2.glb";
import props from "./avatar/assets/props.glb";
import clips from "./avatar/assets/clips-m2m-game.glb";
import {loadCrewKit,type CrewKit} from "./avatar/runtime";
import {setCrewKit} from "./crew";
let pending:Promise<CrewKit>|undefined;
export function loadMatchKit(){
 return pending??=loadCrewKit({lod0,lod1,lod2,props,clips}).then(kit=>{setCrewKit(kit);return kit});
}
