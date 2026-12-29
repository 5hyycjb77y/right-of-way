// Bake Dot's seeded layout against actual free-drive geometry. No planner
// or glTF work in the start menu. Run zsh checks/run.sh woods-plant.
import "./xl-globals";
import {writeFileSync,readFileSync} from "node:fs";
import {site,surfaceAt,yard} from "../station9/site";
import {road} from "../station9/inlet";
import {path} from "../station9/chester-path";
import {routes} from "../station9/climb-routes";
import {edges,segment,xl} from "../works-xl/track";
import {X,mouth,roads as crossings,radius} from "../station9/creek-grade";
import manifest from "./planting/manifest.json";
import solids from "../machines/woods/solids.json";
// @ts-ignore Dot's supplied dependency-free ES module
import {plant} from "./planting/plant.mjs";
const roads=Object.keys(edges).map(id=>{
 const p=segment(id,edges[id].a);
 return {width:p.width+.6,points:[[p.x,p.y],[p.x+p.dx*p.len,p.y+p.dy*p.len]]};
});
roads.push({width:15,points:road});
const paths=[path.map(([x,y])=>[x,y]),[[X-9,470],[X-9,mouth]],[[X+9,470],[X+9,mouth]]];
const buildings:number[][][]=[];
function block(l:number,b:number,r:number,t:number,pad=1){
 if(l>=r||b>=t||b>470||t< -430)return;
 buildings.push([[l-pad,b-pad],[r+pad,b-pad],[r+pad,t+pad],[l-pad,t+pad]]);
}
// Preserve the active dig, working yards, station parking, north road ditch
// controls, ramp, freight, trackside equipment, bridge approaches and berm.
block(-653,-333,-304,111,3);block(-15,-12,356,130);block(180,-195,270,-104);
block(X-9,mouth,X+9,470);block(433,-432,570,-359);
for(const n of crossings)block(X-36,n-radius(n)-6,X+36,n+radius(n)+6);
// Reserve the whole service court and pedestrian approaches, including the gaps between the props.
block(432,216,472,237);block(174,410,215,435);block(-527,236,-462,254);
block(279,-176,294,-160);block(X-16,177,X+16,185);
// Leave the east fence clear for the cross-lane runout and maintenance access.
block(584,196,651,204);
for(const {boundsM:{x:[l,r],y:[b,t]}} of xl.districts)block(l,b,r,t,3);
for(const {area} of yard.machines)block(...area,3);
for(const {foot:{x,y}} of routes)block(x-3,y-3,x+3,y+3);
for(const o of site().obstacles){
 if(o.kind!=="box"||o.id.startsWith("Tree ")||o.id.startsWith("Astrodome / "))continue;
 const x=(o.x[0]+o.x[1])/2000,y=(o.y[0]+o.y[1])/2000;
 const a=(o.rotDeg??0)*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));
 const w=(o.x[1]-o.x[0])/2000,d=(o.y[1]-o.y[0])/2000,b=w*c+d*s,h=w*s+d*c;
 block(x-b,y-h,x+b,y+h,1.5);
}
const height=(x:number,n:number)=>surfaceAt(x,n)??-.01;
const wetness=(x:number,n:number)=>Math.min(1,Math.max(0,1-(Math.abs(x-X)-10)/62,.23+.14*Math.sin(.025*x+.018*n)+.12*Math.cos(.06*n)));
const disturbed=(x:number,n:number)=>roads.some(({points:[[a,b],[c,d]],width})=>{
 const u=c-a,v=d-b,k=Math.min(1,Math.max(0,((x-a)*u+(n-b)*v)/(u*u+v*v)));
 return Math.hypot(x-a-k*u,n-b-k*v)<width/2+16;
});
const catalog=manifest.map(m=>{
 const s=solids[m.id as keyof typeof solids];
 if(s.behavior!==m.walkClass)throw Error(m.id);
 return {art:m.id,kind:m.walkClass==="solid"?"trunk":m.walkClass==="soft"?"soft":"bush",
 radius:m.walkClass==="solid"?m.stemRadius:m.radius,height:s.height,extent:m.radius};
});
const rows:number[][]=[];
for(const [minX,maxX,count,seed] of [[-645,-173,620,504],[-173,-56,1090,518],[-56,645,1340,506]]){
 const input={bounds:{minX,maxX,minZ:-427,maxZ:466},roads,paths,buildings,manifest:manifest.map(m=>({...m,radius:m.radius+.004,walkRadius:m.walkRadius+.004})),seed,count,height,wetness,disturbed};
 const out=plant(input);
 if(out.status!=="ok")throw Error(out.reason+" "+JSON.stringify(out.actual));
 console.log({seed,attempts:out.attempts,actual:out.actual,ferns:out.underPlanted});
 for(const p of out.plants){
  const {x,y,z,yaw,assetId}=p;
  rows.push([catalog.findIndex(q=>q.art===assetId),Math.round(x*1000),Math.round(z*1000),Math.round(y*1000),Math.round(yaw*10000)]);
 }
}
// Some large driftwood variants occur rarely because the wet strip is
// narrow. Sample one complete little nursery per missing deadwood type.
// Keep only its one log after checking all earlier plants for clearance.
for(const [i,type] of catalog.entries()){
 if(rows.some(p=>p[0]===i))continue;
 const nursery=manifest.filter((m,j)=>j===i||!["driftwood","nurse-log","snag","stump"].includes(m.species));
 for(let seed=101;seed<141;seed++){
  const bounds={minX:X-39,maxX:X+39,minZ:30,maxZ:415};
  const result=plant({bounds,roads,paths,buildings,manifest:nursery,seed,count:67,height,wetness,disturbed});
  if(result.status!=="ok")continue;
  const p=result.plants.find((v:{assetId:string})=>v.assetId===type.art);
  if(!p||rows.some(([j,x,n])=>Math.hypot(x/1000-p.x,n/1000-p.z)<catalog[j].radius+type.radius+.01))continue;
  rows.push([i,Math.round(p.x*1000),Math.round(p.z*1000),Math.round(p.y*1000),Math.round(p.yaw*10000)]);
  console.log("Additional deadwood",type.art,seed);break;
 }
 if(!rows.some(p=>p[0]===i))throw Error("No site for "+type.art);
}
// Replant the three bushes on the new Freight Run fill beyond its north toe.
// Keep seeded order and identity for phone thinning, replay and collision.
for(const [i,e,n] of [[2503,146637,-401111],[2878,409693,-409261],[3032,140260,-401230]]){
 const row=rows[i];
 if(row[1]!==e||row[2]!==n||catalog[row[0]].kind!=="bush")throw Error("Resurvey freight verge "+i);
 row[2]+=4200;
 const level=surfaceAt(e/1000,row[2]/1000);
 if(level===null||rows.some(([m,x,y],k)=>k!==i&&Math.hypot(e-x,row[2]-y)/1000<=catalog[row[0]].extent+catalog[m].extent))
  throw Error("Freight planting conflict "+i);
 row[3]=Math.round(level*1000);
}
const file="station9/woodland.json",bytes=JSON.stringify({catalog,rows})+"\n";
console.log(roads.length,"roads",paths.length,"paths",buildings.length,"exclusion polygons",new Set(rows.map(p=>p[0])).size,"variants");
if(process.argv.includes("--verify")){
 if(readFileSync(file,"utf8")!==bytes)throw Error("Regenerate woodland.json");
}else writeFileSync(file,bytes);
