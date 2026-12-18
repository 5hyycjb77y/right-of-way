import site from "../works/works-map.v3.json";
import {R,final} from "./rules";
type Point={x:number,y:number};
type Link={a:number,b:number,len:number,width:number};
export const nodes:Point[]=[],links:Link[]=[],adj:number[][]=[];
const index=new Map<string,number>();
function node(x:number,y:number){
 const key=x+","+y,id=index.get(key);if(id!==undefined)return id;
 const n=nodes.push({x,y})-1;adj.push([]);index.set(key,n);return n;
}
export function lookup(x:number,y:number){
 const v=index.get(x+","+y);if(v===undefined)throw Error("Off-road post "+x+","+y);return v;
}
const metric=(a:number,b:number)=>Math.abs(nodes[a].x-nodes[b].x)+Math.abs(nodes[a].y-nodes[b].y);
const order=(a:number,b:number)=>nodes[a].x-nodes[b].x||nodes[a].y-nodes[b].y;
// Dot’s night-site revision extends the crane spur and adds the disconnected ramp.
const night=[...site.lanes.map(l=>l.id==="lane-crane-spur"?{...l,polylineM:[[-219,150],[-145,150]]}:l),
 {widthM:18.3,polylineM:[[300,-30],[300,96]]}];
const segments=night.flatMap(l=>{
 const p=l.polylineM.map(([x,y])=>node(x,y));
 return p.slice(1).map((b,i)=>({a:p[i],b,width:l.widthM}));
});
for(const [x,y] of Object.values(site.gatesM))node(x,y);
const original=nodes.map((_,i)=>i);
for(const {a,b,width} of segments){
 const along=original.filter(i=>metric(a,i)+metric(i,b)===metric(a,b)).sort((u,v)=>metric(a,u)-metric(a,v));
 for(let i=1;i<along.length;i++){
  const start=along[i-1],end=along[i],steps=Math.ceil(metric(start,end)/R.segment);
  let u=start;
  for(let j=1;j<=steps;j++){
   const coord=(k:keyof Point)=>Number((nodes[start][k]+(nodes[end][k]-nodes[start][k])*j/steps).toFixed(6));
   const v=node(coord("x"),coord("y")),id=links.push({a:u,b:v,len:metric(u,v),width})-1;
   adj[u].push(id);adj[v].push(id);u=v;
  }
 }
}
export const other=(e:number,u:number)=>links[e].a===u?links[e].b:links[e].a;
export const edge=(u:number,v:number)=>adj[u].find(e=>other(e,u)===v)!;
const cache=new Map<number,{dist:number[],prev:number[]}>();
export function tree(start:number){
 const cached=cache.get(start);if(cached)return cached;
 const dist=nodes.map(()=>Infinity),prev=nodes.map(()=>-1),q=[start];dist[start]=0;
 while(q.length){
  q.sort((a,b)=>dist[b]-dist[a]||order(b,a));
  const u=q.pop()!;
  for(const e of adj[u]){
   const v=other(e,u),d=dist[u]+links[e].len;
   if(d<dist[v]-1e-9){prev[v]=u;dist[v]=d;q.push(v)}
  }
 }
 const result={dist,prev};cache.set(start,result);return result;
}
export const center=lookup(...site.gatesM["zone-channel"] as [number,number]),radius=tree(center).dist;
export const roads=links.filter(l=>isFinite(radius[l.a]));
export const inside=(r:number)=>nodes.map((_,i)=>i).filter(i=>radius[i]<=r+1e-8).sort(order);
export const starts=original.filter(i=>radius[i]<=R.spawnLimit).sort((a,b)=>radius[a]-radius[b]||order(a,b)).slice(0,8);
export const zones=R.phases.map(p=>inside(p[2]));
export const posts=R.posts.map(p=>({...p,id:lookup(p.x,p.y)}));
export const depots=R.depots.map(([x,y])=>lookup(x,y)),kiosk=lookup(R.kiosk[0],R.kiosk[1]);
export function path(a:number,b:number){
 const {prev}=tree(a),p=[b];
 while(b!==a){b=prev[b];if(b<0)throw Error("Unlinked destination");p.push(b)}
 return p.reverse();
}
export function refuge(a:number,k:number){
 const d=tree(a).dist;return zones[k].reduce((u,v)=>d[v]<d[u]?v:u);
}
export const inward=refuge(posts[2].id,final);
export function duration(a:number,b:number,rig:number,skill:number){
 return metric(a,b)/(R.speeds[rig]*R.pace[skill]*(rig<2?1:R.drive))+(rig<2?R.walkCost:R.driveCost);
}
export function eta(a:number,b:number,rig:number,skill:number,t:number){
 const route=path(a,b);
 for(let i=1;i<route.length;i++)t=Math.ceil(t-1e-10)+duration(route[i-1],route[i],rig,skill);
 return t;
}
export type Offer={name:string,id:number,points:number,open:number,hold:number};
export function options(a:number,k:number,rig:number,skill:number,t:number){
 const [ann,cut,,,points]=R.phases[k],limit=k?R.phases[k-1][2]:Math.max(...starts.map(i=>radius[i]),R.phases[0][2]);
 const candidates:Offer[]=k===final?posts:zones[k].map(id=>({id,name:"Dispatch",points,open:ann,hold:R.scan}));
 const choices=[];
 for(const p of candidates){
  if(k!==final&&(tree(a).dist[p.id]<R.minimum||radius[a]<=limit&&path(a,p.id).some(n=>radius[n]>limit+1e-8)))continue;
  const arrival=eta(a,p.id,rig,skill,t),receipt=Math.max(p.open,arrival)+p.hold;
  if(receipt<=(k===final?R.horn-1:cut))choices.push({...p,arrival,receipt});
 }
 return choices.sort((x,y)=>x.receipt-y.receipt||order(x.id,y.id));
}
