// A save from before Chester existed (written by the older source tree, see RESULT.md), opened in this build, then the same family trip.
import assert from "node:assert/strict";
import {session,play,type Step} from "./trip/session";
import {reading} from "../station9/survey";
import {supported} from "../overnight/civil/site-ground";
import {existsSync,readFileSync,writeFileSync} from "node:fs";
const read=(k:string)=>JSON.parse(readFileSync("checks/trip/"+k+".json","utf8"));
// 680 KB, so it travels beside the patch. Put it in checks/fixtures/.
const save=["checks/fixtures/before-chester.json","checks/out/trip/before-chester.json"].find(existsSync);
assert.ok(save,"Copy before-chester.json into checks/fixtures/ first");
const old=JSON.parse(readFileSync(save,"utf8")) as Record<string,string>,dig=JSON.parse(old["row.xl.north.r09.1"]),storm=JSON.parse(old["row.xl.s9.watershed.1"]),stakes=JSON.parse(old["row.survey.tooth.1"]);
if(process.argv[2]==="fault")old["row.xl.north.r09.1"]=old["row.xl.north.r09.1"].replace('"bed":'+dig.bed,'"bed":'+(dig.bed+300));
const disk=new Map(Object.entries(old)),s=session(disk),fresh=session();
console.log("dig",s.shift.status,"| storm",JSON.stringify(s.flood.notice),"ms",s.flood.s.ms,"| bed",s.job.bed,"L, piles",s.job.piles.length,"hole",s.job.tooth!.removedML,"mL, cut",s.job.cut);
assert.equal(s.shift.status,"Restored");assert.equal(s.flood.notice,"");
assert.deepEqual([s.job.bed,s.job.bucket,s.job.piles,s.job.cut],[dig.bed,dig.bucket,dig.piles,dig.cut]);
assert.ok(s.flood.s.ms>0&&s.job.bed>0&&s.job.piles.length>0);
// The field book checks each stake against the ground it was set on. Same rule here.
for(const p of stakes)assert.ok(supported(p.i)&&JSON.stringify({...reading(s.job,p.i),cut:p.cut,el:p.el})===JSON.stringify(p),"Stake refused");
const hole=s.job.tooth!.removedML,ms=s.flood.s.ms;
for(const part of ["up","down","home"]){
 const tape=read(part) as Step[];play(s,tape);play(fresh,tape);
 if(part==="up")writeFileSync("checks/out/trip/node-old.json",JSON.stringify(s.state()));
 // A saved dig must not change how the truck drives.
 assert.deepEqual(s.state().units,fresh.state().units,part);
 console.log(part,"truck same as in a new game",JSON.stringify([s.pose().x,s.pose().y].map(v=>+v.toFixed(3))));
}
assert.deepEqual([s.job.bed,s.job.piles,s.job.tooth!.removedML],[dig.bed,dig.piles,hole]);
assert.equal(s.flood.s.ms,ms+200*s.game.match.tick);
s.leave();
// The dig is written small under one new name. Every old name is still there, and the old dig to the last character, so the older game opens it.
assert.deepEqual([...disk.keys()].sort(),[...Object.keys(old),"row.xl.north.r09.2"].sort(),"The save names changed");
assert.equal(disk.get("row.xl.north.r09.1"),old["row.xl.north.r09.1"],"The old dig was written over");
const again=session(disk);assert.deepEqual([again.job.bed,again.job.tooth!.removedML,again.flood.s.ms],[s.job.bed,hole,s.flood.s.ms]);
console.log("old save made the trip, saved and opened again");
