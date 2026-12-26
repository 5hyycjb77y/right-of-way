import {X,grade,reach,catchments,roads,mouth,invert} from "../station9/creek-grade";
import {xl} from "../works-xl/track";
import assert from "node:assert/strict";
const crossings=Object.values(xl.edges).flatMap(({a,b})=>{
 const [l,y]=xl.nodesM[a as keyof typeof xl.nodesM],[r,z]=xl.nodesM[b as keyof typeof xl.nodesM];
 if((l-X)*(r-X)>0)return [];
 assert.equal(y,z);return [y];
}).sort((a,b)=>b-a);
assert.deepEqual(crossings,roads);
for(const d of xl.districts){const [l,r]=d.boundsM.x;assert(X+8<l||X-8>r)}
let cells=0,longest=0;
const a=Array(9).fill(0),paths=new Map<number,[number,number]>();
function trace(x:number,y:number):[number,number]{
 if(x===X)return [reach(y),(y-mouth)/2];
 const k=2000*x+y;if(paths.has(k))return paths.get(k)!;
 const u=x+2*Math.sign(X-x);
 let v=y,best=grade(u,y);
 for(const n of [y+2,y-2])if(Math.abs(n)<=470&&grade(x,n)<best){v=n;best=grade(x,n)}
 assert(best<grade(x,y));
 const [i,d]=trace(v===y?u:x,v);paths.set(k,[i,d+1]);return [i,d+1];
}
for(let y=470;y>mouth;y-=2)assert(invert(y)>invert(y-2));
for(let y=470;y>=-470;y-=2)for(let x=-650;x<=650;x+=2){
 const [i,d]=trace(x,y);cells++;longest=Math.max(longest,d);
 a[i]+=(Math.abs(x)===650?1:2)*(Math.abs(y)===470?1:2);
}
console.log({cells,longest,contributingM2:a,area:a.reduce((a,b)=>a+b),crossings});
assert.deepEqual(a,catchments());assert.equal(a.reduce((a,b)=>a+b),1222000);
