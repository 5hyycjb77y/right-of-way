/** Keep the diagnostic Rolling adapter aligned with the native per-wave order cap. */
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {doctor,load,native} from "./tape-doctor";
import {replay} from "../net/game";
import {roomPlan,reportTicks,type Member} from "../net/protocol";
import {rollingLimit} from "../net/rolling";
import {signature} from "../net/signature";
import {Lockstep} from "../server/lockstep";

const seed=5308,seats=[0,2],ticks=480;
const plan=roomPlan(true,{seed,seats,limit:rollingLimit},"fast");
const players:Member[]=seats.map(seat=>({id:seat+1,seat,engine:"V8",signature:signature()}));
const room=new Lockstep(plan,players,players);
for(let seq=0;seq<ticks/3;seq++){
 for(const p of players)assert(room.input(p,seq,seq<10?[0,0,0]:seq%40<3?[9,1,1]:[1,1,1]));
 assert(room.advance());
 const end=(seq+1)*3;
 if(end%reportTicks===0)for(const p of players)assert(room.report(p,end,room.tape.hashes.slice(-reportTicks)));
}
assert.equal(replay(room.tape).fingerprint(),room.tape.hashes.at(-1));
console.log(JSON.stringify({seed,ticks,native:"exact"}));
mkdirSync("checks/out/soak-3",{recursive:true});
const path="checks/out/soak-3/rolling-order-cap.json";
writeFileSync(path,JSON.stringify(room.tape));
const tape=load(path)[0]!,side={tape,env:native};
const r=doctor(side,side,{live:true});
console.log(JSON.stringify({seed,ticks,doctor:r.cause,firstDifferentTick:r.replay.a??null}));
assert.equal(r.replay.a,undefined,"Tape Doctor must replay the native Rolling order cap");
assert.equal(r.cause,"none");
