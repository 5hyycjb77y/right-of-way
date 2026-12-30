// zsh heavy.sh zsh checks/run.sh stand-conversion
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {columns,read,type Raw,CENTRE} from "../station9/rain-dome/dome-pack";
import {contacts} from "../station9/rain-dome/dome-contacts";
import {clearZone,Conversion} from "../station9/rain-dome/turns";
import {partition,streams,split56} from "../station9/rain-dome/split";
import {moving} from "../station9/rain-dome/moving";
import kit from "../station9/rain-dome/stand-kit.json";
import {createUnit} from "../machines/free";
import {marks} from "../station9/rides";

const unpack=(b:Buffer)=>{
 const out=gunzipSync(b);return read(out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength));
};
function raw(name:string){
 const b=readFileSync("station9/rain-dome/data/dome-"+name+".bin");
 assert.equal(createHash("sha256").update(b).digest("hex"),streams[name].sha);return unpack(b);
}
function inventory(r:Raw){
 const s=columns(r.arrays.shapes,20);
 return [r.arrays.places.length/4,r.arrays.midx.length/3+s[19].reduce((n,q,i)=>n+q*s[4][i]/3,0)];
}
for(const name of Object.keys(streams)){
 const r=raw(name);
 if(!/^(2-bowl|3-chairs)/.test(name))continue;
 const parts=split56(r,streams[name]);
 const got=Object.values(parts).reduce((v,p)=>inventory(p).map((n,i)=>n+v[i]),[0,0]);
 assert.deepEqual(got,inventory(r));assert(parts.E&&parts.W);
 console.log(name,'conserved placements and triangles',got);
}
assert.throws(()=>partition(12,{E:[[1,4]],W:[[3,2]]}));
assert.throws(()=>partition(12,{E:[[0,4]]},3));
assert.throws(()=>partition(12,{E:[[10,3]]}));
assert.throws(()=>partition(12,{E:[[.5,1]]}));
const d=new Conversion(),r=raw("contacts"),original=contacts(r);
const c=moving(r,unpack(Buffer.from(kit.field.prep.surface,'base64')),unpack(Buffer.from(kit.field.finish.surface,'base64')),d);
const rig=createUnit("flatbed",0),parked=createUnit("hazmat",1);
Object.assign(parked.c.pose,{x:marks.hazmat.x*1000,y:marks.hazmat.y*1000});
Object.assign(rig.c.pose,{x:CENTRE.x*1000,y:CENTRE.y*1000});
assert(clearZone([rig,parked],CENTRE,true));
rig.c.pose.x+=54000;assert(!clearZone([rig,parked],CENTRE,true));
assert(!clearZone([],{x:CENTRE.x,y:CENTRE.y+51}));
d.press(false,true);assert.equal(d.phase,"baseball");
const proof={key:kit.basis.moveKey,turns:[35,-35,35,-35].map((deg,i)=>({deg,stand:[0,3].includes(i)?"standE":"standW"})),limits:[.011,.011]};
const stale=new Conversion();stale.accept({...proof,key:"stale"});assert(stale.fault);
d.accept(proof);
let checks=0;
for(let x=-95;x<=95;x+=2.35)for(let y=-95;y<=95;y+=2.68){
 assert.deepEqual(c.floors(x,y),original.floors(x,y));
 assert.equal(c.wheel(x,y),original.wheel(x,y));
 assert.equal(c.hit(x,y,-6,2,.28),original.hit(x,y,-6,2,.28));
 assert.equal(c.overhead(x,y,-6),original.overhead(x,y,-6));checks++;
}
console.log('home contact samples matched',checks);
d.press(false,false);assert.equal(d.phase,"baseball");
d.press(false,true);d.press(false,true);for(let i=0;i<247;i++)d.advance(true);
const saved=d.save()!,resume=new Conversion();assert(resume.restore(saved));
assert.equal(resume.direction,0);assert.equal(resume.east,d.east);
assert(!resume.restore({...saved,key:'other'}));assert(!resume.restore({...saved,tick:721.5}));
assert(!resume.restore({...saved,phase:"football"}));
d.advance(false);assert.equal(d.tick,247);assert(!d.moving);
d.press(false,true);for(let i=0;i<760;i++)d.advance(true);
assert.equal(d.tick,720);assert.equal(d.west,0);
d.press(false,true);for(let i=0;i<760;i++)d.advance(true);
assert.equal(d.tick,1440);assert.equal(d.west,-35);
for(const [side,a] of [['E',d.east],['W',d.west]] as const){
 const angle=a*Math.PI/180,cs=Math.cos(angle),sn=Math.sin(angle);
 const owned=streams.contacts.ranges;
 const f=columns(r.arrays.foot,9),b=columns(r.arrays.body,4),p=columns(r.arrays.pts,2);
 let count=0,hits=0,changed=0;
 for(const [start,n] of owned.foot![side]!)for(let j=start;j<start+n;j+=47){
  const [x,y,z]=[0,1,2].map(i=>(f[i][j]+f[i+3][j]+f[i+6][j])/3000);
  const u=x*cs-y*sn,v=x*sn+y*cs;
  if(!original.floors(x,y).some(h=>Math.abs(h-z)<1e-5))continue;
  assert(c.floors(u,v).some(h=>Math.abs(h-z)<1e-5));
  if(!original.floors(u,v).some(h=>Math.abs(h-z)<1e-5))changed++;
  count++;
 }
 for(const [start,n] of owned.body![side]!)for(let j=start;j<start+n;j+=5){
  const [x,y]=p.map(row=>row[b[0][j]]/1000);
  const z=(b[2][j]+b[3][j])/2000;
  if(b[2][j]===b[3][j])continue;
  assert(c.hit(x*cs-y*sn,x*sn+y*cs,z-.02,z+.02,.03));hits++;
 }
 assert(count>1000&&hits>600&&changed>500);
 console.log(side,'rotated foot, body and changed elevations',count,hits,changed);
}
d.press(false,true);assert.equal(d.phase,'football');
assert(c.hit(54.86,3.6,-7,2,.3),'goalpost');
d.press(false,true);assert(!c.hit(54.86,3.6,-7,2,.3),'goalpost removed');
for(let i=0;i<2;i++){d.press(true,true);for(let j=0;j<730;j++)d.advance(true)}
d.press(true,true);assert.equal(d.phase,"baseball");assert.equal(d.save(),undefined);
console.log("PASS stand interlocks, reload, transformed contacts, cover swap and home");
