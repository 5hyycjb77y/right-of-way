import assert from "node:assert/strict";
import {creek,design,high,low} from "../station9/creek";
console.table(design);
function storm(sea:number,blocked:boolean,large=false,boards=true,soak=25){
 const c=creek(),s={soak,sea,blocked,large,boards};
 let wet=0,peak=0,lower=0;
 for(let i=0;i<1800;i++){
  c.step(1,i<600,s);wet+=+c.flood();peak=Math.max(peak,c.depth[3]);lower=Math.max(lower,c.depth[7]);
  const b=c.books();assert.equal(b.input+b.tide,b.out+b.verge+b.channel+b.soil);
 }
 return {sea,blocked,large,boards,soak,wet,peak,lower,final:c.flood(),...c.books()};
}
const cases=[storm(low,true),storm(high,true),storm(high,false),storm(high,true,true),storm(high,true,false,false),storm(high,true,false,true,100)];
console.table(cases.map(({wet,peak,lower,final})=>({wet,peak,lower,final})));
assert(cases[0].wet>0&&cases[1].lower>cases[0].lower&&cases[1].tide>0);
assert(cases[1].lower>2.1&&cases[0].lower<2.1);
assert(cases[2].wet===0&&cases[3].wet===0&&cases[5].wet===0);
assert(cases[4].channel!==cases[1].channel);
assert.deepEqual(cases[1],storm(high,true));
for(const p of design)assert(p.flow>=p.q);
console.log(cases);
import {X,grade,invert} from "../station9/creek-grade";
for(let y=-390;y<=-300;y+=2)for(const side of [-1,1]){
 const sill=grade(X+side*6,y)-invert(y);
 assert(cases[1].lower>sill&&cases[0].lower<sill&&cases[5].lower<sill);
}
console.log("Same rain, high tide covers both lower shelves. Low tide and dry high tide do not.");
function replay(){
 const c=creek();
 let random=5308;
 for(let t=0;t<24000;t+=10){
  random=(Math.imul(1664525,random)+1013904223)>>>0;
  c.step(10,t%2400<600,{sea:random&1?high:low,blocked:!!(random&2),boards:!!(random&4),large:!!(random&8),soak:random%101});
  const b=c.books();
  assert.equal(b.input+b.tide,b.out+b.verge+b.channel+b.soil);
  assert(c.depth.every(d=>d>=0)&&c.ditch.every(d=>d>=0));
 }
 return [c.books(),c.depth,c.ditch];
}
assert.deepEqual(replay(),replay());console.log("PASS repeated ten storms with identical randomized actions");
