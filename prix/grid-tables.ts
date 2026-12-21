import {tables} from "../dist/room-grid";
import {decode} from "../spine/history";
import type {Survey} from "./course";
import type {Shop} from "./pit";

// The build checks this standard Works course and every equipment variant
// byte-for-byte against a fresh survey. Each launch gets its own tables.
export function standardGrid(base:Survey["base"]):{fit:Survey,shop:Shop}{
 const {course,shop}=JSON.parse(tables,decode);
 return {fit:{base,...course},shop};
}
