// Finds whole.json: the trip with no cut. Station 9, the south road, 519 Chester, down to the quay, across on the Klitsa and back,
// ashore in reverse, home to a bay. The ferry's timing decides this tape. If the ferry changes, run this again.
import {session,play,type Step} from "./trip/session";
import {follow,rounded,arc,HOLD,type XY} from "./trip/robot";
import {bays} from "../station9/site";
import {road,chesterRoad} from "../station9/inlet";
import {readFileSync,writeFileSync} from "node:fs";
const s=play(session(),JSON.parse(readFileSync("checks/trip/up.json","utf8")) as Step[]),tape=JSON.parse(readFileSync("checks/trip/up.json","utf8")) as Step[];
const u=s.unit,berth=s.world.surface,marks:Record<string,number>={};
const plain=road.map(([x,y])=>[x,y] as const),amber=chesterRoad.map(([x,y])=>[x,y] as const);
const mark=(k:string)=>{marks[k]=s.game.match.tick;const p=s.pose();console.log(k.padEnd(10),s.game.match.tick,p.x.toFixed(2),p.y.toFixed(2),p.z.toFixed(2),"|",berth.hint(),"|",u.notice)};
const press=(gas:number,turn:number,n=HOLD)=>{const e=tape.at(-1)!;if(e[1]===gas&&e[2]===turn)e[0]+=n;else tape.push([n,gas,turn]);for(let i=0;i<n;i++)s.step(gas,turn)};
const wait=(until:()=>boolean,limit:number)=>{for(let i=0;i<limit&&!until();i+=HOLD)press(0,0);if(!until())throw Error("Waited too long: "+berth.hint())};
mark("Chester");
tape.push(...follow(s,rounded([...arc(140,-584,16,Math.PI,2*Math.PI),[156,-566],[153,-553],[153,-545],[159,-538],[170,-533],...amber.slice(0,-30).reverse().filter(([x])=>x>174&&x<484),[500,-462],[500,-526]],9)));
mark("at the gate");
wait(()=>berth.run.released,2400);mark("green");
// Down the ramp at walking pace, steering for the middle of the deck.
const lane=(sign:number)=>{const p=s.pose(),h=p.h+Math.PI/2,to=Math.max(-.065,Math.min(.065,(sign>0?500-p.x:p.x-500)*.17));return Math.abs(h-to)<.004?0:sign*Math.sign(to-h)};
for(let i=0;i<4000&&s.pose().y> -574;i+=HOLD)press(u.c.v<1700?1:0,lane(1));
wait(()=>berth.trip>0,600);mark("sailing");
wait(()=>berth.shift>170.9,3000);mark("Malahat");
const dock=berth as any;
if(dock.landing){
 // With the landing she lies there until the truck has moved and stopped in the bay again. Forward a little, back a little.
 wait(()=>dock.docked&&dock.far.gear.released,3000);mark("open");
 press(1,0,12);wait(()=>u.c.v===0,120);press(-1,0,12);wait(()=>u.c.v===0,120);mark("moved");
}
wait(()=>!berth.trip,9000);wait(()=>berth.run.released,2400);mark("home green");
for(let i=0;i<4000&&s.pose().y< -522;i+=HOLD)press(u.c.v> -1700?-1:0,lane(-1));
press(0,0,60);mark("ashore");
// Back round to the west on the wide slab, then forward up the coast road.
tape.push(...follow(s,rounded([[500,-521],[500,-496],[484,-496]],11),{back:true}));mark("turned");
const y=s.pose().y,x=s.pose().x;
tape.push(...follow(s,rounded([[x,y],[500,y],[500,-411],...plain.slice(4,-2).reverse(),[345,-90],[145,-90],[145,10],[bays[2],10],[bays[2],53]],11)));
mark("parked");
console.log(tape.length,"key changes",tape.reduce((a,b)=>a+b[0],0),"ticks",s.game.match.log.map(e=>e.tick+" "+e.call?.text),s.hint().prompt);
writeFileSync("checks/trip/whole.json",JSON.stringify(tape));writeFileSync("checks/trip/whole-marks.json",JSON.stringify(marks));
