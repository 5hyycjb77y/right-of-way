import type {RoomGame} from "../net/game";
import type {Member} from "../net/protocol";
import type {Play} from "../highlights/tape";
import {Grid} from "../net/race";
import {Rolling} from "../net/rolling";
import {rank} from "../royale/match";
import {DemoGame} from "../modes/demo-day/game";
import {bank,crewName,slot,verdict} from "../modes/demo-day/rivals";
import {complete,editable,lineup,type Board,type Choice,type Lineup,type Standing} from "./playlist";

type Award=Pick<Standing,"id"|"seat"|"points"> & {entry?:string};
// One score per playlist slot. The archive, including every repeat, is separate.
export type Night=Lineup & {scores:Record<number,Award[]>};
type Room={night?:Night,round?:number,seed?:number};

export function quayRigs(drivers:Member[],round:number,rivals:boolean){
 const rigs=["Wheel loader","Reach stacker","Flatbed","Telehandler"];
 let bot=drivers.length;
 return Array.from({length:8},(_,seat)=>{
  if(!rivals)return rigs[seat%4];
  const index=drivers.findIndex(d=>d.seat===seat),i=index<0?bot++:index;
  return crewName(bank(i,round))+" · "+rigs[slot(i)];
 });
}

// A lobby reload receives a new public id. Reassign only that admission's
// awards, never the new occupant of a vacated seat. Keep entry ids private.
export function rejoin(n:Night,peers:Iterable<{member:Member,ticket?:{jti:string}}>){
 const present=new Map<string,Member>();
 for(const {member,ticket} of peers)if(ticket&&member.seat>=0)present.set(ticket.jti,member);
 let changed=false;
 for(const a of Object.values(n.scores).flat()){
  const driver=a.entry&&present.get(a.entry);
  if(driver&&driver.id!==a.id){a.id=driver.id;a.seat=driver.seat;changed=true}
 }
 return changed;
}

export function choose(life:Room,msg:Choice & {round:number,revision:number}){
 const n=life.night,round=life.round??1;
 if(msg.round!==round||msg.revision!==(n?.revision??0))return;
 if(msg.action==="skip"||msg.action==="repeat"){
  if(!n)return;
  if(msg.action==="skip"){
   if(complete(n))return;
   n.index++;
  }else{
   if(!n.scores[n.index-1]||n.scores[n.index])return;
   n.index--;
  }
  n.revision++;
  return;
 }
 if(n&&!editable(n))return;
 if(msg.action==="off"){delete life.night;return}
 const seed=((life.seed??0)+round-1)>>>0;
 const formats=lineup(msg.action,seed,msg.formats);
 if(formats)life.night={kind:msg.action,formats,seed,index:0,revision:msg.revision+1,rounds:[],scores:{}};
}

// Called only once a start has been accepted, before the new checkpoint.
export function beginNight(n:Night){
 if(!complete(n))return;
 n.index=0;n.rounds=[];n.scores={};delete n.best;n.revision++;
}

export function points(game:RoomGame){
 if(game instanceof DemoGame){
  if(!game.pair)return game.plan.seats.map(()=>8/game.plan.seats.length);
  const {winner}=verdict(game.pair);
  return game.plan.seats.map((_,i)=>winner<0?4:bank(i,game.round)===winner?8:0);
 }
 if(!(game instanceof Grid||game instanceof Rolling))throw Error("Unknown night result");
 const order=game instanceof Grid?game.standings():
  game.match.crews.slice().sort((a,b)=>Number(!!a.ko)-Number(!!b.ko)||rank(a,b));
 return game.plan.seats.map(seat=>8-order.findIndex(c=>c.i===seat));
}

// Only the room's sealed, unsplit result and its REEL pick can enter the night.
export function score(n:Night,round:number,game:RoomGame,drivers:Member[],play?:Play,admitted?:Record<number,string>){
 const awards=points(game);
 const absent=(n.scores[n.index]??[]).filter(a=>!drivers.some(d=>d.id===a.id));
 n.scores[n.index++]=[...absent,...drivers.map(({id,seat},i)=>({id,seat,points:awards[i],entry:admitted?.[id]}))];
 n.rounds.push(round);n.revision++;
 // Prefer a decisive or certified play. Newer rounds win ties.
 const decisive=(p:Play)=>["certified-squeeze","certified-block","boxed-tagout","photo-finish","rolling-knockout","collapse"].includes(p.cue);
 if(play&&(!n.best||decisive(play)||!decisive(n.best.play)))n.best={round,play};
}

export function board({scores,...n}:Night,drivers:Member[]):Board{
 const rows=new Map<number,Standing>();
 for(const {id,seat} of drivers)rows.set(id,{id,seat,points:0,away:false});
 for(const {id,seat,points} of Object.values(scores).flat()){
  const row=rows.get(id)??{id,seat,points:0,away:true};
  row.points+=points;rows.set(id,row);
 }
 const standings=[...rows.values()].sort((a,b)=>b.points-a.points||a.id-b.id);
 return {...n,standings,completed:Object.keys(scores).map(Number)};
}
