import type {CrewKit} from "./avatar/runtime";
import type {CrewView} from "./crew-view";
export {crewSpec} from "./crew-state";
export type CrewViewCtor=new (kit:CrewKit)=>CrewView;
let kit:CrewKit|undefined;
let viewCtor:CrewViewCtor|undefined;
export function getCrewKit(){return kit}
export function setCrewKit(next:CrewKit){kit=next}
export function getCrewViewCtor(){return viewCtor}
export function setCrewViewCtor(ctor:CrewViewCtor){viewCtor=ctor}
