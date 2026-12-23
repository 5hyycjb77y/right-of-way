import civil from "../overnight/civil/viewer.html";
import replay from "../overnight/night-replay-01/fixed.html";
import ferry from "../station9/last-ferry.html";
import moon from "../station9/moon.html";
import ring from "../station9/ring-exhibit.html";
import yard from "../station9/yard.html";
import soil from "../station9/clay.jpg";

const pages={civil,ferry,moon,replay,ring,yard};
export type Exhibit=keyof typeof pages;

// The single-file page already holds every exhibit, so it opens in the same tick.
export function exhibit(name:Exhibit,show:(html:string,ok:boolean)=>void){show(pages[name],true)}
export const clay=()=>soil;
