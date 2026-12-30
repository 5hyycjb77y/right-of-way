import {stadium,clearRig,inBowl} from "./rain-dome/state";
// The drive itself in one save: where both rigs stand, the clock, what has been knocked over, who is where, and the ferry.
// The dig and the two waters keep their own. This one notes how far the rain had got, so all of them open at the same moment.
import {checkSweptPath} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {prefilterSweptObstacles} from "../spatial";
import {stand} from "../spine/referee";
import {crewBoxes} from "../mech/bodies";
import {vehicle} from "../machines/rig";
import {isResponseRig,isYardRig} from "../machines/free-fleet";
import {yardLayers,mastTop} from "../machines/yard-tools";
import {boosted} from "../machines/boost";
import type {Practice,Site,Unit} from "../machines/free";
import type {Bowl} from "./bowl";
import type {openShift} from "./shift";
import type {Flood} from "./flood";
import type {ImpactRow} from "./impact";
import type {SalvageDrive} from "./salvage-drive";
import type {yardRound} from "./yard-round";
import type {contactResponse} from "./contacts";
import {sha256Text} from "./flood-engine/hash.mjs";
import {decks,type Berth} from "./klitsa/berth";
import {pose,spawn} from "./site";
import {blocksRig} from "./cabs";

export const key="row.xl.drive.1";
const version=1;
// Sixty ticks a second. Written once things have been still for a third of a second, and every five seconds while they are not.
const settled=20,often=300,retry=600;
/** Rain is the same every time, so water saved a little earlier is run on to the drive's own moment. This many ticks take about a second. */
export const most=1500;

type Store=Pick<Storage,"getItem"|"setItem">;

// There is one consignment on the restart run. Inventory is derived from its
// receipt, so a repeated call cannot add flour or move the time of delivery.
export function ridgeBakery(){
 let receipt:unknown,at:number|undefined,kept=false;
 return {
  load(value:unknown,fair:number){
   receipt=value;
   const r=value as {version?:number;at?:number}|undefined;
   at=r?.version===1&&typeof r.at==="number"&&Number.isSafeInteger(r.at)&&r.at>=0&&r.at<=fair?r.at:undefined;
   kept=at!==undefined;
  },
  receive(tick:number){
   if(receipt!==undefined||!Number.isSafeInteger(tick)||tick<0)return false;
   receipt={version:1,at:tick};at=tick;
   return true;
  },
  save(){return receipt},
  written(){kept=at!==undefined},
  read(){return {at,kept,stock:at!==undefined?7:receipt===undefined?4:null}}
 };
}
// A job page borrows just the world from the parked trip. Never serialize
// the visit's loaner vehicles, operator, local mission or vehicle clock.
export function visitWorld(clock:()=>number,storage:()=>Store=()=>localStorage){
 const ridge=ridgeBakery();
 let last:string|null=null,store:Store|undefined,trip:any={clockOnly:true,fair:0};
 try{
  const db=storage();last=db.getItem(key);
  if(last!==null){
   const box=JSON.parse(last);
   if(box.drive!==version||typeof box.body!=="string"||sha256Text(box.body)!==box.sum)return;
   const a=JSON.parse(box.body);
   if(!Number.isSafeInteger(a.fair)||a.fair<0||(!a.clockOnly&&!Array.isArray(a.units)))return;
   trip=a;
  }
  store=db;
 }catch{return}
 let channel:{save():unknown}|undefined;
 function flush(){
  if(!channel||!store)return false;
  try{
   if(store.getItem(key)!==last){store=undefined;return false}
   const body=JSON.stringify({...trip,fair:clock(),north:channel.save(),ridge:ridge.save()});
   const raw=JSON.stringify({drive:version,sum:sha256Text(body),body});
   if(raw!==last){store.setItem(key,raw);last=raw}
   ridge.written();
   return true;
  }catch{return false}
 }
 return {ridge,start:trip.fair as number,flush,step(){if(clock()%often===0)flush()},
  attach(stream:{resume(a:unknown,t:number):boolean;save():unknown}){
   if(trip.north!==undefined&&!stream.resume(trip.north,trip.fair))return false;
   ridge.load(trip.ridge,trip.fair);
   channel=stream;return true;
  }};
}
type Who={who:number;/** One of the crew, counted on from the family. An older build reads `who` and sees one of the four. */crew?:number;foot?:number[];chair?:number};
export interface Drive{
 machinery?:import("./live-yard").LiveYard;
 game:Practice;world:Site;job?:Bowl;shift?:ReturnType<typeof openShift>;flood:Flood;
 row:ImpactRow;salvage:SalvageDrive;yard:ReturnType<typeof yardRound>;contacts:ReturnType<typeof contactResponse>;
 stands?:import("./rain-dome/turns").Conversion;
 jump?:{readonly active:boolean};
 walk?:{save():Who;load(a:Who):boolean;savedChairHeading?(a:Who):number|undefined};
 /** Which rig has the keys, and the fair's own clock. */
 seat:{follow:number;fair:number};
}

export function openDrive(d:Drive,storage:()=>Store=()=>window.localStorage){
 const ridge=ridgeBakery();
 const {game,job:dig,shift,flood,row,salvage,yard,contacts,walk,seat}=d,{units,match}=game;
 // Nothing has moved yet, so this is the ferry before she has left. A crossing that is taken up replaces its parts and does not touch them.
 const berth=d.world.surface as Berth,unmoved={...berth};
 const job=dig??{excavating:false,onePress:false};
 const shower=dig?.tooth?.shower,loader=dig?.tooth?.loader??{active:false,steer:0};
 const bays=units.map(u=>({...u.c.pose}));
 let parkedRain=0;
 let store:Store|undefined,last:string|null=null,said="",notice="New drive",writes=0,ours=true;
 // The creek mounts after the cab and fair clock. Keep its record inside
 // the same checksummed write, including when another tab takes the drive.
 let pending:unknown,north:{save:()=>unknown;mark:()=>string}|undefined;
 let savedSkid:unknown,skid:{save():unknown;mark():string;resume(a:unknown):void}|undefined;
 let savedTransfer:unknown,transfer:Pick<import("./road-toys").RoadToys,"save"|"mark"|"resume"|"spinning">|undefined;
 function body(){
  return JSON.stringify({
   tick:match.tick,blocked:match.state.blocked,machinery:d.machinery?.save(),
   units:units.map(({t,c:{pose,v,steer,holdUntil},q,targets,metres,notice,until})=>({t,c:{pose,v,steer,holdUntil},q,targets,metres,notice,until})),
   row:row.save(),salvage:salvage.save(),yard:yard.save(),contacts:contacts.save(),
   ferry:berth.active?berth.save():undefined,
   dig:{excavating:job.excavating,onePress:job.onePress,loader:loader.active,steer:loader.steer},
   follow:seat.follow,fair:seat.fair,who:walk?.save(),
   stands:d.stands?.save(),stadium:stadium?56:undefined,rain:shower?.frame??parkedRain,apron:flood.s.ms,doors:d.world.doors?.save(),north:north?north.save():pending,
   ridge:ridge.save(),skid:skid?skid.save():savedSkid,
   transfer:transfer?transfer.save():savedTransfer,
  });
 }
 /** A floor under every wheel, and not inside anything. Fallen freight and sheds come from this same save, so they are left out. */
 function stands(u:Unit,others:readonly Unit[]){
  const {x,y,h}=u.c.pose,def=u.c.def,start=stand(u.c),segments=[{kind:"straight" as const,length:0}];
  if(!clearRig(u)||![x,y,h,u.c.v,u.c.steer].every(Number.isFinite)||!pose(u).supported)return false;
  const solid=[...d.world.obstacles.filter(o=>!/^(Freight|Salvage) 0/.test(o.id)),...others.flatMap(o=>o===u?[]:crewBoxes(o.c))];
  return checkSweptPath({vehicle:def,start,segments,obstacles:prefilterSweptObstacles(def,start,segments,solid,60)}).state==="clear";
 }
 /** Both rigs on their marks at Station 9, and a ferry that has not left. */
 function home(){
  spawn(game);units[0].c.pose.h=90;
  for(const {c} of units)Object.assign(c,{v:0,steer:0,holdUntil:0});
  decks.delete(units[0]);Object.assign(berth,unmoved);
 }
 function take(text:string){
  const a=JSON.parse(text);
  if(a.transfer?.version>1)return "newer" as const;
  // Install the exact parked pose before checking wheels and the walker's feet.
  // Unknown models and inconsistent phases must never be silently rewritten.
  if(a.stands!==undefined&&(!d.stands||!d.stands.restore(a.stands)))return "newer" as const;
  if(a.clockOnly===true&&Number.isSafeInteger(a.fair)&&a.fair>=0&&a.north){
   seat.fair=a.fair;pending=a.north;savedSkid=a.skid;savedTransfer=a.transfer;ridge.load(a.ridge,a.fair);return true;
  }
  d.machinery?.load(a.machinery);
  match.tick=a.tick;match.state.blocked=a.blocked;
  units.forEach((u,i)=>{
   // Opened with another rig beside the truck: that one starts on its mark.
   if(a.units[i]?.t!==u.t)return;
   const {c,...rest}=a.units[i];
   Object.assign(u,rest);Object.assign(u.c.pose,c.pose);Object.assign(u.c,{...c,pose:u.c.pose});
   if(isResponseRig(u.t)&&Object.values(u.q).some(Boolean))u.c.def=boosted(vehicle(u.t,u.q),u.boost);
   if(isYardRig(u.t)){u.c.def={...u.c.def,layers:yardLayers(u.t,u.q,u.c.def.layers)};u.c.mast=mastTop(u.c,u.q)}
  });
  row.load(a.row);salvage.load(a.salvage);contacts.load(a.contacts);
  // A torn crossing is refused, and then there is no deck under the truck.
  if(a.ferry)berth.load(a.ferry,units[0]);
  // The tenth parking spot used to be open ground. Keep the old driver's
  // location, even if they left a rig or a walker where the pickup now waits.
  const i=units.findIndex(u=>u.t==="pickup");
  if(i>=0&&a.units[i]?.t!=="pickup"){
   const survey=units[i],foot=a.who?.foot;
   const clear=()=>!(foot&&blocksRig([survey],{x:foot[0],y:foot[1]},.65))&&stands(survey,units);
   if(!clear())for(const [x,y,h] of [[-188,-5,0],[-207,22,0],[-231,22,0],[-259,22,0],[-286,22,0],[-310,22,0],[-330,22,0],[-350,22,0],[-370,22,0],[-390,22,0]]){
    Object.assign(survey.c.pose,{x:x*1000,y:y*1000,h});
    if(clear())break;
   }
  }
  if(stadium&&!a.stadium){
   // Preserve the other vehicles and the cargo. A former pit pose is
   // ambiguous even if it happens to coincide with the new field in XY.
   let moved=false;
   units.forEach((u,i)=>{
    const {x,y}=u.c.pose;
    if(!inBowl(x/1000,y/1000)&&clearRig(u))return;
    Object.assign(u.c.pose,bays[i]);u.c.v=u.c.steer=0;moved=true;
   });
   if(a.who?.foot&&inBowl(a.who.foot[0],a.who.foot[1]))delete a.who.foot;
   if(moved)yard.say("The Dome is open · Excavation vehicles returned to their bays",480);
  }
  const kept=units.every(u=>stands(u,units));
  if(!kept)home();
  yard.load(a.yard,units);
  // After the trucks, so a door from an older save opens round one that was left in its way.
  const foot=a.who?.foot;
  d.world.doors?.load(kept?a.doors:undefined,units,kept&&foot?[
   {id:"walker",x:foot[0],y:foot[1],chairHeading:walk?.savedChairHeading?.(a.who)}
  ]:[]);
  seat.fair=a.fair;
  if(kept){
   seat.follow=a.follow<units.length?a.follow:0;
   if(dig){job.onePress=a.dig.onePress;
   job.excavating=a.dig.excavating;loader.active=a.dig.excavating&&a.dig.loader;loader.steer=a.dig.steer;}
  }
  // A walker whose spot is gone is put back in the cab.
  if(a.who)walk?.load(kept?a.who:{who:a.who.who,crew:a.who.crew});
  if(shower){for(let i=0;shower.frame<a.rain&&i<most;i++)shower.tick()}
  else parkedRain=a.rain??0;
  for(let i=0;flood.s.ms<a.apron&&flood.running&&i<most;i++)flood.tick();
  pending=a.north;savedSkid=kept?a.skid:undefined;
  savedTransfer=kept?a.transfer:undefined;
  ridge.load(a.ridge,a.fair);
  return kept;
 }
 try{
  store=storage();last=store.getItem(key);
  if(last!==null){
   let text="";
   try{
    const {drive,sum,body}=JSON.parse(last);
    if(drive>version)notice="newer";
    else if(drive===version&&sha256Text(body)===sum)text=body;
    else notice="damaged";
   }catch{notice="damaged"}
   if(text)try{
    // Check before take() can discard an incompatible pose or before an
    // opt-out trip can save over a newer station record.
    const result=take(text);
    notice=result==="newer"?"newer":result?"Restored":"moved";
   }catch{d.machinery?.load(undefined);home();row.reset();salvage.reset();d.world.doors?.load(undefined,units);notice="damaged"}
  }
 }catch{store=undefined;notice="blocked"}
 const back="so the truck is back at Station 9";
 if(notice==="moved")yard.say("The place you stopped can't be driven on now, "+back+". Your digging is still here.");
 if(notice==="damaged")yard.say("The saved drive was damaged, "+back+" and the yard is tidy again. Your digging is still here.");
 if(notice==="newer"){yard.say("A newer version of the game saved this drive, "+back+". That drive is kept, and this one won't be saved.",900);store=undefined;ours=false}
 if(notice==="blocked")yard.say("This browser won't let the game save. Closing the page will lose this drive.",900);
 /** The dig asks this before it is written, so two open tabs never leave half of each. */
 const mine=()=>ours&&(!store||store.getItem(key)===last);
 function write(){
  // In the air or on the roof the jump owns the truck. The save from before the ramp stands.
  if(!store||d.jump?.active)return;
  if(shift&&shift.behind>most-often)shift.flush();
  beside=others();
  const text=body();
  dirty=false;since=quiet=0;
  if(text===said)return;
  try{
   if(!mine()){
    store=undefined;ours=false;notice="taken";
    yard.say("This drive is open in another tab. Only that one is saving now.",900);return;
   }
   const raw=JSON.stringify({drive:version,sum:sha256Text(text),body:text});
   store.setItem(key,raw);last=raw;said=text;notice="Saved";writes++;ridge.written();
  }catch{
   // Full, or taken away. The last good save is still there. Try again in a while.
   if(notice!=="full")yard.say("There's no room left to save. Your last save is kept.",900);
   notice="full";dirty=true;since=often-retry;
  }
 }
 /** What counts as a change: decimetres, tenths of a degree, and anything that has started or finished. Never the clock alone. */
 function look(){
  const r=berth.run,g=berth.far.gear,foot=walk?.save();
  return [d.stands?.revision,transfer?.mark(),skid?.mark(),north?.mark(),d.world.doors?.doors.map(o=>[o.hold,o.q===o.target]).join(),seat.follow,job.excavating,job.onePress,loader.active,row.hits,row.falling&&row.elapsed,salvage.down,salvage.age<180,yard.rolling,
   foot?.who,foot?.crew,foot?.foot?.map(v=>Math.round(10*v)),
   ...units.flatMap(u=>[Math.round(u.c.pose.x/100),Math.round(u.c.pose.y/100),Math.round(10*u.c.pose.h),!u.c.v,...Object.values(u.q)]),
   ...berth.active?[berth.trip,berth.asked,berth.returned,r.phase,r.gq,r.gd,r.released,g.mode,g.phase,g.q]:[]].join();
 }
 /** When the dig and the water at Station 9 were last written. They see to themselves. */
 const others=()=>(shift?.writes??0)+"/"+(flood as unknown as {saved:number}).saved;
 let seen=look(),quiet=0,since=0,dirty=false,beside=others(),told=false;
 shift?.guard(mine);
 return {ridge,mine,get status(){return notice},get writes(){return writes},
  attachTransfer(kit:NonNullable<typeof transfer>){
   kit.resume(savedTransfer);transfer=kit;seen=look();
  },
  attachSkid(machine:{save():unknown;mark():string;resume(a:unknown):void}){
   if(((savedSkid as {version?:number}|null)?.version??0)>1){
    store=undefined;ours=false;notice="newer";
    yard.say("A newer loader save is kept. This trip will not overwrite it.",900);
   }
   machine.resume(savedSkid);skid=machine;seen=look();
  },
  attachNorth(stream:{resume:(raw:unknown,tick:number)=>boolean;save:()=>unknown;mark:()=>string}){
   if(pending!==undefined&&!stream.resume(pending,seat.fair)){
    if(((pending as {version?:number}|null)?.version??0)>3){
     store=undefined;ours=false;notice="newer";
     yard.say((pending as {version:number}).version===4?"North Road drainage could not be restored. Your saved trip is protected.":"A newer North Road save is kept. This trip will not overwrite it.",900);
     return;
    }
    yard.say("North Road water did not match this trip. Rebuilding from the weather.",900);
   }
   north=stream;
  },
  /** Now, if anything at all is different. For when the page is hidden or closed. */
  flush(){write()},
  /** For a stuck truck, only when the player asks: both rigs on their marks. The dig, the damage, the dirt, the rain and the clock stay as they are. */
  get towable(){return transfer?.spinning===undefined&&!d.jump?.active&&!job.excavating&&!walk?.save().foot},
  tow(){
   if(transfer?.spinning!==undefined)return;
   home();d.world.doors?.load(undefined,units);seat.follow=0;yard.say("The truck is back at Station 9. Everything else is as you left it.");write();
  },
  /** At the start of a tick, so the save holds whole ticks. */
  step(){
   if(!told&&/failed|too big/.test(shift?.status??"")){told=true;yard.say("There's no room left to save your digging. Your last save is kept.",900)}
   if(!store)return;
   const now=look();
   since++;
   if(now===seen)quiet++;else{seen=now;quiet=0;if(!dirty){dirty=true;since=0}}
   // One of them has just been written. Write this beside it, so that what is on disk is one moment.
   if(beside!==others())write();
   else if(dirty&&since>=0&&(quiet>=settled||since>=often))write();
  }};
}
