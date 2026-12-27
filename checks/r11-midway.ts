import assert from "node:assert/strict";
import * as T from "three";
import {Doorkeeper} from "../station9/doorkeeper";
import {midway} from "../station9/tide-play";
export function check(){
 const root=document.createElement("div"),scene=new T.Scene(),doors=new Doorkeeper();
 const events:string[]=[];
 const play=midway(root,scene,doors,id=>events.push(id),()=>({depth:[0,0,2],flow:[0,0,3]}));
 function visit(x:number,y:number){
  const tick=(n=1)=>{while(n--){play.step({x,y},true);doors.begin([])}};
  tick();click(0);return tick
 }
 function click(i:number){const b=root.querySelectorAll("button")[i];assert(b);b.click()}
 const msg=()=>root.querySelector("output")!.textContent!;
 const door=visit(73,36);
 door(25);assert(doors.doors[0].q>0);door(140);
 click(2);assert.match(msg(),/Try/);
 [0,2,4].forEach(click);assert.match(msg(),/answered/);
 click(6);door(220);[1,3,0,2].forEach(click);assert.match(msg(),/answered/);
 click(7);assert(doors.doors.every(d=>d.hold==="auto"));console.log("Two door rounds, actual leaf travel, wrong answer, release passed");
 const mirror=visit(486,-783.5);click(1);assert.match(msg(),/Aim NE/);click(2);
 for(const n of [2,3]){click(1);mirror(n*48+36);assert.match(msg(),new RegExp("Matched "+n))}
 click(3);console.log("Mirror bearing and two lighthouse replies passed");
 const race=visit(-114,181);click(0);click(1);race(700);assert.match(msg(),/Amber wins/);
 click(0);click(2);race(700);assert.match(msg(),/Mint wins/);click(4);
 console.log("Float race replay and both paddle lanes passed");
 const crane=visit(-224,151);crane(3);click(2);assert.match(msg(),/gold/);
 for(let k=0;k<2;k++){for(let i=0;i<6;i++)click(1);crane(600);assert.match(msg(),/Settled/);click(2);crane(200);assert.match(msg(),/Cargo up/);click(3)}
 click(4);console.log("Pendulum rejection, settle and repeat lift passed");
 const horn=visit(500,-539);for(const n of [2,4]){
 for(let i=0;i<n;i++)click(0);click(1);horn(n*90);assert.match(msg(),new RegExp("Answered "+n))}
 assert.equal(events.filter(e=>e==="ferry-horn").length,6);console.log("Ferry repeater 2 then 4 calls passed")
 // TESTS
}
