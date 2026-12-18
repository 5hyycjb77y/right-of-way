import {Driven,Input} from "../royale/driven";
import {links,posts,path} from "../royale/roads";
import {R,final} from "../royale/rules";
import assert from "node:assert/strict";
const road=links.find(e=>e.width<7.6&&e.len>=8&&path(e.a,e.b)[1]===e.b)!;
assert(road);
const {a,b}=road;
function setup(opposite=false){
 const m=new Driven(384,[1,0]);
 for(const c of m.crews.slice(2)){c.ko="Fixture";c.trip=null}
 for(const c of m.crews.slice(0,2)){
  const reverse=opposite&&c.i===1;
  Object.assign(c,{at:reverse?b:a,trip:null,job:null,ko:"",rig:3+c.i,pick:0,queued:false,checked:true,detour:false,
   offers:[{id:reverse?a:b,name:"Gate",points:2,hold:4,open:0}],release:0,arrive:0,done:false});
 }
 for(let i=0;i<60;i++)m.tick([0,Input.Gas]);
 assert(m.crews[0].trip);return m;
}
for(const opposite of [false,true])for(const eliminated of [false,true]){
 const m=setup(opposite),[l,f]=m.crews;
 for(let i=0;i<250;i++){
  m.tick([Input.Gas,Input.Brake]);assert(l.trip);
  if(opposite)assert(!f.trip);
  else {assert(f.trip);assert(f.trip.progress!<l.trip.progress!);assert(f.trip.end>=l.trip.end+R.tail)}
 }
 if(eliminated)l.ko="Zone";
 for(let i=0;i<400&&f.at!==(opposite?a:b);i++)m.tick([Input.Gas,Input.Gas]);
 assert.equal(f.at,opposite?a:b);if(!eliminated)assert(l.arrive<f.arrive);
}
const m=setup();m.wave=final;m.active=-1;m.t=R.horn-1;m.crews[0].ko="Zone";
m.claims=[{id:posts[0].id,i:0,time:300,entry:293},{id:posts[0].id,i:1,time:305,entry:298}];m.step();
assert.deepEqual(m.log.filter(e=>e.action==="first").map(e=>[e.i,e.points]),[[1,2]]);
console.log("Same/opposing pedals, brake, resume, arrival, knockout and first living claimant passed",road);
