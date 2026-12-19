// Read the shipped Lockstep's generated tape, and identify a first mismatch.
import {replay} from "../net/race";
import type {Tape} from "../net/protocol";
import {load,out} from "./xe-shell";
const t=load("away.json") as Tape;
if(t.plan.version!=="row-gp/2"||!t.assisted||!t.transfers?.some(x=>x.rule==="takeover")||!t.transfers?.some(x=>x.rule==="handback"))throw Error("wrong NET-2 tape");
const r=replay(t);
out("NET-2 takeover + handback matched "+t.hashes.length+" ticks "+r.fingerprint());
