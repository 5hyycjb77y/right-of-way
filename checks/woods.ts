// zsh heavy.sh zsh checks/run.sh woods
// Trees stay past the fences where no truck can go, grass stays off the roads and yards, and the wood is the same every time.
import assert from "node:assert/strict";
import {plants,fence} from "../station9/woods";
import {hillHeight} from "../station9/inlet";
import {surfaceAt,yard,site} from "../station9/site";
import {edges,segment} from "../works-xl/track";
import spec from "../machines/scenery/spec.json";
const all=plants(),low=plants(true);
assert.deepEqual(all,plants());assert.deepEqual(low,plants(true));
const trees=all.filter(p=>p.art.startsWith("tree")),grass=all.filter(p=>p.art.startsWith("grass"));
assert.equal(trees.length+grass.length,all.length);
assert(trees.length>200&&trees.length<420,"trees "+trees.length);assert(grass.length>1200&&grass.length<4500,"grass "+grass.length);
assert(low.length<trees.length&&low.every(p=>p.art.startsWith("tree")));
const pieces=spec.pieces as Record<string,{size:number[]}>;
for(const p of trees){
 // The trunk and the whole bank of a wood stand past the fence. Only a single tree's branches may lean over it.
 const wood=p.art.startsWith("treeline"),[w,d]=pieces[wood?"treeline":"tree"].size,c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw));
 const rx=wood?(w*c+d*s)/2*p.scale:.6,ry=wood?(w*s+d*c)/2*p.scale:.6;
 const past=[p.x-rx-fence.east,fence.west-p.x-rx,p.y-ry-fence.north].some(v=>v>=0);
 assert(past,p.art+" reaches inside the fence at "+[p.x,p.y]);
 assert(p.y>-430&&Math.abs(p.x)<800&&p.y<620,"off the turf at "+[p.x,p.y]);
}
const roads=Object.keys(edges).map(id=>segment(id,edges[id].a)),blocks=site().obstacles;
let nearest=99;
for(const p of grass){
 for(const r of roads){
  const a=Math.max(0,Math.min(r.len,(p.x-r.x)*r.dx+(p.y-r.y)*r.dy)),gap=Math.hypot(p.x-r.x-r.dx*a,p.y-r.y-r.dy*a)-r.width/2;
  nearest=Math.min(nearest,gap);assert(gap>1.5,"grass on a road at "+[p.x,p.y]);
 }
 for(const m of yard.machines){const [l,b,r,t]=m.area;assert(!(p.x>l&&p.x<r&&p.y>b&&p.y<t),"grass in "+m.id)}
 for(const b of blocks)if(b.kind==="box")assert(!(p.x>b.x[0]/1000&&p.x<b.x[1]/1000&&p.y>b.y[0]/1000&&p.y<b.y[1]/1000),"grass in "+b.id);
 // It is planted flat, so it only grows where the ground is flat.
 assert(Math.abs(surfaceAt(p.x,p.y)??hillHeight(p.x,p.y))<.2,"grass off the ground at "+[p.x,p.y]);
}
console.log(`Woods: ${trees.length} trees and banks past the fence, ${grass.length} tufts, nearest road edge ${nearest.toFixed(1)} m; light version ${low.length} trees`);
