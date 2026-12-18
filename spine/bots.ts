import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import * as rowMath from "./deterministic-math";
import {Button,type CrewState,type Input,type Match} from "./contract";
import {machine,walker} from "../garage";
import {modelPointToPaper} from "../mech/overwatch";
import script from "../scripts/v02-reference.json";
import {PADS} from "../game";
import {bedPoint} from "../mech/beacon";
import {planWorksRoute,worksWaypoint} from "./works-navigation";
import site from "../works/works-map.v3.json";
const modelIds:Record<string,string>={"yard-flatbed":"flatbed","counterbalance-forklift":"telehandler","skid-steer-loader":"broom","crash-tender":"tender","runway-broom":"broom","reach-stacker":"reach"};
export const BOT_RULES_VERSION="bots/2" as const;
export function roster():CrewState[]{
 return script.crews.map(c=>{
  const def=c.machineType==="walker"?walker:machine(modelIds[c.machineType]);
  const y=({"amber-1":-9800,"amber-2":-18000,"amber-3":-22500,"teal-1":-18000,"teal-2":-10100,"teal-3":-22400} as any)[c.id]??c.spawn.y;
  // Keep the 4.07 m tender tail and the central broom clear of
  // the yard fence. Pedestrians retain their authored stair starts.
  const pose={...c.spawn,y,...(def.type!=="walker"?{x:c.team?32700:-32700}:{})};
  return {id:c.id,team:c.team,def,human:false,pose,zones:[pose.level],v:0,steer:0,mast:def.mast?.loweredTop??0,holdUntil:0,pinnedSince:null,carrying:false};
 });
}
const schedules=new Map(script.crews.map(c=>[c.id,c.intents]));
const rad=Math.PI/180, wrap=(a:number)=>rowMath.atan2(rowMath.sin(a),rowMath.cos(a));
type XY={x:number;y:number};
const dist=(a:XY,b:XY)=>rowMath.hypot(a.x-b.x,a.y-b.y);
const lanes=[-1,1].flatMap(s=>[[32,0],[28,-10],[25,-18],[10,-10],[5,-8],[9,-18],[23,12],[14,15]].map(([x,y])=>({x:s*x*1000,y:y*1000})));
lanes.push({x:0,y:-4000},{x:0,y:-18000},{x:0,y:16700});
// Build each oriented footprint once per route. A single plan can inspect
// hundreds of candidate edges. Only the referee can authorize motion.
function routeBoxes(obs:readonly PathObstacle[],pad:number,top:number){
 const boxes=[];
 for(const o of obs){
  if(o.kind!=="box"||o.id.startsWith("[")||o.z[0]>top||o.z[1]<0)continue;
  const h=-(o.rotDeg??0)*rad,C=rowMath.cos(h),S=rowMath.sin(h);
  const x=(o.x[0]+o.x[1])/2,y=(o.y[0]+o.y[1])/2,rx=(o.x[1]-o.x[0])/2+pad,ry=(o.y[1]-o.y[0])/2+pad;
  const ex=Math.abs(C)*rx+Math.abs(S)*ry+.001,ey=Math.abs(S)*rx+Math.abs(C)*ry+.001;
  boxes.push({x,y,C,S,rx,ry,x0:x-ex,x1:x+ex,y0:y-ey,y1:y+ey});
 }
 return boxes;
}
function clear(a:XY,b:XY,boxes:ReturnType<typeof routeBoxes>){
 const left=Math.min(a.x,b.x),right=Math.max(a.x,b.x),bottom=Math.min(a.y,b.y),top=Math.max(a.y,b.y);
 const u=b.x-a.x,v=b.y-a.y;
 for(const o of boxes){
  if(left>o.x1||right<o.x0||top<o.y0||bottom>o.y1)continue;
  const {C,S}=o,x=a.x-o.x,y=a.y-o.y;
  let lo=0,hi=1;
  for(const [p,d,r] of [[x*C-y*S,u*C-v*S,o.rx],[y*C+x*S,v*C+u*S,o.ry]]){
   if(Math.abs(d)<1e-6){if(Math.abs(p)>r){hi=-1;break}continue}
   const l=(-r-p)/d,k=(r-p)/d;lo=Math.max(lo,Math.min(l,k));hi=Math.min(hi,Math.max(l,k));if(lo>hi)break;
  }
  if(lo<=hi)return false;
 }
 return true;
}
function route(c:CrewState,dest:XY,obs:readonly PathObstacle[]){
 const pad=Math.max(...c.def.layers.map(l=>Math.max(-l.y[0],l.y[1])))+140,top=Math.max(...c.def.layers.map(l=>l.z[1]));
 const boxes=routeBoxes(obs,pad,top);
 const nodes=[c.pose,dest,...lanes],cost=nodes.map(()=>Infinity),parent=nodes.map(()=>-1),done=new Set<number>();cost[0]=0;
 for(;;){
  let i=-1;for(let j=0;j<nodes.length;j++)if(!done.has(j)&&cost[j]<(i<0?Infinity:cost[i]))i=j;
  if(i<0)return dest;
  if(i===1){while(parent[i]>0)i=parent[i];return nodes[i]}
  done.add(i);
  for(let j=1;j<nodes.length;j++){
   const next=cost[i]+dist(nodes[i],nodes[j]);
   if(!done.has(j)&&next<cost[j]&&clear(nodes[i],nodes[j],boxes)){cost[j]=next;parent[j]=i}
  }
 }
}
export function bot(m:Match,c:CrewState,obs:readonly PathObstacle[]):Input{
 const works=m.state.options?.map==="works",tournament=m.state.options?.scriptId==="tournament";
 if(works||tournament)return liveBot(m,c,obs,works);
 const slot=m.crews.indexOf(c),s=schedules.get(c.id)?.find(i=>i.startTick<=m.tick&&i.endTick>m.tick);
 const goal=s?.goal??"pickup-beacon",b=m.state.beacon,foot=c.def.type==="walker",p=c.pose;
 const tag=m.modeState.mode==="yard-tag",seekers:string[]=tag?m.modeState.state.seekers:[];
 const seeking=seekers.includes(c.id);
 const rival=m.crews.filter(x=>tag?seekers.includes(x.id)!==seeking:x.team!==c.team).sort((a,b)=>dist(p,a.pose)-dist(p,b.pose))[0];
 let dest:XY=c.carrying?PADS[c.team]:/beacon|pickup|score|recover/.test(goal)?b:(s as any)?.targetMm??b;
 if((s as any)?.targetCrew)dest=m.crews.find(x=>x.id===(s as any).targetCrew)?.pose??dest;
 if(foot&&p.level==="dock"){
  const side=Math.sign(p.x);
  if(Math.abs(p.x)>5380&&p.y<10100)dest={x:side*6930,y:10550};
  else if(Math.abs(p.x)>4490)dest={x:side*4170,y:10500};
  else dest={x:side*4190,y:/three-pane/.test(goal)?6700:4680};
 }
 if(foot&&p.level==="yard")dest={x:Math.sign(p.x)*10300,y:4400};
 if(tag&&rival){
  const escapes=lanes.filter(l=>l.y<0&&dist(l,p)>5000);
  dest=seeking?rival.pose:escapes.reduce((a,l)=>dist(l,rival.pose)>dist(a,rival.pose)?l:a);
 }
 const aim=foot?dest:route(c,dest,obs);
 let angle=wrap(rowMath.atan2(aim.y-p.y,aim.x-p.x)-p.h*rad);
 const blocked=m.tick-(m.state.blocked[c.id]??-1e6);
 const backwards=c.carrying&&rowMath.cos(p.h*rad)*(c.team?1:-1)<0;
 // Back down the same south lane before turning into the pad. Reversing is preferable to a U-turn in a choke.
 if(backwards){
  const side=c.team?1:-1,tx=side*32400,ty=side*p.x<21500?-10100:0;
  angle=wrap(rowMath.atan2(ty-p.y,tx-p.x)-p.h*rad);
 }
 const reverse=!foot&&(backwards||Math.abs(angle)>2.1||blocked<70);
 const d=dist(bedPoint(c),dest),slow=d<3300&&!foot&&!c.carrying;
 const turn=reverse?wrap(angle+Math.PI):angle,sign=((m.seed+slot+Math.floor(m.tick/100))%2)?1:-1;
 let throttle=foot?(dist(p,dest)<350?0:1):slow?0:reverse?-.93:Math.min(1,Math.max(.23,d/8500));
 if(!foot&&!c.carrying && dest===b&&d<3700)throttle=0;
 if(!foot&&!c.carrying&&dest===b && d<7500 && c.v>3000)throttle=0;
 if(!foot&&blocked<75)throttle=(m.state.recovery?.[c.id]??-1)*.85;
 let buttons=0,action:Input["action"]={};
 const elapsed=m.tick-(s?.startTick??0);
 if(foot&&p.level==="yard"&&dist(p,dest)<800)buttons|=Button.Walk;
 if(/ping|callout/.test(goal)&&elapsed>=90&&elapsed<106){buttons|=Button.Ping;action.paper=modelPointToPaper(m.model,m.state.plan,b)}
 if(/foam/.test(goal)&&elapsed%720<16)buttons|=Button.Foam;
 if(/door|bay|worklight|breaker|clear-foam/.test(goal)&&elapsed%300<12){buttons|=Button.Use;action.elementId=(s as any)?.targetElementId;action.open=!goal.includes("close");action.slot=(s as any)?.targetSlot}
 if(c.def.mast&&c.v===0&&elapsed%600<12){buttons|=Button.Mast;action.raise=c.mast===c.def.mast.loweredTop}
 const enemy=rival && dist(p,rival.pose)<25000?rival:undefined;
 const fire=enemy&&(!foot||p.level==="dock")&&((m.tick+slot*41+m.seed)%300<12)&&(/tag|laser|contest|defend|intercept|evade|screen/.test(goal)||enemy.carrying&&!foot&&Math.abs(wrap(rowMath.atan2(enemy.pose.y-p.y,enemy.pose.x-p.x)-p.h*rad))<.5);
 const pulse=tag?!!enemy&&seeking:fire&&m.modeState.mode!=="commissioning";
 if(pulse)buttons|=Button.Laser;
 const yaw=enemy?wrap(rowMath.atan2(enemy.pose.y-p.y,enemy.pose.x-p.x)-p.h*rad)/rad:0;
 return {throttle,steer:Math.min(1,Math.max(-1,blocked<75?sign:turn*(reverse?-1:1)*1.55)),buttons,action,aimYaw:pulse?yaw:0,aimPitch:pulse?rowMath.atan2(enemy!.pose.z+1450-p.z-c.def.cab,dist(p,enemy!.pose))/rad:0};
}

type LiveGoal={target:XY;actionId?:string;action?:Input["action"];title:string};
const WORKS_TOYS=new Map<string,XY>(site.districts.flatMap(d=>d.toys.map(t=>[t.id,{x:t.posM[0]*1000,y:t.posM[1]*1000}] as const)));
WORKS_TOYS.set("works-mixer",{x:222000,y:-135000});
WORKS_TOYS.set("works-bay",{x:-284000,y:193000});
WORKS_TOYS.set("works-train",{x:-204000,y:-164000});
WORKS_TOYS.set("d10-bridge-leaf",{x:-6000,y:10000});
const WORKS_CONTROL_IDS=new Set(["works-mixer","works-bay","works-train","d10-bridge-leaf"]);
function pointOfElement(m:Match,id:string,fallback:XY):XY{
 const element=m.model.elements[id] as any;
 if(Number.isFinite(element?.position?.x)&&Number.isFinite(element?.position?.y))return {x:element.position.x,y:element.position.y};
 if(Number.isFinite(element?.start?.x)&&Number.isFinite(element?.start?.y))return {x:element.start.x,y:element.start.y};
 return fallback;
}
function liveGoal(m:Match,c:CrewState):LiveGoal{
 const mode=m.modeState.mode,state=m.modeState.state,options=m.state.options??{};
 if(mode==="certified-time-trial"){
  const target=m.state.worksMap?.gates?.[state.runs?.[c.id]?.gates??0];
  return {target:target??{x:c.pose.x,y:c.pose.y},title:"time trial"};
 }
 if(mode==="the-pour"){
  // The mixer is a separate actor. Keep both teams clear of the certified
  // haul lane. A human on offense has first use of the dispatch desk.
  const leg=m.tick<10800?0:m.tick<21600?1:m.tick<23400?2:3;
  const offense=Number(state.teams[leg%2]),side=m.crews.filter(k=>k.team===offense);
  const owner=side.find(k=>k.human)??side[0],mixer=m.state.worksYard?.mixer;
  const part=m.crews.indexOf(c)%4;
  const staging={x:(c.team?156:130)*1000,y:(-72+part*32)*1000};
  if(c===owner&&mixer&&state.legCounts[leg]<3&&
   ["idle","blocked","loaded","arrived","delivered"].includes(mixer.stage)&&
   m.tick%150<15)return {target:c.pose,actionId:"works-mixer",title:"dispatch"};
  return {target:staging,title:"hold mark"};
 }
 if(mode==="commissioning"){
  const next=(["works-train","works-bay","d10-bridge-leaf"] as const).find(id=>!state.stamps?.some((s:any)=>String(s).includes(id)));
  if(next){const target=WORKS_TOYS.get(next)!;return {target,actionId:next,title:"commission equipment"}}
 }
 const board=m.modeState.config.beaconBoard;
 if(mode==="yard-tag"){
  const seekers:string[]=state.seekers??[],seeking=seekers.includes(c.id);
  const rivals=m.crews.filter(x=>seeking?!seekers.includes(x.id):seekers.includes(x.id)).sort((a,b)=>dist(c.pose,a.pose)-dist(c.pose,b.pose));
  const rival=rivals[0];
  if(rival){
   if(seeking)return {target:rival.pose,title:"chase"};
   const dx=rival.pose.x-c.pose.x,dy=rival.pose.y-c.pose.y,d=rowMath.hypot(dx,dy)||1;
   const sign=((m.seed+c.team)&1)?1:-1;
   return {target:{x:c.pose.x-dx/d*20_000-sign*dy/d*8000,y:c.pose.y-dy/d*20_000+sign*dx/d*8000},title:"evade"};
  }
 }
 if(mode==="capture-the-beacon"&&c.carrying){
  const pad=board?.pads?.[String(c.team)];
  if(pad)return {target:pad,title:"deliver"};
 }
 if(mode==="capture-the-beacon"){
  const token=m.state.beacon??board?.pickup;
  const target={x:token.x,y:token.y};
  // One runner per side contests the pickup. A second machine protects
  // the approach and the other crews spread out to watch the crossings.
  if(options.map==="works"&&!options.district&&options.scriptId!=="tournament"){
   const side=m.crews.filter(k=>k.team===c.team),slot=side.indexOf(c);
   const carrier=m.crews.find(k=>k.carrying),sign=c.team?1:-1;
   const primary=side.find(k=>k.human&&!["walker","chair"].includes(k.def.type))??side[0];
   if(c!==primary){
    if(slot===3)return {target:{x:sign*53500,y:10000},title:"hold bridge"};
    // Keep long spreaders on their own apron. A six-metre spreader
    // cannot yield safely to the returning tender on the causeway.
    if(c.def.type==="reach")return {target:{x:sign*145000,y:82000},title:"guard apron"};
    const lane=slot===1?-1:1;
    if(carrier&&carrier.team!==c.team&&lane===1){
     const pad=board.pads[carrier.team];
     return {target:{x:carrier.pose.x*.65+pad.x*.35,y:carrier.pose.y*.65+pad.y*.35},title:"intercept"};
    }
    return {target:{x:sign*(lane<0?92000:62500),y:lane<0?10000:-34000},title:"screen"};
   }
   // Two long chassis cannot occupy the same ring nose to nose. Once
   // both are on approach, the trailing driver covers the exit instead
   // of shunting the leader. Break a simultaneous arrival by seed.
   if(!carrier){
    const challenger=m.crews.find(k=>k.team!==c.team&&!["walker","chair"].includes(k.def.type)&&dist(k.pose,target)<26_000);
    const gap=challenger?dist(c.pose,target)-dist(challenger.pose,target):0;
    if(challenger&&dist(c.pose,target)<36_000&&(gap>1200||Math.abs(gap)<=1200&&c.team!==((m.seed+m.scores[0]+m.scores[1])&1)))
     return {target:{x:target.x+sign*24_000,y:target.y},title:"cover pickup exit"};
   }
   // Leave the carrier's approach open while it is on our side.
   if(carrier?.team===c.team)return {target:{x:sign*92000,y:10000},title:"escort"};
  }
  // Stable, seed-based lane preference breaks a perfectly mirrored opening without changing the scoring ring.
  if(options.scriptId==="tournament"&&rowMath.hypot(target.x-c.pose.x,target.y-c.pose.y)<15_000){
   const side=((m.seed+c.team)&1)?1:-1;target.x+=side*650;
  }
  return {target,title:"pick up"};
 }
 const rival=m.crews.filter(x=>x.team!==c.team).sort((a,b)=>dist(c.pose,a.pose)-dist(c.pose,b.pose))[0];
 return {target:rival?.pose??{x:0,y:0},title:"engage"};
}
function liveBot(m:Match,c:CrewState,obs:readonly PathObstacle[],works:boolean):Input{
 const slot=m.crews.indexOf(c),p=c.pose,goal=liveGoal(m,c),target=goal.target;
 const plan=works?planWorksRoute(p,target,c.def,p,obs):undefined;
 const aim=works&&plan?.reachable?worksWaypoint(plan,p):!works?route(c,target,obs):target;
 let angle=wrap(rowMath.atan2(aim.y-p.y,aim.x-p.x)-p.h*rad);
 const blocked=m.tick-(m.state.blocked[c.id]??-1e6),foot=c.def.type==="walker"||c.def.type==="chair";
 const d=dist(p,target);
 // The 42-tick dwell is measured at the bed. Brake before the axle
 // reaches the centre and stay put while the bed is inside the ring.
 const docking=works&&m.state.options?.scriptId!=="tournament"&&goal.title==="pick up"&&dist(bedPoint(c),target)<3600;
 const nearGoal=docking||d<(goal.actionId?4500:1800);
 let reverse=!foot&&Math.abs(angle)>2.35;
 const turn=reverse?wrap(angle+Math.PI):angle;
 let throttle=foot?(nearGoal?0:1):nearGoal?0:reverse?-.82:Math.min(1,Math.max(.2,d/10_000));
 if(blocked<75&&!foot)throttle=(m.state.recovery?.[c.id]??-1)*.82;
 if(blocked<75)angle=wrap(angle+(((m.seed+slot)&1)?0.45:-0.45));
 let buttons=0,action:Input["action"]={};
 if(goal.actionId&&WORKS_CONTROL_IDS.has(goal.actionId)&&nearGoal){
  buttons|=Button.Use;action={elementId:goal.actionId,...goal.action};
 }
 if(m.modeState.mode==="certified-time-trial"&&c.def.mast&&nearGoal&&c.v===0&&(m.modeState.state.runs?.[c.id]?.gates??0)===4){
  buttons|=Button.Mast;action.raise=c.mast===c.def.mast.loweredTop;
 }
 const tag=m.modeState.mode==="yard-tag",seekers:string[]=tag?(m.modeState.state.seekers??[]):[];
 const rival=m.crews.filter(x=>tag?!seekers.includes(x.id):x.team!==c.team).sort((a,b)=>dist(p,a.pose)-dist(p,b.pose))[0];
 const shouldShoot=!!rival&&dist(p,rival.pose)<24_000&&
  (tag?seekers.includes(c.id):rival.carrying||c.carrying&&m.state.options?.scriptId==="tournament");
 // In the 1v1 tournament, avoid repeatedly holding a stationary rival at
 // the pickup. Fire at a moving carrier only when it is already in front.
 // The regular-match rule stays unchanged; stationary team shooters can
 // otherwise lock a target on the pickup and prevent a fair run.
 const duel=m.state.options?.scriptId==="tournament";
 const fireArc=duel?0.32:0.48;
 const opening=tag||!!rival&&Math.abs(rival.v)>3800&&
  Math.abs(wrap(rowMath.atan2(rival.pose.y-p.y,rival.pose.x-p.x)-p.h*rad))<fireArc;
 if(shouldShoot&&opening&&(m.tick+slot*29+m.seed)%(tag||duel?75:420)<15){
  buttons|=Button.Laser;
  angle=wrap(rowMath.atan2(rival!.pose.y-p.y,rival!.pose.x-p.x)-p.h*rad);
  const yaw=angle/rad,pitch=rowMath.atan2(rival!.pose.z+1450-p.z-c.def.cab,dist(p,rival!.pose))/rad;
  return {throttle,steer:Math.max(-1,Math.min(1,turn*(reverse?-1:1)*1.5)),buttons,action,aimYaw:yaw,aimPitch:pitch};
 }
 return {throttle,steer:Math.max(-1,Math.min(1,turn*(reverse?-1:1)*1.5)),buttons,action};
}
