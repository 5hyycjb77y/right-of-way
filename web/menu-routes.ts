import site from "../works/works-map.v3.json";
import {districtTrips} from "../works/routes";

// Only these labels and distances appear in the garage. The web builder
// evaluates the same route graph once, keeping the full BIM out of the menu.
export const districts=site.districts.map(d=>d.zoneId);
export const trips=districtTrips(true).trips.map(({from,to,lengthM})=>({from,to,lengthM}));
