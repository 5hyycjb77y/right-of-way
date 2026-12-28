import type {Group} from "three";
import type {Unit} from "../machines/free";
import type {TerrainHeight} from "./support";
export function surveyPickup(group:Group,height:TerrainHeight):(u:Unit)=>number[];
