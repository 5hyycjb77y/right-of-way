// Authored level, opt-in proof fixture. A Works XL centreline alone never admits a chair trip.
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {chair} from "../chair";
import {machine} from "../garage";
import {bed,BOARD_TICKS,dispatcher,loaded,type Fleet} from "../spine/boarding";
import type {CrewState,Match,Pose} from "../spine/contract";
import {data,preflight,segment,type State} from "./track";
import {radius} from "./contraction";

const edge="xl-nw-coreriser:-145,150~-145,245",origin="-145,245";
const minimum=60; // Keep the native transfer buffer for the approach, run and exit.
const notice=3; // Wave four, indexed.
const MPS=8.4; // Authored game-rule speed; not a vehicle performance claim.
type Fixture={widthMm?:number;stepMm?:number;grade?:number;blocked?:boolean;movingAtBoard?:boolean};
export const cabDefinition=Object.freeze({edge,origin,widthMm:8_000,stepMm:0,grade:0});
const box=(id:string,x:readonly[number,number],y:readonly[number,number],z:readonly[number,number]):PathObstacle=>({id,kind:"box",x,y,z,grade:"exact"});
function pose(x:number,y:number):Pose{return{x,y,z:0,h:270,level:"yard"}}
function crew(id:string,def:CrewState["def"],p:Pose):CrewState{return{id,team:0,zones:["yard"],def,pose:p,v:0,steer:0,mast:0,
 holdUntil:0,pinnedSince:null,carrying:false,human:true}}
const addY=(p:Pose,d:number)=>({...p,y:p.y+d});
export function chairCab(state:State,fixture:Fixture={}){
 preflight(state);
 const p=segment(edge,origin),x=p.x*1000,y=p.y*1000,yEnd=(p.y-p.len)*1000,width=fixture.widthMm??p.width*1000;
 const fail=(reason:string)=>({status:"Not proven" as const,reason});
 if(p.dx!==0||p.dy!==-1||p.width*1000!==cabDefinition.widthMm||width>p.width*1000||width<=0||!Number.isFinite(width)||
   (fixture.stepMm??0)!==0||(fixture.grade??0)!==0)return fail("unsupported level platform, edge or step");
 if(!(radius[p.a]>data.royale.radiiM[notice]&&radius[p.b]<data.royale.radiiM[notice]))return fail("not an inward wave-four edge");
 const obs:PathObstacle[]=[
  box("west rail",[x-width/2-180,x-width/2],[yEnd-7000,y+7000],[0,2200]),
  box("east rail",[x+width/2,x+width/2+180],[yEnd-7000,y+7000],[0,2200])];
 if(fixture.blocked)obs.push(box("mid-edge obstruction",[x-450,x+450],[y-51_000,y-50_000],[0,2500]));
 const cab=crew("XL-cab",machine("flatbed"),pose(x,y));
 const inlet=bed(cab,0,true);
 const occupiedHalf=Math.max(...chair.layers.flatMap(l=>[Math.abs(l.y[0]),Math.abs(l.y[1])]));
 if(Math.abs(inlet.x-x)+occupiedHalf+minimum>width/2)return fail("chair approach or outlet falls outside platform support");
 const rider=crew("XL-chair",chair,addY(inlet,1500));
 const receipts:{part:string;state:string;lowerMm:number|null;firstContact:string|null}[]=[];
 function sweep(part:string,c:CrewState,mm:number,m?:Match){
  const result=checkSweptPath({vehicle:m?loaded(m,c):c.def,start:{x:c.pose.x,y:c.pose.y,headingDeg:c.pose.h},
   segments:[{kind:"straight",length:mm}],obstacles:obs});
  const lower=Math.min(...result.clearance.map(q=>q.lower));
  receipts.push({part,state:result.state,lowerMm:Number.isFinite(lower)?lower:null,firstContact:result.firstContact?.obstacle??null});
  return result.state==="clear"&&lower>=minimum;
 }
 if(!sweep("inlet chair approach",rider,1500))return {...fail("inlet chair approach held"),receipts};
 rider.pose=inlet;
 const fleet:Fleet={original:{"XL-chair":"chair"},bodies:{"XL-chair":chair},driver:{"XL-cab":"XL-cab"},parked:[],
  riding:{},boarding:{},stations:[],signals:{},cargo:[]};
 const m={state:{fleet},crews:[rider,cab],tick:data.royale.noticeS[notice]*60+Math.ceil(1500/chair.maxSpeed*60),log:[]} as unknown as Match;
 const d=dispatcher(m,()=>obs,()=>{throw Error("Unexpected mechanism call")});
 const requested=m.tick;d.use(rider);
 if(fixture.movingAtBoard)cab.v=1;
 for(let i=0;i<BOARD_TICKS;i++){m.tick++;d.advance();}
 const boarded=m.tick;
 if(!fleet.riding[rider.id]||rider.def.type!=="chair")return {...fail("boarding did not retain a Chair passenger"),receipts,events:m.log};
 if(!sweep("loaded cab straight sweep",cab,p.len*1000,m))return {...fail("loaded inward leg held"),receipts,events:m.log};
 const rideTicks=Math.ceil(p.len/MPS*60);
 let crossed=0;
 for(let i=1;i<=rideTicks;i++){
  m.tick++;cab.v=i<rideTicks?MPS*1000:0;const along=p.len*i/rideTicks;
  cab.pose=pose(x,y-along*1000);d.advance();
  if(!crossed&&Math.min(radius[p.a]+along,radius[p.b]+p.len-along)<=data.royale.radiiM[notice])crossed=m.tick;
  if(rider.def.type!=="chair"||!fleet.riding[rider.id])throw Error("Role lost in transit");
 }
 d.use(rider);const alighted=m.tick;
 if(fleet.riding[rider.id]||rider.def.type!=="chair"||rider.pose.z!==0)return {...fail("alight held or converted"),receipts,events:m.log};
 if(!sweep("outlet chair departure",rider,1500))return {...fail("outlet chair departure held"),receipts,events:m.log};
 // The path proof above supports the position commit at this fixture's endpoint.
 rider.pose={...rider.pose,y:rider.pose.y-1500};
 const departed=m.tick+Math.ceil(1500/chair.maxSpeed*60),close=data.royale.closeS[notice]*60;
 if(!crossed||departed>=close)return {...fail("did not finish inside before close"),receipts,events:m.log};
 return {status:"sampled" as const,edge,p:[p.a,p.b],radiusM:[radius[p.a],radius[p.b]],widthMm:width,gameRule:{levelContinuity:"authored zero step / zero grade fixture",passengerServiceTicks:BOARD_TICKS,minimumMm:minimum,rideMps:MPS},
  verificationFence:"Native passenger/exit dispatcher and scoped swept queries; level support at pads and lift transition are declared, not certified physical infrastructure.",
  requested,boarded,crossed,alighted,departed,close,slack:close-departed,role:rider.def.type,
  keepsRole:rider.def===chair,boardTicks:boarded-requested,events:m.log,receipts};
}
