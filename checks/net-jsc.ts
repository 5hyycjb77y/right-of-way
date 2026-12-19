// One-off real-shell replay. Load the supplied UTF-8/clone prelude first.
import {createGame} from "../net/game";
import {signature} from "../net/signature";
import type {Tape} from "../net/protocol";
declare const DATA:string,readFile:(p:string)=>string,print:(s:string)=>void;
const tape:Tape=JSON.parse(readFile(typeof DATA==="string"?DATA:"checks/out/net-tape.json"));
const race=createGame(tape.plan);
let first=0,bad=0,count=0;
for(const frame of tape.frames){
 for(const hash of race.play(frame)){
  if(hash!==tape.hashes[count]){bad++;if(!first)first=count+1}
  count++;
 }
}
print(JSON.stringify({signature:signature(),count,bad,first,final:race.fingerprint()}));
if(!count||bad||tape.hashes.length!==count||tape.reason!=="finish")throw Error("NET replay failed");
