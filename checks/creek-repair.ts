import {installCreek} from "../station9/creek-play";
import {roads,X} from "../station9/creek-grade";
import {creek} from "../station9/creek";
import {waterSlice} from "../station9/ternwater";
import {createRequire} from "node:module";const {JSDOM}=createRequire(__filename)("jsdom");
import assert from "node:assert/strict";
const doc=new JSDOM('<div></div>').window.document,root=doc.body;
const plan=(i:number)=>({start:[540,660,720][i],duration:[1740,1860,2040][i]});
// Tick of each closure and reopening. The first flood now crosses the cycle
// boundary. A late clearance at zero soak can be followed by a second crest.
const edges=[
 [1692,7308],[1692,7878,8970,9882],[1692,7974,8442,9906],
 [1692,7254],[1692,7836],[1692,7902],
 [2034,7278],[2034,7854],[2034,7926],
 [2034,7236],[2034,7830],[2034,7890]
];
function test(soak:number,repair:string,when:number){
 const scene:any={userData:{}}, host={obstacles:[],person:()=>undefined};
 const c=installCreek(scene,root,host,()=>[],plan,{update(){},dispose(){}});
 const town=creek(),original=[0,0,0],changes:number[]=[];
 const all=Array.from(root.querySelectorAll("button")) as HTMLButtonElement[];c.s.soak=soak;
 const blocked=[0,0,0],pool=[0,0,0],max=[0,0,0],bound=[];
 for(let k=0;k<21600;k+=6){
  if(k===when){if(repair==="fit")all[3].click();all[repair==="fit"?3:2].click()}
  const n=Math.floor(k/7200);
  c.step(k);
  if(k){
   const {seconds,wet}=waterSlice(k-6,plan);
   town.step(seconds,wet,c.s);
  }
  if(town.flood())original[n]++;
  if(c.c.flood()!==Boolean(changes.length%2))changes.push(k);
  if(c.c.flood())blocked[n]++;
  if(host.obstacles.length===10)pool[n]++;
  max[n]=Math.max(max[n],c.c.depth[3]);
  if(k%7200===0)bound.push([k,c.c.depth[3],c.c.flood(),c.c.books().input]);
 }
 assert(original[0]>0&&original[1]===0&&original[2]===0);
 assert.deepEqual(pool,blocked);assert.deepEqual(changes,edges.shift());
 assert(blocked[0]>0&&blocked[1]>0&&blocked[2]===0);
 for(const y of roads)for(let x=X-12;x<X+12;x+=.1)assert(!scene.userData.bankStops(x,y));
 c.dispose();assert(!host.obstacles.length);
 console.log(soak,repair,when,blocked,bound);
}
for(const soak of [0,25])for(const repair of ["clear","fit"])for(const when of [7200,7800,7860])test(soak,repair,when);
