// The small dig save: exact, a fraction of the size, and an older save opens in it.
// --only=exact|swing|old|long|apart   long is not in the default run: 500 cuts, some minutes. --fault=floor puts one cell a hundredth of a millimetre off and must go red.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {Bowl} from "../station9/bowl";
import {encode,restore,openShift,key} from "../station9/shift";
import {pack,unpack} from "../station9/dig-save";
const only=process.argv.find(a=>a.startsWith("--only="))?.slice(7),fault=process.argv.find(a=>a.startsWith("--fault="))?.slice(8);
const red:string[]=[],say=(ok:boolean,what:string,...more:any[])=>{console.log(ok?"ok  ":"RED ",what,...more);if(!ok)red.push(what)};
const half=5_242_880/2,first="row.xl.north.r09.1";
// The truck stands in the mint bay of the dig, its tray in reach.
const t={x:-130.938,y:13.898,h:1.47*Math.PI/180,v:0},far={x:112,y:0};
const finish=(j:Bowl)=>{while(j.busy)j.tick(t)};
/** One cut, and the bucket put aside. */
function cut(j:Bowl){
 if(!j.action(t))return false;finish(j);if(!j.bucket)return false;
 j.action(t,j.bed>j.capacity-1500);finish(j);
 if(j.bed>j.capacity-1500){j.tooth!.pile(j,far,Math.round(j.bed*1000),false);j.bed=0}
 return true;
}
/** Turn on the spot and cut until there are `n` more. */
function ring(j:Bowl,n:number,seen?:()=>void){let got=0;for(let i=0;got<n&&i<150;i++){for(let k=0;k<4;k++)j.crawl(0,1,t);if(cut(j)){got++;seen?.()}}return got}
const ground=(j:Bowl)=>[...j.tooth!.opened.blocks.values()].map(b=>[b.bx,b.bn,[...b.floor],[...b.low],[...b.high]]);
const same=(a:Bowl,b:Bowl)=>{try{assert.deepStrictEqual(ground(a),ground(b));assert.deepStrictEqual([a.cut,a.bite,a.bed,a.bucket,a.dumped,a.cast,a.piles,a.layers,a.tooth!.removedML,a.tooth!.shower.stats()],[b.cut,b.bite,b.bed,b.bucket,b.dumped,b.cast,b.piles,b.layers,b.tooth!.removedML,b.tooth!.shower.stats()]);return true}catch{return false}};
if(!only||only==="exact"){
 const j=new Bowl();ring(j,6);
 const raw=encode(j),k=new Bowl();
 if(fault==="floor"){const b=[...j.tooth!.opened.blocks.values()][7],q=b.floor.findIndex(v=>v===v);b.floor[q]+=1e-5}
 restore(k,raw);
 say(same(j,k),"six cuts come back to the last digit, in the same order",raw.length,"characters,",j.tooth!.opened.blocks.size,"blocks");
 say(encode(k)===raw,"and are written the same again");
 ring(j,3);ring(k,3);say(same(j,k)&&k.cut===9,"three more cuts are the same after opening as without closing");
 const at=raw.indexOf('"ground":"')+40,nudge=raw.slice(0,at)+String.fromCharCode(raw.charCodeAt(at)^1)+raw.slice(at+1);
 for(const [name,bad] of [["one bit of ground changed",nudge],["cut in half",raw.slice(0,raw.length>>1)],["the last block missing",raw.slice(0,-90)+'"}'],["a litre added to the tray",raw.replace('"bed":'+j.bed,'"bed":1').replace(/"bed":\d+/,'"bed":1')]] as const)
  say((()=>{const n=new Bowl();try{restore(n,bad);return false}catch{return !n.cut&&!n.tooth!.opened.blocks.size}})(),"refused, and nothing taken from it: "+name);
}
if(!only||only==="swing"){
 // Closed in the middle of a swing: the swing is not kept. Nothing is lost or taken twice, and C does it again.
 const turn=(j:Bowl)=>{for(let i=0;i<150;i++){for(let k=0;k<4;k++)j.crawl(0,1,t);if(j.action(t))return true}return false};
 for(const at of [1,60,150,228]){
  const j=new Bowl();ring(j,2);turn(j);for(let i=0;i<at&&j.busy;i++)j.tick(t);
  const k=new Bowl();restore(k,encode(j));k.tooth!.check(k);const began=k.cut;
  finish(j);if(!k.bucket){k.action(t);finish(k)}
  say(same(j,k)&&j.cut===3,"closed "+at+" ticks into a swing, then finished","opens with",began,"cuts");
 }
}
if(!only||only==="old"){
 const file=["checks/fixtures/before-chester.json","checks/out/trip/before-chester.json"].find(existsSync)!,old=JSON.parse(readFileSync(file,"utf8"))[first] as string,was=JSON.parse(old);
 const disk=new Map([[first,old]]),store=()=>({getItem:(k:string)=>disk.get(k)??null,setItem:(k:string,v:string)=>{disk.set(k,v)}}),j=new Bowl(),s=openShift(j,store);
 // Read the old bytes here without the game's own reader.
 const floors=was.blocks.map(([x,n,d]:any)=>[x,n,[...new Float32Array(Uint8Array.from(Buffer.from(d,"base64")).buffer,0,100)]]);
 say(s.status==="Restored"&&JSON.stringify(ground(j).map(b=>b.slice(0,3)))===JSON.stringify(floors)&&j.cut===was.cut&&j.bed===was.bed,"an older dig opens, every floor the same",was.cut,"cuts",old.length,"characters");
 say(!disk.has(key),"opening writes nothing");
 j.tooth!.shower.tick();j.tooth!.shower.tick();j.tooth!.shower.tick();s.flush();
 const k=new Bowl(),again=openShift(k,store);
 say(disk.get(first)===old&&again.status==="Restored"&&same(j,k),"written small beside it, old bytes untouched",disk.get(key)?.length,"characters");
 ring(k,1);again.flush();const l=new Bowl();openShift(l,store);
 say(l.cut===was.cut+1&&disk.get(first)===old,"from then on the small one is the dig");
}
if(!only||only==="apart"){
 // The dearest way to dig: every bucket out of ground nobody has touched. Reckoned from thirty of them.
 const j=new Bowl(),m=j.crawler!,none=encode(j).length;let blocks=0,at=0;
 for(let row=0;row<8&&j.cut<100;row++)for(let col=0;col<14&&j.cut<100;col++){Object.assign(m,{x:-120+5.5*col,y:-15+6*row,heading:0});m.sync();cut(j)}
 at=encode(j).length;blocks=j.tooth!.opened.blocks.size;const each=(at-none)/j.cut;
 say(j.cut>=30&&(half-none)/each>=500,"500 cuts that never touch each other would fit in half as well",j.cut,"of them:",at,"characters,",(blocks/j.cut).toFixed(),"blocks and",each.toFixed(),"characters each, so",Math.floor((half-none)/each),"fit");
}
if(only==="long"){
 // Islands 13 m apart, a full turn of cuts round each.
 const j=new Bowl(),m=j.crawler!,sizes:any[]=[],from=performance.now();
 for(let row=0;row<4&&j.cut<500;row++)for(let col=0;col<5&&j.cut<500;col++){
  const x=-160+13*col,y=-9+13*row;Object.assign(m,{x,y,heading:0});m.sync();
  const got=ring(j,500-j.cut);const raw=encode(j);sizes.push([j.cut,raw.length]);console.log("     round E",x,"N",y,got,"cuts,",j.cut,"in all,",raw.length,"characters,",((performance.now()-from)/1000).toFixed()+" s");
 }
 let a=performance.now();const raw=encode(j),wrote=performance.now()-a;writeFileSync("checks/out/dig-500.json",raw);
 a=performance.now();const k=new Bowl();restore(k,raw);const opened=performance.now()-a;
 say(j.cut>=500&&raw.length<=half,"500 cuts fit in half of what the browser allows",j.cut,"cuts",raw.length,"characters of",half,"|",j.tooth!.opened.blocks.size,"blocks | storm",JSON.stringify(j.tooth!.shower.save()).length,"| piles",JSON.stringify(j.piles).length);
 say(same(j,k),"and come back to the last digit","write",wrote.toFixed(),"ms, open",opened.toFixed(),"ms");
}
console.log(red.length?red.length+" red":"All as expected");assert.deepEqual(red,[]);
