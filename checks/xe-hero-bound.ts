// Optional proof-boundary control, not a game tick.
import {receipts} from "../machines/links";
import {out} from "./xe-shell";
const r=receipts("ambulance","entry")[0], segment=r.segments[9];
out(JSON.stringify(r));
