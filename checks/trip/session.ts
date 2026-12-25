// One Works XL solo session without a page: the same parts, in the same order, as launchFree() with start=dig-west.
// Drawing, sound and menus are left out. Everything that owns state is here.
import {Scene} from "three";
import * as xl from "../../station9/site";
import {practice} from "../../machines/free";
import {Bowl,localTruck} from "../../station9/bowl";
import {openShift} from "../../station9/shift";
import {Flood} from "../../station9/flood";
import {ImpactRow} from "../../station9/impact";
import {SalvageDrive} from "../../station9/salvage-drive";
import {roofDrive} from "../../station9/roof-drive";
import {contactResponse} from "../../station9/contacts";
import {yardRound} from "../../station9/yard-round";
import {coastHint} from "../../station9/inlet";
import {bypass} from "../../station9/detour";

export type Step=[ticks:number,throttle:number,steer:number]|[ticks:number,throttle:number,steer:number,press:string];
export type Store=Map<string,string>;
export function session(disk:Store=new Map(),storage:()=>any=()=>({getItem:(k:string)=>disk.get(k)??null,setItem:(k:string,v:string)=>{disk.set(k,v)}}),doors=false){
 const job=new Bowl(),shift=openShift(job,storage);
 // The last arguments are the ferry's landing at Malahat and the street behind it, both on by default on the page. A game without them ignores them.
 const world=(xl.site as any)(true,false,job,true,true,doors) as ReturnType<typeof xl.site>,loader=job.tooth!.loader;
 loader.sync();world.obstacles.push(loader.obstacle as any);
 job.crawler!.obstacle=world.obstacles.find(b=>b.id==="Track base") as any;
 job.crawler!.sync();
 const row=new ImpactRow(world),salvage=new SalvageDrive(world);
 const yard=yardRound(new Scene(),row,salvage),contacts=contactResponse(world);
 const game=xl.spawn(practice(["flatbed","pumper"],world)),jump=roofDrive(game,world,salvage);
 job.excavating=!!job.bucket;game.units[0].c.pose.h=90;
 const flood=new Flood(xl.ground.heightM,storage);
 const truck=()=>localTruck(game.units[0].c),u=game.units[0];
 function press(code:string){
  // The keyboard rules of free-screen.ts for a driver in the cab, not on foot.
  if(code==="G"){if(Math.hypot(xl.pose(u).x-74.5,xl.pose(u).y-28.5)<55)flood.start();else job.tooth!.shower.restart()}
  else if(code==="N")flood.drain();
  else if(code==="V"){
   if(loader.active){if(!loader.cycle){loader.active=false;job.excavating=false}}
   else job.swapOnce(truck());
  }else if(code==="C"){if(loader.active)loader.begin(job,truck());else if(!jump.active)job.request(truck())}
  else if(code==="K"){if(!job.busy&&!job.bucket&&!loader.cycle&&!truck().v&&job.spotted(truck())){loader.active=!loader.active;job.excavating=true}}
  else throw Error("Unknown key "+code);
 }
 function step(gas=0,turn=0){
  yard.advance(game.units);
  job.tooth!.shower.tick();
  flood.tick();
  if(loader.active)loader.step(job,truck(),gas,turn);else job.crawl(gas,turn,truck());
  job.tick(job.busy&&job.onePress?truck():undefined);
  shift.step();
  const start=game.match.log.length,speeds=game.units.map(u=>u.c.v);
  jump.step([job.locked?{}:{throttle:gas,steer:turn},{}]);
  row.step(game,start,speeds);salvage.step(game,start,speeds);contacts.step(game,start,speeds);yard.scatter(game.units);
 }
 function hint(){
  const p=u.c.pose,t=truck();
  if(p.x===undefined)return "";
  const cue=job.tooth&&!job.excavating&&job.bed&&!job.spoil(t)?bypass(t):"";
  return {job:cue||job.hint(t),coast:coastHint(p.x/1000,p.y/1000),prompt:xl.prompt(u)};
 }
 return {job,shift,world,row,salvage,yard,contacts,game,jump,flood,truck,press,step,hint,disk,unit:u,pose:()=>xl.pose(u),
  /** What pagehide does: both saves are flushed to storage. */
  leave(){shift.flush();flood.flush()},
  /** The parts of hero.state() that own state, plus the soil and water behind them. */
  state(){
   const t=job.tooth!,q=yard.snapshot();
   return JSON.parse(JSON.stringify({
    tick:game.match.tick,
    units:game.units.map(u=>({t:u.t,pose:u.c.pose,v:u.c.v,steer:u.c.steer,q:u.q,targets:u.targets,notice:u.notice})),
    pose:xl.pose(u),impact:contacts.last??null,
    loading:{...loader.record(),active:loader.active,cycle:loader.cycle,bed:job.bed,bucket:job.bucket,removed:t.removedML,piles:job.piles},
    hollow:t.shower.stats(),apron:{depth:flood.depth,open:flood.opened,time:flood.s.ms,notice:flood.notice},
    salvage:{down:salvage.down,tick:salvage.sim.tick,bays:salvage.bays},
    freight:{hits:row.hits,falling:row.falling,elapsed:row.elapsed},
    yard:q,
   }));
  },
  hash:()=>game.hash()};
}
export function play(s:ReturnType<typeof session>,tape:readonly Step[],each?:(tick:number)=>void){
 for(const [n,gas,turn,key] of tape){
  if(key)for(const k of key)s.press(k);
  for(let i=0;i<n;i++){s.step(gas,turn);each?.(s.game.match.tick)}
 }
 return s;
}
