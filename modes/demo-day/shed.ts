import data from "./shed.json";
import type {Obstacle} from "./stack";
export const {count,pieces,frames}=data;
export const bayX=(i:number)=>6+i*5;
export const bayBox=(i:number):Obstacle=>({id:i+3,x:bayX(i),z:-7,l:2.5,w:3,yaw:0});
export function shed(seed:number){
 return Array.from({length:4},(_,i)=>({id:i,tied:i===2,removed:0,start:-1,settled:false,
  owner:-1,variant:((seed>>>i)+i)%4,overload:0}));
}
export type Bay=ReturnType<typeof shed>[number];
export function supports(bays:Bay[]){
 const active=(i:number)=>{const b=bays[pieces[i].bay];return b.start<0&&!(b.removed&(1<<pieces[i].part))};
 const edges=pieces.map(()=>[] as number[]),queue:number[]=[];
 pieces.forEach((p,i)=>{
  if(!active(i))return;
  if(!p.rests.length)queue.push(i);
  for(const j of p.rests)edges[j].push(i);
  if(p.kind==="beam"&&bays[p.bay].tied&&p.bay<3)edges[i+count].push(i);
 });
 const reached=new Set(queue);
 for(const i of queue)for(const j of edges[i])if(!reached.has(j)){reached.add(j);queue.push(j)}
 return bays.map(b=>{
  const first=b.id*count;
  const standing=[1,2,3,4].filter(j=>reached.has(first+j)).length;
  const tie=b.tied&&bays[b.id+1]?.start<0&&reached.has(first+count+8);
  const capacity=standing*3+(tie?5:0);
  const load=(b.removed&256?7:11)+b.overload;
  return {connected:!!(b.removed&256)||reached.has(first+8),capacity,load};
 });
}
export function remove(bays:Bay[],i:number,part:number,owner:number){
 const b=bays[i];if(!b||b.start>=0||part<1||part>=count||b.removed&(1<<part))return false;
 b.removed|=1<<part;b.owner=owner;return true;
}
// A neighbouring bay receives load only on the transfer tick, so traversing
// this array never collapses the whole frame in a single pass.
export function fail(bays:Bay[],tick:number){
 let dirty=false;
 for(const b of bays){
  if(b.start<0)continue;
  const age=tick-b.start,next=bays[b.id+1];
  if(age===28&&next&&next.start<0){next.overload+=3;next.owner=b.owner}
  if(age===2*(frames-1)){b.settled=true;dirty=true}
 }
 const paths=supports(bays);
 for(const b of bays){
  const p=paths[b.id];
  if(b.start<0&&(!p.connected||p.load>p.capacity))b.start=tick;
 }
 return dirty;
}
export function rubble(bays:Bay[]){
 return bays.map(b=>b.settled?{...bayBox(b.id),l:2.85,w:3.45}:bayBox(b.id));
}
