import type {Race,Runner} from "../prix/race";
import {foot} from "../spine/boarding";
import {sin,cos} from "../spine/deterministic-math";
import {layout,type Spot} from "./layout";
import {advance,scatter,touches} from "./physics";
import {sha256HexOf} from "../../../moves-answer/packages/bim-kernel/src/authorship/canonical";

export const propRule="props-1";
export class RaceProps{
 readonly spots:Spot[];
 private readonly gates:Spot[][];
 private readonly tower:Spot;
 private readonly placement:string;
 private key="";
 biggest={tick:0,seat:0,count:0};
 constructor(private readonly race:Race){
  this.spots=layout(race.fit,race.config.seed);
  this.gates=race.fit.gates.map((_,i)=>this.spots.filter(s=>s.gate===i));
  this.tower=this.spots.find(s=>s.kind==="scaffold")!;
  this.placement=this.spots.map(s=>[s.x,s.y,s.mm,s.side].join(",")).join(";");
 }
 closed(gate:number){return this.tower.gate===gate&&this.tower.fall>0}
 clean(r:Runner){return !!r.finish&&!foot(r.c)&&!this.spots.some(s=>s.hits&(1<<r.i))}
 begin(){
  // Clear an entire throw envelope if a foot crew is present, even if a
  // later course adds an extra dismount. Removed furniture never respawns.
  for(const r of this.race.runners)if(foot(r.c)){
   const p=this.race.pose(r);
   for(const s of this.spots)if(!s.cleared&&Math.abs(s.x-p.x)<14000&&Math.abs(s.y-p.y)<14000){
    s.cleared=true;s.active=false;this.key="";
   }
  }
  // Between ticks the marshals move trailing rigs already in the cut to
  // the bypass at the same distance. Reuse route() to require its receipt.
  const tower=this.tower;
  if(tower.fall===1)for(const r of this.race.runners){
   if(r.gate!==tower.gate||r.route!==tower.lane||r.mm>=tower.mm||
    tower.hits&(1<<r.i)||foot(r.c)||r.pit)continue;
   r.route=-1;
   this.race.route(r,0);
  }
  for(const s of this.spots)if(s.active){advance(s);this.key=""}
 }
 contact(r:Runner){
  if(foot(r.c)||r.pit||r.speed<=0)return;
  for(const s of this.gates[r.gate]){
   if(s.cleared||s.lane!==r.route||s.hits&(1<<r.i)||s.hits&&!s.active&&s!==this.tower||
    Math.abs(s.mm-r.mm)>20000||s.fall)continue;
   const p=this.race.pose(r),dx=p.x-s.x,dy=p.y-s.y;
   const x=dx*s.c+dy*s.s,y=dy*s.c-dx*s.s;
   const a=(p.h-s.heading)*Math.PI/180,c=cos(a),t=sin(a);
   // Project the machine's actual stowed layers into the pile frame. This
   // also excludes overhead loads, e.g. a driver on the express gallery.
   let hit=false;
   for(const layer of r.c.def.layers){
    const cx=(layer.x[0]+layer.x[1])/2,cy=(layer.y[0]+layer.y[1])/2;
    const l=(layer.x[1]-layer.x[0])/2,w=(layer.y[1]-layer.y[0])/2;
    for(const b of s.bodies)if(b.quiet<10&&touches(b,x+cx*c-cy*t,y+cx*t+cy*c,
     l*Math.abs(c)+w*Math.abs(t),w*Math.abs(c)+l*Math.abs(t),p.z+layer.z[0],p.z+layer.z[1])){
     hit=true;break;
    }
    if(hit)break;
   }
   if(!hit)continue;
   const impact=scatter(s,r.i,Math.round(r.speed));
   this.key="";
   const loss=Math.round(r.speed*impact.mass/1100);
   r.speed=Math.max(0,r.speed-loss);
   if(impact.count>this.biggest.count)this.biggest={tick:this.race.tick+1,seat:r.i,count:impact.count};
   this.race.log(r,"scatter",impact.hard?"Scaffold down · shortcut closed":!impact.count?"Scaffold clipped · still open":
    impact.count+" "+s.kind+" scattered · −"+(loss*.0036).toFixed(1)+" km/h");
  }
 }
 snapshot(){
  return {biggest:{...this.biggest},spots:this.spots.map(s=>({
   hits:s.hits,active:s.active,cleared:s.cleared,fall:s.fall,bodies:s.bodies.map(b=>({...b}))
  }))};
 }
 restore(state:ReturnType<RaceProps["snapshot"]>){
  if(state.spots.length!==this.spots.length)throw Error("Wrong prop layout");
  this.biggest={...state.biggest};
  state.spots.forEach((saved,i)=>{
   const s=this.spots[i];
   if(saved.bodies.length!==s.bodies.length)throw Error("Wrong prop load");
   s.hits=saved.hits;s.active=saved.active;s.cleared=saved.cleared;s.fall=saved.fall;
   saved.bodies.forEach((b,j)=>Object.assign(s.bodies[j],b));
  });
  this.key="";
 }
 // Hash the complete integer state once per change. Sleeping yards contribute
 // a single cached digest to the race hash, even on a long tape.
 fingerprint(){
  return this.key||=sha256HexOf(JSON.stringify([propRule,this.placement,this.biggest,
   this.spots.map(s=>[s.kind,s.hits,s.cleared,s.active,s.fall,s.bodies.map(b=>
    [b.kind,b.x,b.y,b.z,b.vx,b.vy,b.vz,b.roll,b.spin,b.quiet])])]));
 }
}
