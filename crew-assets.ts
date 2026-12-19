import {loadAvatarFiles} from "./web/crew-assets-src";
import {loadCrewKit,type CrewKit} from "./avatar/runtime";
import {setCrewKit} from "./crew";
let pending:Promise<CrewKit>|undefined;
export function loadMatchKit(){
 return pending??=loadAvatarFiles().then(files=>loadCrewKit(files)).then(kit=>{setCrewKit(kit);return kit});
}
