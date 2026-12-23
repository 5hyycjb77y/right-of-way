// Finds work.json: one unbroken session. Station 9 in the rain, west to the dig, two loads in the tray, a freight stack knocked down,
// up to Chester, down to the quay road, home past Station 9 and back to the dig with the load still aboard.
import {session,type Step} from "./trip/session";
import {follow,rounded,arc,type XY} from "./trip/robot";
import {road,chesterRoad} from "../station9/inlet";
import {writeFileSync} from "node:fs";
const s=session(),tape:Step[]=[],marks:Record<string,number>={};
const mark=(k:string)=>{marks[k]=s.game.match.tick;const p=s.pose();console.log(k,s.game.match.tick,p.x.toFixed(1),p.y.toFixed(1),(p.h*180/Math.PI).toFixed(0),"bed",s.job.bed,"bucket",s.job.bucket,"cut",s.job.cut,"freight",s.row.hits,"hole",s.job.tooth!.removedML,"rain",s.flood.s.ms,s.job.tooth!.shower.active,s.unit.notice,"|",s.hint().job,"|",s.hint().prompt)};
const press=(k:string,n=1)=>{s.press(k);tape.push([n,0,0,k]);for(let i=0;i<n;i++)s.step()};
const work=()=>{let n=0;while(s.job.busy){s.step();n++}if(n)tape.push([n,0,0])};
const plain=road.map(([x,y])=>[x,y] as const),amber=chesterRoad.map(([x,y])=>[x,y] as const);
const go=(line:XY[],r=12,o={})=>tape.push(...follow(s,rounded(line,r),o));
const dome=[-472.5,-155],at=(x:number,y:number):XY=>[dome[0]+x,dome[1]+y];
mark("start");
press("G");
go([[73,10],[73,1]],9,{back:true});
// West on North Road: the truck faces the doors, so back up and turn left.
go([[73,1],[73,10],[-145,10],[-145,-90],[-345,-90],[-345,-155],at(0,0),at(-90,14),at(-126.5,14)],9);
mark("beside the excavator");
press("V");
for(let i=0;i<3;i++){
 press("C");work();mark("cut "+i);
 if(s.job.bucket){press("C");work()}
 // Turn a little for fresh soil.
 for(let k=0;k<6;k++)s.step(0,1);tape.push([6,0,1]);
}
mark("loaded");
press("V");
// Back the way we came, past Station 9, then a fast run at the first striped stack in the freight yard.
go([at(-126.5,14),at(-95,14),at(-95,-5)],9,{back:true});
go([at(-95,-5),at(-95,6),at(-60,6),at(0,0),[-345,-155],[-345,-90],[-145,-90],[-145,10],[175,10],[175,58]],9,{stop:false});
mark("freight");
{let n=0;while(s.unit.c.v>0&&n<240){s.step(1,0);n++}tape.push([n,1,0]);n=0;while((s.row.falling||s.unit.c.v)&&n<1200){s.step();n++}if(n)tape.push([n,0,0])}
mark("stack down");
// Through the cones, drums and pallet in the yard and back over them, so there is something knocked about to find again.
go([[175,63.5],[175,46]],9,{back:true});
go([[175,46],[175,58],[206,58]],9);
go([[206,58],[155,58]],9,{back:true});
mark("cones down");
go([[155,58],[165,58],[165,10],[145,10],[145,-90],[345,-90],...plain.slice(4,-2),[500,-420],...amber],9);
mark("Chester");
const turn=arc(140,-584,16,Math.PI,2*Math.PI);
go([...turn,[156,-566],[153,-553],[153,-545],[159,-538],[170,-533],...amber.slice(0,-30).reverse().filter(([x])=>x>174),[500,-432],[500,-411]],9);
mark("quay road");
go([[500,-411],...plain.slice(4,-2).reverse(),[345,-90],[145,-90],[145,10],[-145,10],[-145,-90],[-345,-90],[-345,-155],at(0,0),at(-34,0)],14);
mark("back at the dig");
writeFileSync("checks/trip/work.json",JSON.stringify(tape));
writeFileSync("checks/trip/work-marks.json",JSON.stringify(marks));
console.log(tape.length,"key changes",tape.reduce((a,b)=>a+b[0],0),"ticks");
console.log(s.game.match.log.map(e=>e.tick+" "+e.call?.text));
