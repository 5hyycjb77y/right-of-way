// Optional Pit stop challenge. The drive and folding doors stay in charge.
import {checkSweptPath,type PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import {type Site,type Unit,locked} from "../machines/free";
import {isResponseRig} from "../machines/free-fleet";
import {tuning} from "../machines/spec";
import {posedVehicle} from "../mech/bodies";
import {handling} from "../shared-driving/pace";
import doors from "./doors.json";
import {wallLine,leafWidth} from "./bay-door";

const rad=Math.PI/180,mark=53000,margin=60;
const frames=doors.map((d,i)=>({x:Math.round(1000*d.x),ids:["pier"+(2*i),"pier"+(2*i+2),d.mark,"beam"]}));
type Start={x:number;y:number;headingDeg:number};
type Reading={state:"unknown"|"hit"|"buffer"|"fits";left:number;right:number;line:string};
const unknown:Reading={state:"unknown",left:NaN,right:NaN,line:"Bay frame unavailable"};
const mm=(v:number)=>Math.round(v);
const rig=(u:Unit)=>u.c.def.mast?posedVehicle(u.c):u.c.def;

/** Test only the fixed frame. Missing evidence and a short game margin are distinct. */
export function measureBay(world:Pick<Site,"obstacles">,u:Unit,i=2,
 start:Start={x:frames[i]?.x,y:30000,headingDeg:90},endY=mark):Reading{
 const frame=frames[i],s=Math.sin(start.headingDeg*rad);
 if(!frame||s<.995||endY<=start.y||![start.x,start.y,start.headingDeg,endY].every(Number.isFinite))return unknown;
 const fixed:PathObstacle[]=[];
 for(const id of frame.ids){
  const walls=world.obstacles.filter(o=>o.id===id);
  if(walls.length!==1||walls[0].kind!=="box")return unknown;
  fixed.push(walls[0]);
 }
 const result=checkSweptPath({vehicle:rig(u),start,segments:[{kind:"straight",length:(endY-start.y)/s}],obstacles:fixed});
 if(result.state==="not-proven")return {...unknown,line:"Frame fit unconfirmed"};
 const gap=(id:string)=>result.clearance.find(row=>row.obstacle===id)?.lower??NaN;
 const left=gap(frame.ids[0]),right=gap(frame.ids[1]);
 if(result.state==="blocked"){
  const id=result.firstContact?.obstacle;
  const hit=id==="beam"?"the low beam":id===frame.ids[2]?"the lintel":id===frame.ids[0]?"the left pier":"the right pier";
  return {state:"hit",left,right,line:"Straight test · Hits "+hit};
 }
 if(!Number.isFinite(left+right))return unknown;
 const least=Math.min(...result.clearance.map(r=>r.lower));
 if(least<margin)return {state:"buffer",left,right,line:"Straight test · "+mm(least)+" mm gap · Need "+margin+" mm"};
 return {state:"fits",left,right,line:"Frame only · L "+mm(left)+" / R "+mm(right)+" mm"};
}

// Estimated stopping point on throttle release, following the cab's 60 Hz brake steps.
export function coastY(u:Unit){
 const {c,t,boost}=u,v=Math.max(0,c.v);
 const decel=handling.brakeScale*(isResponseRig(t)?1000*(boost?.stop?boost.stop*.4:tuning[t][2][0]):c.def.accel*handling.brake);
 const n=Math.floor(v*60/decel);
 return c.pose.y+Math.sin(c.pose.h*rad)*(n*v-decel*n*(n+1)/120)/60;
}

type Attempt={i:number;start:Start;lastY:number;tick:number};
export function bayRun(world:Pick<Site,"obstacles">){
 const best=new Map<Unit["t"],number>();
 let unit:Unit|undefined,attempt:Attempt|undefined,def:Unit["c"]["def"]|undefined,mast=0;
 let tip="",finished=false,repaint:((reason:string)=>void)|undefined;
 function cancel(reason=""){unit=undefined;attempt=undefined;tip="";finished=false;repaint?.(reason)}
 function begin(u:Unit){
  cancel();
  if(u.t==="pickup")return "Choose a rig with pit tools";
  if(u.c.v||Object.keys(u.targets).length)return "Stop the rig and its tools first";
  const reading=measureBay(world,u);
  if(reading.state!=="fits")return reading.line;
  if(locked(u))return "Stow all to drive";
  unit=u;def=u.c.def;mast=u.c.mast;
  tip="Station 9 · Approach a bay from the south";
  return reading.line+" · Station 9, bay 3 test. Drive straight into any bay. Balance both sides and stop within 20 cm of zero.";
 }
 function observe(u:Unit,tick:number,blocked?:Readonly<Record<string,number>>){
  if(!unit)return;
  if(u!==unit){cancel();return}
  const c=u.c,{x,y,h}=c.pose;
  if(c.def!==def||c.mast!==mast||locked(u)){cancel("Rig changed · Test again");return}
  if(y<0||y>65000||Math.abs(x-73000)>19000){attempt=undefined;finished=false;tip="";return}
  const a=h*rad,s=Math.sin(a),co=Math.cos(a);
  const front=y+Math.max(...def!.layers.map(l=>s*l.x[1]+Math.max(co*l.y[0],co*l.y[1])));
  const nearest=frames.reduce((n,f,j)=>Math.abs(f.x-x)<Math.abs(frames[n].x-x)?j:n,0);
  const bay="Bay "+(nearest+1);
  if(s<.995||Math.abs(frames[nearest].x-x)>2100){
   attempt=undefined;finished=false;tip="Line up square with a Station 9 bay";return;
  }
  if(front<=45000){
   finished=false;
   attempt={i:nearest,start:{x,y,headingDeg:h},lastY:y,tick};
  }else if(finished){
   if(c.v<0)tip="Reverse until the nose clears the frame";
   return;
  }else if(attempt){
   const b=attempt.start,dy=y-attempt.lastY;
   // Only combine observed straight, accepted 60 Hz moves. A jump, a turn,
   // switching rigs or changing the envelope cannot count as a pass.
   if(tick!==attempt.tick+1||nearest!==attempt.i||h!==b.headingDeg||dy<0||
      Math.abs(dy-c.v*s/60)>.001||Math.abs((x-b.x)*s-(y-b.y)*co)>.01)attempt=undefined;
   else {attempt.lastY=y;attempt.tick=tick}
  }
  if(!attempt){tip="Back clear of the frame · Try a straight pass";return}
  const predicted=mark-coastY(u);
  tip=bay+" · "+(predicted< -200?"Brake now":predicted<=200?"Coast now":"Coast in "+(predicted/1000).toFixed(1)+" m");
  if(c.v||y<mark-2000)return;
  // The referee stamps the rejected move before the match advances its tick.
  if(blocked?.[c.id]===tick-1){attempt=undefined;tip="Blocked · Back clear and try again";return}
  if(y>mark+2000){attempt=undefined;tip="Too far · Reverse clear and retry";return}
  const tail=y+Math.min(...def!.layers.map(l=>s*l.x[0]+Math.min(co*l.y[0],co*l.y[1])));
  if(tail<wallLine+leafWidth+margin)return;
  const r=measureBay(world,u,nearest,attempt.start,y);
  finished=true;attempt=undefined;
  if(r.state!=="fits"){tip=r.line;return}
  const miss=Math.abs(y-mark),balance=Math.abs(r.left-r.right)/2;
  const score=Math.max(miss,balance),was=best.get(u.t)??Infinity;
  best.set(u.t,Math.min(score,was));
  const title=score<=200?"Bullseye":score<was&&was<Infinity?"New best":bay;
  tip=title+" · L "+mm(r.left)+" / R "+mm(r.right)+" mm · "+(mm(miss)?mm(miss)+" mm "+(y>mark?"long":"short"):"Dead centre");
 }
 function mount(gates:HTMLElement,u:Unit,ready:()=>boolean){
  repaint=undefined;
  if(unit!==u)cancel();
  const b=document.createElement("button"),out=document.createElement("output");
  b.type="button";b.dataset.bayRun="";out.style.width="100%";out.hidden=true;
  const paint=()=>{b.textContent=unit===u?"End bay run":"Try the bays";b.setAttribute("aria-pressed",String(unit===u))};
  repaint=reason=>{paint();out.textContent=reason;out.hidden=!reason};
  b.onclick=()=>{
   if(!ready())return;
   if(unit===u){cancel();out.hidden=true}
   else {out.textContent=begin(u);out.hidden=false}
   paint();b.blur();
  };
  gates.append(b,out);paint();
 }
 return {begin,observe,cancel,mount,active:(u:Unit)=>unit===u,hint:(u:Unit)=>unit===u?tip:"",best:(u:Unit)=>best.get(u.t)};
}
