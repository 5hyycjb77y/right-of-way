import type {Bowl} from "./bowl";
import {Crawler,inTravel,cells,centreOf,tile,inside} from "./crawler";

const tooth=!!(globalThis as any).ROW_TOOTH;
export const key=tooth?"row.xl.north.r09.2":"row.xl.astrodome.north.shift.4";
/** The dig as the game wrote it before the small form. Read once, never written, so the older game still opens it. */
const firstKey="row.xl.north.r09.1";
const previousKey="row.xl.astrodome.sw.shift.2";
const schema="north-cd43b172ece52efb-260x273-bank300-v4";
const previousSchema="sw-2e81b8839a51440a-105x73-bank300-v2";
type Store=Pick<Storage,"getItem"|"setItem">;
const ok=(v:unknown)=>{if(!v)throw Error("Invalid excavation record")};
const amount=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n%300===0;

export function encode(j:Bowl){
 if(j.tooth)return j.tooth.encode(j);
 const m=j.crawler!,holes:number[][]=[];
 j.layers.forEach((v,i)=>{if(v){const p=centreOf(i);holes.push([p.x-.5,p.y-.5,v])}});
 const {x,y,heading,travel}=m;
 return JSON.stringify({schema,holes,lastBite:j.bite,tracks:{x,y,heading,travel},cut:j.cut,bed:j.bed,bucket:j.bucket,
  dumped:j.dumped,cast:j.cast,piles:j.piles});
}

export function restore(j:Bowl,raw:string){
 if(j.tooth)return j.tooth.restore(j,raw);
 const a=JSON.parse(raw),m=j.crawler!;
 ok(a.schema===schema&&Array.isArray(a.holes)&&a.holes.length<=cells&&Array.isArray(a.piles)&&a.piles.length<=cells*2);
 const {x,y,heading,travel}=a.tracks;
 ok([x,y,heading,travel].every(Number.isFinite)&&inTravel(x,y));
 const layers=Array<number>(cells).fill(0),removed=new Set<number>();
 let count=0;
 for(const line of a.holes){
  ok(Array.isArray(line)&&line.length===3);
  const [e,n,l]=line;
  ok(Number.isInteger(e)&&Number.isInteger(n)&&inside(e,n)&&(l===1||l===2));
  const i=tile(e,n);
  ok(!layers[i]&&m.depth(i)>=.3*l);
  layers[i]=l;count+=l;if(l===2)removed.add(i);
 }
 ok(count===0?a.lastBite===-1:Number.isInteger(a.lastBite)&&!!layers[a.lastBite]);
 ok(count===a.cut&&[a.bed,a.bucket,a.cast,a.dumped].every(amount)&&a.bed<=j.capacity&&a.bucket<=j.litres&&a.cast<=a.dumped);
 ok(count*j.litres===a.bed+a.bucket+a.dumped);
 let total=0,singles=0;
 for(const p of a.piles){
  ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<150&&p.y> -150&&p.y<265&&amount(p.litres)&&p.litres>0&&p.litres<=j.capacity);
  total+=p.litres;if(p.litres===j.litres)singles+=j.litres;
 }
 ok(total===a.dumped&&a.cast<=singles);
 // Validate before mutating the live job. In-flight animation never owns a second load.
 const probe=new Crawler();
 Object.assign(probe,{x,y,heading});
 probe.move(0,0,{x:999,y:999,h:0,v:0},layers,true);
 ok(!probe.message);
 Object.assign(j,{layers,removed,bite:a.lastBite,cut:count,bed:a.bed,bucket:a.bucket,dumped:a.dumped,cast:a.cast,piles:a.piles});
 Object.assign(m,{x,y,heading,travel});
 m.sync();
}

export function openShift(j:Bowl,storage:()=>Store=()=>window.localStorage){
 let last:string|null=null,store:Store|undefined,notice="New dig",waiting=0,still=0,rest=0,writes=0,mine:(()=>boolean)|undefined;
 const m=j.crawler!;
 try{
  store=storage();last=store.getItem(key);
  const first=tooth&&last===null?store.getItem(firstKey):null;
  if(last!==null){restore(j,last);notice="Restored"}
  else if(first!==null){notice="Save unreadable · not saving";restore(j,first);notice="Restored"}
  else if(!j.tooth){
   const south=store.getItem("row.xl.astrodome.south.shift.3");
   if(south!==null){
    notice="Southern save held · session only";
    const a=JSON.parse(south);
    ok(a.schema==="south-d6dd249c62e74dc7-120x108-bank300-v3");
    ok(a.tracks.x>=-19&&a.tracks.x<=89&&a.tracks.y>=-7&&a.tracks.y<=89);
    ok(a.holes.every(([x,y]:number[])=>x>=-25&&x<95&&y>=-13&&y<95));
    ok(Number.isInteger(a.lastBite)&&a.lastBite>=-1&&a.lastBite<12960);
    if(a.lastBite>=0)a.lastBite=tile(a.lastBite%120-25,Math.floor(a.lastBite/120)-13);
    a.schema=schema;restore(j,JSON.stringify(a));notice="Restored south";
   }
   const old=south===null?store.getItem(previousKey):null;
   if(old!==null){
    // Build verifies v08 existing and target triangles survive in v12. Never write the old slot.
    notice="Earlier save held · session only";
    const a=JSON.parse(old);
    ok(a.tracks.x>=-19&&a.tracks.x<=74&&a.tracks.y>=-7&&a.tracks.y<=54);
    ok(a.schema===previousSchema&&a.holes.every(([x,y]:number[])=>x>=-25&&x<80&&y>=-13&&y<60));
    ok(Number.isInteger(a.lastBite)&&a.lastBite>=-1&&a.lastBite<105*73);
    if(a.lastBite>=0)a.lastBite=tile(a.lastBite%105-25,Math.floor(a.lastBite/105)-13);
    a.schema=schema;
    restore(j,JSON.stringify(a));notice="Restored southwest";
   }
  }
 }catch{if(notice==="New dig")notice=store&&last!==null?"Save unreadable · not saving":"Session only";store=undefined}
 const stamp=()=>[j.cut,j.bed,j.bucket,j.dumped,j.tooth?.loader.held,j.tooth?.shower.active].join("/");
 const location=()=>[m.x,m.y,m.heading,j.tooth?.loader.x,j.tooth?.loader.y,j.tooth?.loader.heading].join("/");
 const clock=()=>j.tooth?.shower.elapsed??0;
 let material=stamp(),pose=location(),seen=pose,saved=clock();
 function flush(){
  if(!store||material===stamp()&&pose===location()&&clock()===saved)return;
  try{
   const raw=encode(j);
   // The browser allows about 5.2 million characters for the whole site. Leave room for settings and other saves.
   if(raw.length>4_000_000){notice="Dig too big to save · last save kept";store=undefined;return}
   if(mine?.()===false||store.getItem(key)!==last){notice="Newer save · reload";store=undefined;return}
   // Full, most likely. The last save is still there. Try again in ten seconds.
   try{store.setItem(key,raw)}catch{notice="Session only · save failed";rest=600;return}
   last=raw;notice="Saved";material=stamp();pose=location();waiting=0;saved=clock();writes++;
  }catch{notice="Session only · save failed";store=undefined}
 }
 return {flush,get status(){return notice},get writes(){return writes},
  /** Ticks of rain that the save has not seen. */
  get behind(){return Math.round(10*(clock()-saved))},
  /** The drive's save goes with this one: both have to be ours before either is written, and it says when the rain needs saving. */
  guard(f:()=>boolean){mine=f},step(){
  if(!store||rest&&rest--)return;
  const now=location();
  if(now!==seen){seen=now;still=0}else still++;
  // On its tracks: a third of a second after it stops, and every five seconds until then.
  if(material!==stamp()||pose!==now&&(++waiting>=300||still>=20)||!mine&&(clock()-saved>=90||clock()===450&&saved!==450))flush();
 }};
}
