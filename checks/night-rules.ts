import assert from "node:assert/strict";
import {DemoGame,planFor} from "../modes/demo-day/game";
import {rivalPlan} from "../modes/demo-day/rivals";
import {roundSite,markedCut,rotation} from "../modes/demo-day/sites";
import {order} from "../modes/demo-day/order";
import {choose,board,beginNight,points,quayRigs,rejoin,score,type Night} from "../night/room";
import {lineup} from "../night/playlist";
import type {Member} from "../net/protocol";

assert.deepEqual(lineup("quick",6),["dash","prix","demo"]);
assert.deepEqual(lineup("full",6),["dash","prix","coop","rolling","demo"]);
assert.deepEqual(lineup("surprise",6),lineup("surprise",6));
assert.notDeepEqual(lineup("surprise",6),lineup("surprise",7));
assert.equal(new Set(lineup("surprise",6)).size,5);
for(const bad of [[],Array(7).fill("dash"),["not-a-mode"],["dash",null],"dash",{}])
 assert.equal(lineup("custom",6,bad as never),undefined);

// Rival assignment follows roster position and round parity, never a seat number.
const seats=[3,5,0,4],drivers=seats.map((seat,i):Member=>({id:i+1,seat,engine:"V8",signature:"fixture"}));
for(const [i,site] of rotation.entries()){
 const round=i+1,plan=rivalPlan(5308,seats,round,roundSite(round)),game=new DemoGame(plan);
 let waits=0,cuts=0;
 while(!game.done){
  for(const q of game.pair!){
   assert.equal(q.buildingId,site);
   if(!q.stacks||q.shed||site==="shed")continue;
   const command=order(q),cut=markedCut(q);
   assert.equal(command.key,cut?.key??0);
   if(cut){assert(command.text.includes(cut.name));cuts++}
   else{
    assert(command.text.endsWith("settling"));
    if(site==="deck"&&q.bays[3].start>=0&&q.bays[4].start<0)waits++;
   }
  }
  game.advance(seats.map(()=>0),255);
 }
 if(site!=="shed")assert(cuts>0);
 if(site==="deck")assert(waits>0,"no joint wait sampled");
 assert(game.pair!.every(q=>q.finished&&order(q).text==="Road clear"));
}
assert.deepEqual(quayRigs(drivers,2,true).slice(0,4),["Tide · Reach stacker","Tide · Flatbed","Amber · Flatbed","Tide · Wheel loader"]);
assert.equal(quayRigs(drivers,2,false)[7],"Telehandler");
const rivals=new DemoGame(rivalPlan(6,seats,2));
const [a,b]=rivals.pair!;
a.tick=b.tick=a.finished=b.finished=800;
assert.deepEqual(points(rivals),[4,4,4,4]);
b.penalty=180;
assert.deepEqual(points(rivals),[0,8,0,8]);
const crew=new DemoGame(planFor(6,seats));
assert.deepEqual(points(crew),[2,2,2,2]);

const room:{night?:Night}={};
choose(room,{round:1,revision:0,action:"custom",formats:["demo","coop"]});
const n=room.night!;
score(n,1,rivals,drivers);
const play={cue:"collapse" as const,tick:400,seat:0,startTick:160,endTick:640,caption:"Drop"};
score(n,2,crew,drivers,play);
const result=board(JSON.parse(JSON.stringify(n)),drivers.slice(1));
assert.deepEqual(result.best,{round:2,play});
assert.deepEqual(result.standings.map(r=>[r.id,r.points,r.away]),[[2,10,false],[4,10,false],[1,2,true],[3,2,false]]);
beginNight(n);
assert.equal(n.best,undefined);
assert.deepEqual(board(n,drivers).standings.map(r=>r.points),[0,0,0,0]);
// A repeat replaces a participant's points and keeps absent players' results.
score(n,3,rivals,drivers,undefined,{2:"private-fixture"});
choose(room,{action:"repeat",round:1,revision:n.revision});
score(n,4,new DemoGame(rivalPlan(6,seats.slice(2),3)),drivers.slice(2));
const gone=board(n,drivers.slice(2));
assert.equal(gone.standings.find(row=>row.id===2)?.points,8);
assert(!JSON.stringify(gone).includes("private-fixture"));
assert(rejoin(n,[{member:{...drivers[1],id:9},ticket:{jti:"private-fixture"}}]));
const back=board(n,[{...drivers[1],id:9}]);
assert.equal(back.standings.find(row=>row.id===9)?.points,8);
assert(!back.standings.some(row=>row.id===2));
assert.deepEqual(back.rounds,[3,4]);
choose(room,{action:"skip",round:1,revision:n.revision});
assert.equal(n.index,2);
assert.deepEqual(n.rounds,[3,4]);
console.log("Night rules passed • lineups, rivals, co-op, standings, pick and fresh start");
