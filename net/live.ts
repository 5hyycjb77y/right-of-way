import {XLRoom} from "../works-xl/room";
import {xlVersion} from "./protocol";
import {tables} from "../dist/room-grid";
import type {Survey} from "../prix/course";
import type {Shop} from "../prix/pit";
import {decode} from "../spine/history";
import {roomBase} from "./room-base";
import {Grid} from "./race";
import {Rolling} from "./rolling";
import {isRolling,validatePlan,type Plan} from "./protocol";

let cached:{fit:Survey,shop:Shop}|undefined;
function loadGrid(){
 const {course,shop}=JSON.parse(tables,decode);
 return {fit:{base:roomBase(),...course},shop};
}
// Only live GP needs these tables. Archive replay keeps the cold constructor.
export function createLiveGame(plan:Plan){
 validatePlan(plan);
 if(plan.version===xlVersion)return new XLRoom(plan);
 if(isRolling(plan))return new Rolling(plan);
 const {fit,shop}=cached??=loadGrid();
 return new Grid(plan,fit,shop);
}
