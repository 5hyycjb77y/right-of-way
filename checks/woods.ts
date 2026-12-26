// zsh checks/run.sh woods. Also run woods-plant --verify to verify the bake.
import "./xl-globals";
import assert from "node:assert/strict";
import {plants,planting,species,forest,treeSolids} from "../station9/tree-solids";
import {site,surfaceAt} from "../station9/site";
import {floorAt} from "../station9/footing";
import {X} from "../station9/creek-grade";
import {edges,segment} from "../works-xl/track";
import {Flight} from "../station9/climb";
import {WorldCues} from "../voice/xl-world";
import {practice} from "../machines/free";
const roads=Object.keys(edges).map(id=>segment(id,edges[id].a));
const phone=plants(true),desk=plants(false);
assert.deepEqual(planting,desk);assert.deepEqual(plants(true),phone);
assert.equal(new Set(desk.map(p=>p.art)).size,54);
assert(phone.length<desk.length);
const solids=new Map(treeSolids.map(t=>[t.id,t])),world=site();
assert.equal(world.obstacles.filter(o=>o.id.startsWith("Tree ")).length,forest.trucks.length);
let minimum=Infinity,side=Infinity,bush=0,soft=0,phoneTrees=0;
const mobile=new Set(phone.map(p=>p.id));
for(const p of desk){
 const a=species[p.model],t=solids.get(p.id);
 const y=surfaceAt(p.x,p.y);
 assert(y!==null&&Math.abs(y-p.bottom)<.001,"Root height "+p.id);
 side=Math.min(side,Math.abs(p.x-X)-8-a.extent);
 for(const r of roads){
  const u=p.x-r.x,v=p.y-r.y,d=Math.max(0,Math.min(r.len,u*r.dx+v*r.dy));
  minimum=Math.min(minimum,Math.hypot(u-d*r.dx,v-d*r.dy)-r.width/2-a.extent);
 }
 if(a.kind==="soft"){assert(!t);soft++;continue}
 assert(t&&t.kind===a.kind);
 if(a.kind==="bush"){assert(forest.touches("bush",p.x,p.y,y,y+1,.3));bush++;continue}
 if(mobile.has(p.id))phoneTrees++;
 assert.equal(floorAt(p.x,p.y),null,p.id);
 assert(forest.touches("trunk",p.x,p.y,y+.26,y+2.03,.28));
 assert(forest.touches("trunk",p.x,p.y,t.top-.1,t.top+1,2.3));
 const box=forest.trucks.find(b=>b.id==="Tree "+t.id);
 assert(box&&box.x[0]<=1000*(p.x-t.radius)&&box.x[1]>=1000*(p.x+t.radius)&&box.z[1]>=t.top*1000);
}
assert(minimum>3&&side>.6&&phoneTrees<forest.trucks.length);
console.log({count:desk.length,low:phone.length,wood:forest.trucks.length,phoneTrees,bush,soft,roadEdge:minimum,creekEdge:side});
// Isolated approach to an actual stem, clear of neighbouring trunks.
const target=treeSolids.find(t=>t.kind==="trunk"&&t.top>7&&t.x>280&&
 treeSolids.every(q=>q===t||q.kind!=="trunk"||Math.hypot(q.x-t.x,q.y-t.y)>28+q.radius));
assert(target);
const {x,y}=target;
const flight=new Flight(0);let foot={x:x-9,y,z:5},banks=0;
assert(flight.ready(foot));
for(let k=0;k<95;k++){
 const state=flight.step(foot,0,false,()=>false);foot=state.pos;
 if(flight.bumped)banks++;
 assert(Math.hypot(x-foot.x,y-foot.y)>target.radius);
}
assert(banks);
const game=practice(["flatbed","pumper"],world);
Object.assign(game.units[0].c.pose,{x:Math.round((x-17)*1000),y:Math.round(y*1000),h:0});
game.units[0].c.v=8100;
for(let n=0;n<175;n++)game.step([{throttle:1},{}]);
const notice=game.match.log.find(l=>l.call?.text.includes("Tree "+target.id));
assert(notice,JSON.stringify([target,game.units[0].notice]));assert(game.units[0].c.pose.x<x*1000);
const sound=new WorldCues(),loops=new Map();
sound.tick({x,y,z:0,world:{heavy:false}},loops,()=>{});assert(loops.has("woods"));
loops.clear();sound.tick({x:70,y:50,z:0,world:{heavy:false}},loops,()=>{});assert(!loops.has("woods"));
console.log(target.id,x,y,banks,"banks",notice.call?.text,"audio near and away OK");
