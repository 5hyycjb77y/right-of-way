// The robot that rides the Klitsa for the checks. It drives through the game's own controls and nothing else.
import {site,spawn,pose} from "../station9/site";
import {practice} from "../machines/free";
import {ImpactRow} from "../station9/impact";
import {SalvageDrive} from "../station9/salvage-drive";
import {roofDrive} from "../station9/roof-drive";
import {contactResponse} from "../station9/contacts";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
export function stage(...options:any[]){
 const world=(site as any)(true,false,undefined,...options),game=spawn(practice(["flatbed","pumper"],world)),truck=game.units[0];
 const row=new ImpactRow(world),shed=new SalvageDrive(world),contacts=contactResponse(world),jump=roofDrive(game,world,shed);
 const berth:any=world.surface,p=()=>pose(truck);
 let held=0;
 const s={world,game,truck,berth,p,get held(){return held},watch:(()=>{}) as ()=>void,
  step(throttle=0,steer=0){
   const start=game.match.log.length,speeds=game.units.map(x=>x.c.v);
   jump.step([{throttle,steer},{}]);
   row.step(game,start,speeds);shed.step(game,start,speeds);contacts.step(game,start,speeds);
   if(truck.until===game.match.tick+44)held++;
   s.watch();
  },
  wait(n:number,until=()=>false){for(let i=0;i<n&&!until();i++)s.step();return until()},
  owners:()=>(berth.current?.tyres??[]).map((t:any)=>t.owner as string|null),
  all:(o:string)=>!!berth.current&&berth.current.tyres.every((t:any)=>t.owner===o),
  // Hold the lane centre. way 1 goes south, -1 backs north.
  roll(way:1|-1,gas:number,until:()=>boolean,n=2500){
   for(let i=0;i<n&&!until();i++){
    const h=p().h+Math.PI/2,want=Math.max(-.065,Math.min(.065,way*(500-p().x)*.17)),e=way*(want-h);
    s.step(way*gas,Math.abs(h-want)<.004?0:Math.sign(e));
   }
   return until();
  },
  quay(){
   truck.c.pose.h=0;
   for(const [n,t,a] of JSON.parse(readFileSync("checks/out/inlet-drive.json","utf8")))for(let i=0;i<n;i++)s.step(t,a);
  },
  board(){
   s.wait(1800,()=>berth.run.released);
   s.roll(1,.18,()=>p().y<=-572.6);
   return s.wait(400,()=>!!berth.trip);
  },
 };
 return s;
}
export type Stage=ReturnType<typeof stage>;
/** One line per tick, at full precision. Two trips are the same when the hashes are. */
export function recorder(s:Stage){
 const h=createHash("sha256");let ticks=0;
 return {tick(){
  const {truck:{c,notice,metres},berth:b}=s,r=b.run;ticks++;
  h.update(JSON.stringify([c.pose,c.v,c.steer,notice,metres,b.trip,b.shift,b.speed,b.parked,b.returned,b.reason,r.tick,r.phase,r.angle,r.gq,r.gd,r.released,r.B.D,
   b.current?.tyres.map((t:any)=>[t.owner,t.under,t.z]),b.current?.fit,b.active?b.hint():0]));
 },get ticks(){return ticks},done:()=>h.digest("hex")};
}
/** The original trip: down to the quay, aboard, across, back and ashore, with the same hands every time. */
export function roundTrip(s:Stage,at:(name:string)=>void=()=>{}){
 const rec=recorder(s);s.watch=()=>rec.tick();
 s.quay();at("quay");s.board();at("aboard");
 for(let i=0,far=false;i<5000&&s.berth.trip;i++){
  s.step(i%120<60?1:-1,1);
  if(!far&&s.berth.shift===171){far=true;at("malahat")}
 }
 at("home");s.wait(1400,()=>s.berth.run.released);
 s.roll(-1,.4,()=>s.p().y>=-537,1600);s.wait(40);at("ashore");
 s.watch=()=>{};
 return {ticks:rec.ticks,hash:rec.done(),held:s.held,log:s.game.match.log.length};
}
