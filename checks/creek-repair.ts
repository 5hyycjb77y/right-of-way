import {installCreek} from "../station9/creek-play";
import {roads,X} from "../station9/creek-grade";
import {high,low} from "../station9/creek";
import {createRequire} from "node:module";const {JSDOM}=createRequire(__filename)("jsdom");
import assert from "node:assert/strict";
const doc=new JSDOM('<div></div>').window.document,root=doc.body;
function test(soak:number,repair:string,when:number){
 const scene:any={userData:{}}, host={obstacles:[],person:()=>undefined};
 const c=installCreek(scene,root,host,()=>[],i=>({start:[540,660,720][i],duration:[1740,1860,2040][i]}),{update(){},dispose(){}});
 const all=Array.from(root.querySelectorAll("button")) as HTMLButtonElement[];c.s.soak=soak;
 const blocked=[0,0,0],pool=[0,0,0],max=[0,0,0],bound=[];
 for(let k=0;k<21600;k+=6){
  if(k===when){if(repair==="fit")all[3].click();all[repair==="fit"?3:2].click()}
  const n=Math.floor(k/7200);
  c.step(k);
  if(c.c.flood())blocked[n]++;
  if(host.obstacles.length===10)pool[n]++;
  max[n]=Math.max(max[n],c.c.depth[3]);
  if(k%7200===0)bound.push([k,c.c.depth[3],c.c.flood(),c.c.books().input]);
 }
 assert.deepEqual(pool,blocked);assert(blocked[0]>0&&blocked[1]===0&&blocked[2]===0);
 for(const y of roads)for(let x=X-12;x<X+12;x+=.1)assert(!scene.userData.bankStops(x,y));
 c.dispose();assert(!host.obstacles.length);
 console.log(soak,repair,when,blocked,bound);
}
for(const soak of [0,25])for(const repair of ["clear","fit"])for(const when of [7200,7800,7860])test(soak,repair,when);
