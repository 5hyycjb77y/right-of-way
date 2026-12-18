import type {PathSegment} from "../../../moves-answer/packages/bim-lint/src/geometry/swept-path";
import site from "./works-map.v3.json";

/** The dock port and Forge spur now line up with the moving deck. Reserve
 * the entire through route before entering either intersection. */
export function dockCrossing(outbound:boolean,bridgeDownAndLocked:boolean) {
  if(!bridgeDownAndLocked)return null;
  const [a,b]=[site.gatesM["zone-crossdock8"],site.gatesM["zone-forge"]];
  const lanes=["lane-dock-east-spur","lane-north-bridge","lane-forge-spur"];
  const route=lanes.map(id=>site.lanes.find(l=>l.id===id)!.polylineM);
  const chain=[...route[0]].reverse().concat(route[1].slice(1),route[2].slice(1));
  const [u,v]=site.slots.crossdock.portsM[1];
  if(a[0]!==u||a[1]!==v||route[0][0][0]!==route[1][0][0]||route[1][1][0]!==route[2][0][0]||
    chain[0][0]!==u||chain.at(-1)![0]!==b[0]||route.flat().some(p=>p[1]!==v)||b[1]!==v||
    chain.some(([x],i)=>i&&x<=chain[i-1][0]))throw new Error("Disconnected east-port road");
  const pose=([x,y]:number[])=>({x:x*1000,y:y*1000,headingDeg:outbound?0:180});
  const segments:PathSegment[]=[{kind:"straight",length:(b[0]-a[0])*1000}];
  return {start:pose(outbound?a:b),goal:pose(outbound?b:a),segments,lanes:outbound?lanes:lanes.reverse()};
}

type P=number[];
type Lane=(typeof site.lanes)[number];
const key=(p:P)=>p.join(",");
const distance=(p:P,q:P)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const liesOn=([x,y]:P,a:P,b:P)=>x>=Math.min(a[0],b[0])&&x<=Math.max(a[0],b[0])&&
  y>=Math.min(a[1],b[1])&&y<=Math.max(a[1],b[1]);

/** A gate is an exact point on the road. Split physical intersections, even
 * where neither road supplied a vertex. No edges cross the host interior. */
export function roadGraph(lanes:Lane[]){
  const legs=lanes.flatMap(l=>l.polylineM.slice(1).map((b,i)=>{
    const a=l.polylineM[i];
    if((a[0]===b[0])===(a[1]===b[1]))throw new Error("Expected one nonzero axis on "+l.id);
    return {a,b,id:l.id};
  }));
  const points=new Map<string,P>();
  function vertex(p:P){points.set(key(p),p);}
  for(const {a,b} of legs){
    vertex(a);vertex(b);
    if(a[0]!==b[0])continue;
    for(const {a:c,b:d} of legs)if(c[1]===d[1]){
      const p=[a[0],c[1]];
      if(liesOn(p,a,b)&&liesOn(p,c,d))vertex(p);
    }
  }
  Object.values(site.gatesM).forEach(vertex);
  const edges=new Map([...points.keys()].map(k=>[k,new Map<string,{lane:string;m:number}>()]));
  for(const {a,b,id} of legs){
    const path=[...points.values()].filter(p=>liesOn(p,a,b)).sort((p,q)=>distance(p,a)-distance(q,a));
    for(let i=1;i<path.length;i++){
      const u=key(path[i-1]),v=key(path[i]),m=distance(path[i-1],path[i]);
      if(edges.get(u)!.has(v))throw new Error("Duplicate road segment "+id);
      edges.get(u)!.set(v,{lane:id,m});edges.get(v)!.set(u,{lane:id,m});
    }
  }
  return {edges,points};
}

export function districtTrips(bridgeDown:boolean) {
  const lanes=site.lanes.filter(l=>bridgeDown||!site.slots.bridge.downOnly.includes(l.id));
  const {edges,points}=roadGraph(lanes);
  const gates=Object.entries(site.gatesM);
  const speed=site.sizeJudgement.flatbedTopSpeedMS;
  const trips=gates.flatMap(([from,origin],i)=>{
    const source=key(origin),remaining=new Set(edges.keys()),cost=new Map([[source,0]]);
    const via=new Map<string,string>();
    while(remaining.size){
      let u="",best=Infinity;
      for(const k of remaining)if((cost.get(k)??Infinity)<best){u=k;best=cost.get(k)!;}
      if(!Number.isFinite(best))throw new Error("Disconnected yard from "+from);
      remaining.delete(u);
      for(const [v,{m}] of edges.get(u)!)if(best+m<(cost.get(v)??Infinity)){
        cost.set(v,best+m);via.set(v,u);
      }
    }
    return gates.slice(i+1).map(([to,target])=>{
      const dest=key(target),lengthM=cost.get(dest)!,keys=[dest];
      while(keys[0]!==source)keys.unshift(via.get(keys[0])!);
      const route=keys.slice(1).map((k,i)=>edges.get(keys[i])!.get(k)!.lane);
      return {from,to,lengthM,seconds:lengthM/speed,pathM:keys.map(k=>points.get(k)!),route};
    });
  });
  const ordered=[...trips].sort((a,b)=>a.lengthM-b.lengthM);
  const median=ordered[Math.floor(ordered.length/2)],longest=ordered.at(-1)!;
  return {bridgeDown,speed,vertices:edges.size,segments:[...edges.values()].reduce((n,e)=>n+e.size,0)/2,
    pairs:trips.length,medianM:median.lengthM,medianSec:median.seconds,longestM:longest.lengthM,longestSec:longest.seconds,trips};
}
