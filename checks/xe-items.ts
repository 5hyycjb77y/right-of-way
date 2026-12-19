// ITEMS-1 Chrome tape (Finish.json): 16,702 ticks under the archived item rules.
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {load,out} from "./xe-shell";
const tape=load("Finish.json"),trace:string[]=load("items-ticks.json"),t0=Date.now();
const r=new Race(tape.config,survey(!!tape.config.bell),"","archive-items1");let first=-1,bad=0;
for(const n of tape.inputs){r.step(n);r.sync();if(r.fingerprint()!==trace[r.tick-1]){bad++;if(first<0)first=r.tick}}
out("items ticks "+r.tick+" mismatched "+bad+" first "+first+" events "+(JSON.stringify(r.events)===JSON.stringify(tape.events)?"match":"DIFFER")+" final "+(r.fingerprint()===tape.final?"match":"DIFFER")+" ms "+(Date.now()-t0));
