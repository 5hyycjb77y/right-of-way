import type {PathObstacle} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import type {MachineDef,Pose} from "./contract";
import site from "../works/works-map.v3.json";
import {roadGraph} from "../works/routes";

export interface WorksPoint {x:number;y:number}
export interface WorksRoute {points:WorksPoint[];lanes:string[];distanceMm:number;reachable:boolean;reason?:string}

const SCALE=1000,MAX_APPROACH_MM=40_000,WAYPOINT_MM=3_000;
type RoadEdge={lane:string;m:number};
type Node={key:string;point:WorksPoint;edges:Map<string,RoadEdge>};
const nodeKey=(x:number,y:number)=>`${Math.round(x)},${Math.round(y)}`;

function roadNodes():Map<string,Node>{
 const source=roadGraph([...site.lanes]),nodes=new Map<string,Node>();
 const get=(x:number,y:number)=>{
  const point={x:x*SCALE,y:y*SCALE},key=nodeKey(point.x,point.y);
  let node=nodes.get(key);if(!node)nodes.set(key,node={key,point,edges:new Map()});return node;
 };
 for(const [from,neighbors] of source.edges){
  const a=source.points.get(from)!;
  for(const [to,edge] of neighbors){
   if(from>=to)continue;
   const b=source.points.get(to)!,length=Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!)*SCALE;
   const steps=Math.max(1,Math.ceil(length/12_000)),previous=get(a[0]!,a[1]!);
   let last=previous;
   for(let i=1;i<=steps;i++){
    const t=i/steps,next=i===steps?get(b[0]!,b[1]!):get(a[0]!+(b[0]!-a[0]!)*t,a[1]!+(b[1]!-a[1]!)*t);
    const distance=Math.hypot(next.point.x-last.point.x,next.point.y-last.point.y);
    last.edges.set(next.key,{lane:edge.lane,m:distance});next.edges.set(last.key,{lane:edge.lane,m:distance});last=next;
   }
  }
 }
 return nodes;
}
const ROAD_NODES=roadNodes();

function vehicleProfile(def:MachineDef){
 let halfWidth=0,bottom=Infinity,top=-Infinity;
 for(const layer of def.layers){
  halfWidth=Math.max(halfWidth,Math.abs(layer.y[0]),Math.abs(layer.y[1]));
  bottom=Math.min(bottom,layer.z[0]);top=Math.max(top,layer.z[1]);
 }
 return {halfWidth:halfWidth+100,bottom:Number.isFinite(bottom)?bottom:0,top:Number.isFinite(top)?top:3000};
}

function segmentHitsBox(a:WorksPoint,b:WorksPoint,x0:number,x1:number,y0:number,y1:number){
 let low=0,high=1,dx=b.x-a.x,dy=b.y-a.y;
 for(const [p,d,min,max] of [[a.x,dx,x0,x1],[a.y,dy,y0,y1]] as const){
  if(Math.abs(d)<1e-7){if(p<min||p>max)return false;continue}
  const t0=(min-p)/d,t1=(max-p)/d;
  low=Math.max(low,Math.min(t0,t1));high=Math.min(high,Math.max(t0,t1));
  if(low>high)return false;
 }
 return true;
}

/** Prepare the live obstacle snapshot once per planning request. This is a
 * steering hint only. The game's independent swept check still decides each move. */
function sightLines(def:MachineDef,z:number,obstacles:readonly PathObstacle[]){
 const {halfWidth,bottom,top}=vehicleProfile(def);
 const boxes:Array<Record<"C"|"S"|"cx"|"cy"|"hx"|"hy"|"x0"|"x1"|"y0"|"y1",number>>=[];
 const posts:Array<{x:number;y:number;r:number}>=[];
 for(const o of obstacles){
  if(o.z[0]>z+top||o.z[1]<z+bottom)continue;
  if(o.kind==="post"){posts.push({x:o.at[0],y:o.at[1],r:o.radius+halfWidth});continue}
  // Crew hulls are handled at the motion step. A carrier may be the target.
  if(o.id.startsWith("["))continue;
  const h=-(o.rotDeg??0)*Math.PI/180,C=Math.cos(h),S=Math.sin(h);
  const cx=(o.x[0]+o.x[1])/2,cy=(o.y[0]+o.y[1])/2;
  const hx=(o.x[1]-o.x[0])/2+halfWidth+(o.clearance??0),hy=(o.y[1]-o.y[0])/2+halfWidth+(o.clearance??0);
  const ex=Math.abs(C)*hx+Math.abs(S)*hy,ey=Math.abs(S)*hx+Math.abs(C)*hy;
  boxes.push({C,S,cx,cy,hx,hy,x0:cx-ex,x1:cx+ex,y0:cy-ey,y1:cy+ey});
 }
 return (a:WorksPoint,b:WorksPoint)=>{
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y);
  const dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;
  for(const {x,y,r} of posts){
   if(x<x0-r||x>x1+r||y<y0-r||y>y1+r)continue;
   const t=l2?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/l2)):0;
   if(Math.hypot(x-a.x-t*dx,y-a.y-t*dy)<=r)return false;
  }
  for(const o of boxes){
   if(x0>o.x1||x1<o.x0||y0>o.y1||y1<o.y0)continue;
   const {C,S,cx,cy,hx,hy}=o;
   const p={x:(a.x-cx)*C-(a.y-cy)*S,y:(a.x-cx)*S+(a.y-cy)*C};
   const q={x:(b.x-cx)*C-(b.y-cy)*S,y:(b.x-cx)*S+(b.y-cy)*C};
   if(segmentHitsBox(p,q,-hx,hx,-hy,hy))return false;
  }
  return true;
 };
}
function nearestLinks(p:WorksPoint,clear:ReturnType<typeof sightLines>){
 const found:{key:string;distance:number}[]=[];
 for(const node of ROAD_NODES.values()){
  const dx=node.point.x-p.x,dy=node.point.y-p.y;
  if(dx*dx+dy*dy>MAX_APPROACH_MM*MAX_APPROACH_MM||!clear(p,node.point))continue;
  found.push({key:node.key,distance:Math.hypot(dx,dy)});
 }
 found.sort((a,b)=>a.distance-b.distance);
 return found.slice(0,12);
}

/** Translate a compact W2 point using the W2B district-local bounds and transforms. */
export function translateCompactWorksPoint(point:WorksPoint,districtHint?:string):WorksPoint & {district:string}{
 const zones=site.districts.map(d=>{
  const delta=(site.translationsM as Record<string,number[]>)[d.zoneId];
  if(!delta)throw new Error("Missing Works translation for "+d.zoneId);
  return {id:d.zoneId,area:(d.boundsM.x[1]-d.boundsM.x[0])*(d.boundsM.y[1]-d.boundsM.y[0]),x:[d.boundsM.x[0]-delta[0],d.boundsM.x[1]-delta[0]],y:[d.boundsM.y[0]-delta[1],d.boundsM.y[1]-delta[1]],delta};
 });
 const x=point.x/SCALE,y=point.y/SCALE;
 const containing=zones.filter(z=>x>=z.x[0]-0.001&&x<=z.x[1]+0.001&&y>=z.y[0]-0.001&&y<=z.y[1]+0.001);
 const zone=(districtHint&&zones.find(z=>z.id===districtHint))??containing.sort((a,b)=>a.area-b.area)[0];
 if(!zone)throw new Error(`Compact Works point (${x}, ${y}) is outside every W2B district`);
 return {x:point.x+zone.delta[0]*SCALE,y:point.y+zone.delta[1]*SCALE,district:zone.id};
}

/** Shortest available W2B lane route. The referee still validates every moved segment. */
export function planWorksRoute(start:WorksPoint,dest:WorksPoint,def:MachineDef,pose:Pick<Pose,"z">,obstacles:readonly PathObstacle[],options:{blockedLanes?:ReadonlySet<string>}={}):WorksRoute{
 const clear=sightLines(def,pose.z,obstacles);
 if(Math.hypot(dest.x-start.x,dest.y-start.y)<1500&&clear(start,dest))return {points:[start,dest],lanes:[],distanceMm:Math.hypot(dest.x-start.x,dest.y-start.y),reachable:true};
 const from=nearestLinks(start,clear),to=nearestLinks(dest,clear);
 if(!from.length||!to.length)return {points:[start,dest],lanes:[],distanceMm:Math.hypot(dest.x-start.x,dest.y-start.y),reachable:false,reason:"No clear connection from the crew and goal to a W2B road."};
 const targetCosts=new Map(to.map(link=>[link.key,link.distance]));
 const costs=new Map<string,number>(),parent=new Map<string,{key:string;lane:string}>(),done=new Set<string>();
 // A* with a Euclidean lower bound. Keep only the live frontier in the
 // priority scan, so long trips do not repeatedly visit the whole graph.
 const frontier=new Map<string,number>();
 function offer(key:string,g:number){
  const p=ROAD_NODES.get(key)!.point;
  costs.set(key,g);frontier.set(key,g+Math.hypot(dest.x-p.x,dest.y-p.y));
 }
 for(const link of from)if(link.distance<(costs.get(link.key)??Infinity))offer(link.key,link.distance);
 let winner="",best=Infinity;
 while(frontier.size){
  let key="",lower=Infinity;
  for(const [id,f] of frontier)if(f<lower){key=id;lower=f}
  if(!key||lower>=best)break;
  frontier.delete(key);
  const min=costs.get(key)!;
  done.add(key);
  const final=targetCosts.get(key);if(final!==undefined&&min+final<best){winner=key;best=min+final}
  const current=ROAD_NODES.get(key)!;
  for(const [next,edge] of current.edges){
   if(options.blockedLanes?.has(edge.lane)||done.has(next)||edge.m<=0)continue;
   const target=ROAD_NODES.get(next)!;
   if(!clear(current.point,target.point))continue;
   const cost=min+edge.m;
   if(cost<(costs.get(next)??Infinity)){offer(next,cost);parent.set(next,{key,lane:edge.lane})}
  }
 }
 if(!winner)return {points:[start,dest],lanes:[],distanceMm:Math.hypot(dest.x-start.x,dest.y-start.y),reachable:false,reason:"The current W2B roads do not connect the crew to this goal with the observed clearances."};
 const keys=[winner],lanes:string[]=[];
 while(parent.has(keys[0]!)){const p=parent.get(keys[0]!)!;lanes.unshift(p.lane);keys.unshift(p.key)}
 const nodePath=keys.map(k=>ROAD_NODES.get(k)!.point);
 return {points:[start,...nodePath,dest],lanes,distanceMm:Math.round(best),reachable:true};
}

export function worksWaypoint(route:WorksRoute,pose:WorksPoint,arrivalMm=WAYPOINT_MM):WorksPoint{
 if(route.points.length<2)return route.points[0]??pose;
 let index=1;
 while(index<route.points.length-1&&Math.hypot(route.points[index]!.x-pose.x,route.points[index]!.y-pose.y)<=arrivalMm)index++;
 return route.points[index]!;
}
