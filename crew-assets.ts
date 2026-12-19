import {loadAvatarFiles} from "./web/crew-assets-src";
import {loadCrewKit,type CrewKit} from "./avatar/runtime";
import {CrewView} from "./crew-view";
import {setCrewKit,setCrewViewCtor} from "./crew";
let pending:Promise<CrewKit>|undefined;
export function loadMatchKit(){
 setCrewViewCtor(CrewView);
 return pending??=loadAvatarFiles().then(files=>loadCrewKit(files)).then(kit=>{setCrewKit(kit);return kit});
}
