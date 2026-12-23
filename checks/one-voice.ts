// Two first-time players picked 519 Chester on the map, and the card went on sending them to the Astrodome. Written before measuring:
//  1. With a place picked, the card says what the map says, word for word, at every tick the truck is on land with nothing to refuse it. In both settings.
//  2. It never names the west route or another place while you are on your way to the one you picked.
//  3. Arriving forgets the place, and the card goes back to what it says without one.
//  4. On the water and at the ferry the ferry does the talking.
//  5. Picking a place never reaches the truck: the same keys end in the same state.
// node: one-voice [deaf]   Planted fault, must go red. deaf: the card never hears which place was picked, as before.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {session,play,type Step} from "./trip/session";
import {guide,places,way} from "../station9/way";
import {plain} from "../station9/site";
import * as words from "../station9/say";
const read=(k:string)=>JSON.parse(readFileSync("checks/trip/"+k+".json","utf8")) as Step[],deaf=process.argv.includes("deaf");
const place=(n:string)=>places.find(p=>p.name===n)!;
// Whatever a truck can run into on this map gets a name with no part number in it.
const things=(session().world.obstacles as any[]).map(o=>String(o.id));
for(const id of things)for(const why of ["60 mm buffer · ","Blocked · "]){const t=plain(why+id);assert.match(t,/^Too close to [A-Za-z][A-Za-z ,']+ · Back off$/,id+" reads as: "+t)}
assert.equal(plain("60 mm buffer · loop-hall--1-461"),"Too close to the loop hall · Back off");assert.equal(plain("Klitsa · Check your line"),"Klitsa · Check your line");
console.log(new Set(things).size,"things to run into, none named by a part number:",[...new Set(things.map(id=>plain("Blocked · "+id).slice(13,-11)))].join(", "));
// Where each recorded drive is going, in order.
{
 const tape="whole",stops=["519 Chester","Ferry","Station 9"] as const,s=session(),plain=session(),both=[false,true].map(near=>({speak:words.speaker({near}),bare:words.speaker({near})})),disk={name:""},g=guide({read:()=>disk.name,write:n=>{disk.name=n}});
 let k=0,same=0,arrived:string[]=[],ferry=0;g.pick(place(stops[0]));
 play(s,read(tape),tick=>{
  const p=s.unit.c.pose,at=[p.x/1000,p.y/1000,p.h*Math.PI/180] as const,to=g.to,map=to&&to.name+" · "+way(to,...at),going=g.line(...at);
  const said=both.map(b=>[b.speak(s.unit,tick,s.job,undefined,deaf?undefined:going),b.bare(s.unit,tick,s.job)]),text=said[0][0];
  const here="tick "+tick+" E "+at[0].toFixed(0)+" N "+at[1].toFixed(0)+": "+text;
  if(to&&!g.to){arrived.push(to.name+" at "+tick);for(const [now,without] of said)assert.equal(now,without,"arrived, and the card is not back to normal, "+here);if(stops[k+1])k++;}
  if(!g.to&&k<stops.length&&!arrived.some(a=>a.startsWith(stops[k]+" "))&&s.unit.c.v&&Math.hypot(at[0]-place(stops[k-1]??"Station 9").x,at[1]-place(stops[k-1]??"Station 9").y)>60&&(k<2||at[1]> -545&&tick>20000))g.pick(place(stops[k]));
  if(!going)return;
  if(s.unit.until>tick)return;
  if(at[1]< -549&&at[0]>465){ferry++;return}
  if(words.ends(s.unit)){assert.equal(text,words.ends(s.unit));return}
  for(const [now] of said)assert.equal(now,map,"the card and the map disagree, "+here);assert.doesNotMatch(text,/west route/);same++;
 });
 play(plain,read(tape),()=>{});
 assert.equal(s.hash(),plain.hash(),"picking a place reached the truck");
 assert.deepEqual(arrived.map(a=>a.replace(/ at .*/,"")),[...stops],"never arrived: "+arrived);
 assert.ok(same>1500);assert.equal(disk.name,"","an old place would come back next time");
 console.log("both settings | card and map the same for",same,"ticks | arrived",arrived.join(", "),"| ends the same as without a place");
}
const again=guide({read:()=>"519 Chester",write(){}});assert.equal(again.to?.name,"519 Chester");
assert.equal(guide({read:()=>"nowhere",write(){}}).to,undefined);
console.log("a place is remembered when the page opens again, and a name it doesn't know is ignored");
