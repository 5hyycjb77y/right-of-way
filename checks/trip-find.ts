// Finds the two missing tapes with the robot in trip/robot.ts and writes them beside it.
// Rerun this only when the road or the truck changes. checks/trip.ts replays what is on disk.
import {session,play,type Step} from "./trip/session";
import {follow,rounded,arc,type XY} from "./trip/robot";
import {bays} from "../station9/site";
import {road,chesterRoad} from "../station9/inlet";
import {readFileSync,writeFileSync} from "node:fs";
const read=(k:string)=>JSON.parse(readFileSync("checks/trip/"+k+".json","utf8")) as Step[];
const save=(k:string,t:Step[])=>{writeFileSync("checks/trip/"+k+".json",JSON.stringify(t));console.log(k,t.length,"key changes",t.reduce((a,b)=>a+b[0],0),"ticks")};
const plain=road.map(([x,y])=>[x,y] as const),amber=chesterRoad.map(([x,y])=>[x,y] as const);
{
 // Home: from the end of down.json, up the coast road, west on North Road, right into bay 03 and stop.
 const s=play(session(),[...read("up"),...read("down")]);
 const bay=bays[2],line=[[500,-411] as const,...plain.slice(4,-2).reverse(),[345,-90],[145,-90],[145,10],[bay,10],[bay,53]] as XY[];
 save("home",follow(s,rounded(line,14)));
 console.log(s.pose(),s.hint().prompt,s.game.match.log.length);
}
{
 // Missed: hold the coast road straight past the amber turn, stop on the quay, loop left on the open slab, turn up the hill.
 const s=session(),tape=follow(s,[[73,10],[73,1]],{back:true});
 const south=rounded([[73,1],[73,10],[145,10],[145,-90],[345,-90],...plain.slice(4,-2),[500,-420],[500,-482]],9);
 tape.push(...follow(s,south));
 console.log("stopped past the turn",s.pose(),s.game.match.tick,s.hint());
 const loop=[...arc(514,-490,14,Math.PI,2*Math.PI),...arc(514,-476,14,0,Math.PI/2),[486,-462] as const,...amber.slice(13)] as XY[];
 tape.push(...follow(s,[[500,-482],...loop]));
 save("missed",tape);
 console.log(s.pose(),s.game.match.log.map(e=>e.call?.text),s.hint());
}
