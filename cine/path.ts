import {cameraPathSchema,sampleCameraPath,cameraPathDurationSec} from "../../../moves-answer/packages/bim-kernel/src/camera-path";
import source from "./intro-path.json";
export const validateIntroPath=()=>cameraPathSchema.parse(source);
const path=validateIntroPath();
export const INTRO_DURATION_SEC=cameraPathDurationSec(path);
export const sampleIntroPose=(timeSec:number)=>sampleCameraPath(path,Math.min(INTRO_DURATION_SEC,Math.max(0,timeSec)));
export const NIGHT_HOVER_POSE=sampleIntroPose(INTRO_DURATION_SEC);
export function shotAtTime(t:number){
 const i=[3.5,7.7,12,15.8,19.2,23.4,Infinity].findIndex(end=>t<end);
 return "S0"+(i+1);
}
