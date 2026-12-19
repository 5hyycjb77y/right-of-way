// The web build substitutes an empty catalogue and a content-addressed manifest.
// Referees, archived tape readers and offline checks have all three local bakes.
import silo from "./silo.json";
import deck from "./deck.json";
import portal from "./portal.json";
import type {Baked} from "./generate";
import type {BuildingId} from "./layouts";
export const catalogue:Partial<Record<BuildingId,Baked>>={silo,deck,portal};
export const files:Partial<Record<BuildingId,{url:string,hash:string,physics:string}>>={};
