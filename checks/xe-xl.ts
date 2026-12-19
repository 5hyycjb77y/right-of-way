// Works XL Chrome record: 15 replays, 205,840 ticks.
import {suite} from "../works-xl/replay";
import {load,out} from "./xe-shell";
const chrome:any[]=load("xl-chrome.json"),t0=Date.now(),results:any[]=suite();let ticks=0;const bad:number[]=[];
results.forEach((r,i)=>{ticks+=r.tick;if(JSON.stringify(r)!==JSON.stringify(chrome[i]))bad.push(i)});
out("xl results "+results.length+"/"+chrome.length+" ticks "+ticks+" mismatched "+bad.length+" "+bad.join(",")+" ms "+(Date.now()-t0));
