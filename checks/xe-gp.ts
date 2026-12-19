// Grand Prix Chrome tape: 18,158 ticks, every tick hash, events, final hash.
import {Race} from "../prix/race";
import {survey} from "../prix/course";
import {load,out} from "./xe-shell";
const file=load("prix.json"),hashes:string[]=load("prix-ticks.json"),t0=Date.now();
const race=new Race(file.config,survey(!!file.config.bell));let first=-1,bad=0;
for(const key of file.inputs){race.step(key);race.sync();if(race.fingerprint()!==hashes[race.tick-1]){bad++;if(first<0)first=race.tick}}
out("gp ticks "+race.tick+" mismatched "+bad+" first "+first+" events "+(JSON.stringify(race.events)===JSON.stringify(file.events)?"match":"DIFFER")+" final "+(race.fingerprint()===file.final?"match":"DIFFER")+" ms "+(Date.now()-t0));
