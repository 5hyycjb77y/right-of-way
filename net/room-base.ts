import {site} from "../dist/room-grid";
import {decode} from "../spine/history";
import type {Survey} from "../prix/course";

// Worker and offline builds have no preloaded Works site.
export function roomBase():Survey["base"]{return JSON.parse(site,decode)}
