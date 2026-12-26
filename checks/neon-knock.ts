// zsh checks/run.sh neon-knock
import "./xl-globals";
import assert from "node:assert/strict";
import {practice} from "../machines/free";
import {site} from "../station9/site";
import {dressing} from "../station9/neon";
import {contactResponse} from "../station9/contacts";
import {setSceneHit,solid} from "../station9/solid";
import {floorAt} from "../station9/footing";
import {impactSlot} from "../voice/xl-impact";
const world=site(),layout=dressing(true);
setSceneHit(layout.touches);world.obstacles.push(...layout.trucks);
const contacts=contactResponse(world),starts=contacts.knock();
assert.equal(starts.length,9);
for(const initial of starts){
 contacts.reset();
 const {x,y,id}=initial,drum=id.includes("barrel"),tower=id.includes("scaffold"),dig=y===-187;
 const g=practice(["flatbed","pumper"],world),u=g.units[0],c=u.c;
 const sign=dig?-1:1;
 Object.assign(c.pose,{x:x*1000,y:(y-12*sign)*1000,h:sign*90});

 const tick=()=>{
  const i=g.match.log.length,v=c.v;
  g.step([{throttle:1},{}]);contacts.step(g,i,[v,0]);
 };
 const pose=()=>contacts.knock().find(p=>p.id===id)!;
 assert.equal(floorAt(x,y),null);
 for(let k=0;k<330&&!contacts.last;k++)tick();
 const hit=contacts.last;
 assert.equal(hit?.target,id,JSON.stringify({id,o:c.pose,last:g.match.log.at(-1)?.call?.text}));
 assert(hit&&hit.speed>2.5);
 const carry=c.v/1000;
 assert(carry>0&&carry<hit.speed);
 const cue=impactSlot(hit.target);
 assert.equal(cue,tower?"hit-scaffold":drum?"hit-barrel":"hit-pallet");
 const front=c.pose.y;
 const verify=()=>{
  const p=pose(),b=layout.boxes.find(b=>b.id===id)!,o=layout.trucks.find(b=>b.id===id)!;
  assert(Math.abs((o.x[1]+o.x[0])/2000-p.x)<.001 &&Math.abs((o.y[1]+o.y[0])/2000-p.y)<.001);
  assert(Math.abs(o.z[1]/1000-p.z*2)<.001);
  assert(b.x===p.x&&b.y===p.y&&b.hi===p.z*2);
  assert(solid(p.x,p.y,.13,1.8,.28));
  assert(solid(p.x,p.y,.06,2,.48));
  for(const other of layout.boxes)if(other!==b&&other.lo<b.hi&&other.hi>0)
   assert(Math.abs(b.x-other.x)>=(b.w+other.w)/2||Math.abs(b.y-other.y)>=(b.d+other.d)/2,[b.id,other.id,p.x,p.y].join(" "));
 };
 for(let k=0;k<10;k++){verify();tick();assert(c.v>0,JSON.stringify([k,id,c.pose,g.match.log.at(-1)?.call?.text,hit]))}
 const advance=(c.pose.y-front)*sign/1000;assert(advance>.5);
 const mid=JSON.parse(JSON.stringify(contacts.save())),partial=pose();
 for(let k=0;k<300;k++){if(k<(dig?36:48)){tick();assert(c.v>0,[id,k,g.match.log.at(-1)?.call?.text].join(" "))}else contacts.advance();verify()}
 const settled=pose();
 assert.equal(settled.angle,Math.PI/2);assert.equal(settled.speed,0);
 assert(drum?Math.abs(settled.roll)>Math.PI:settled.roll===0);
 assert(!solid(x,y,.1,2,.28));
 assert(floorAt(x,y)!==null);
 assert.equal(floorAt(settled.x,settled.y),null);
 contacts.reset();assert.deepEqual(contacts.knock(),starts);
 contacts.load(mid);assert.deepEqual(pose(),partial);
 for(let k=0;k<300;k++)contacts.advance();
 assert.deepEqual(pose(),settled);
 console.log(JSON.stringify({id,x,y,cue,speed:hit.speed,carry,advance,settled}));
}
contacts.reset();
// Start 8 mm clear with the flatbed front 6.34 m ahead of the axle.
// A slow sweep can then witness actual contact rather than a buffer.
for(const {x,y,id} of starts.slice(0,3)){
 const d=layout.boxes.find(b=>b.id===id)!.d;
 for(const speed of [1,9]){
  contacts.reset();
  const g=practice(["flatbed","pumper"],world),c=g.units[0].c;
  Object.assign(c.pose,{x:x*1000,y:(y-d/2-6.348)*1000,h:90});c.v=speed*1000;
  g.step([{throttle:1},{}]);contacts.step(g,0,[speed*1000,0]);
  assert.equal(contacts.last?.target,id,JSON.stringify(g.match.log.at(-1)));
  const first=contacts.knock().find(p=>p.id===id)!;
  assert(c.v>0&&Math.abs(first.x-x)<.02);
  for(let k=0;k<600;k++)contacts.advance();
  const p=contacts.knock().find(p=>p.id===id)!;
  console.log("Sweep",id,speed,"m/s, first lateral mm",Math.abs(first.x-x)*1000,"final",p.x,p.y,p.roll);
 }
}
contacts.reset();
