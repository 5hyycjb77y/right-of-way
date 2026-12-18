import type {CrewKit} from "./avatar/runtime";
export {crewSpec} from "./crew-state";
let kit:CrewKit|undefined;
export function getCrewKit(){return kit}
export function setCrewKit(next:CrewKit){kit=next}
