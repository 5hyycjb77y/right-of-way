import {writeFileSync} from "node:fs";
import {survey} from "../prix/course";
import {paddock} from "../prix/pit";
import {encode} from "../spine/history";

// Keep the history bytes as strings. JS literal transforms must never touch
// the clearance numbers. The web bundle already carries the Works base.
const fit=survey(false),shop=paddock(fit);
const {base,...course}=fit;
const literal=(value:unknown)=>JSON.stringify(JSON.stringify(value,encode));
writeFileSync("dist/room-grid.ts",
 `export const tables=${literal({course,shop})};\nexport const site=${literal(base)};\n`);
console.log("Room grid",fit.id);
