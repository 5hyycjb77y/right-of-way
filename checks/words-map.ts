// The map's words against the recorded drives. Whenever a truck on its way to a place is on the road and pointing along it,
// "then left in N m" means: the driver really turned a corner left within 20 m of there, and turned no corner to the right on the way to it.
// A corner is more than 45 degrees within 16 m of driving.
// Needs the tracks "trip" writes. ./rc.sh <you> words-map [mirror]   mirror swaps left and right. It must go red.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {places,way} from "../station9/way";
type Row=[tick:number,x:number,n:number,z:number,h:number,v:number,steer:number];
const mirror=process.argv[2]==="mirror",whole=JSON.parse(readFileSync("checks/out/trip/track-whole.json","utf8")) as Row[];
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a)),place=(n:string)=>places.find(p=>p.name===n)!;
let said=0,worst=0,where="",bad:string[]=[];
for(const [to,from,end] of [["519 Chester",560,9100],["Ferry",10000,13400],["Station 9",25500,31100]] as const){
 const rows=whole.filter(r=>r[0]>=from&&r[0]<=end),s=[0];
 for(let i=1;i<rows.length;i++)s.push(s[i-1]+Math.hypot(rows[i][1]-rows[i-1][1],rows[i][2]-rows[i-1][2]));
 const corner=(i:number)=>{let a=i,b=i;while(a&&s[i]-s[a]<8)a--;while(b<rows.length-1&&s[b]-s[i]<8)b++;return wrap((rows[b][4]-rows[a][4])*Math.PI/180)};
 const bend=rows.map((_,i)=>corner(i));let last="";
 for(let i=0;i<rows.length;i+=15){
  const [tick,x,n,,h,v]=rows[i];if(v<2)continue;
  const text=way(place(to),x,n,h*Math.PI/180),m=text.match(/Follow the road, then (left|right)( at the 519 sign)? in (\d+) m/);
  const at="tick "+tick+" E "+x.toFixed(0)+" N "+n.toFixed(0)+" for "+to+": "+text;
  const shape=text.replace(/[\d.]+ (km|m)/g,"#");if(shape!==last){console.log(at);last=shape}
  assert.ok(!/Turn round/.test(text),"sent back, "+at);
  if(!m)continue;
  const way1=(m[1]==="left")!==mirror?1:-1,goal=s[i]+Number(m[3]);said++;
  let hit=-1;for(let j=i;j<rows.length&&s[j]<goal+20;j++)if(s[j]>goal-20&&bend[j]*way1>=Math.PI/4&&(hit<0||bend[j]*way1>bend[hit]*way1))hit=j;
  if(hit<0){bad.push("the driver did not turn "+m[1]+" there, "+at);continue}
  for(let j=i;j<hit;j++)if(s[j]-s[i]>20&&bend[j]*way1<=-Math.PI/4){bad.push("the driver turned the other way first, "+at);break}
  const off=Math.abs(s[hit]-goal);if(off>worst){worst=off;where=at}
 }
}
console.log(said,"turns called. Furthest from where the driver turned:",worst.toFixed(0),"m,",where);
for(const b of bad.slice(0,8))console.log("WRONG",b);
assert.equal(bad.length,0,bad.length+" wrong");assert.ok(said>300);assert.ok(worst<=20,"a turn called "+worst.toFixed(0)+" m out");
// From each place to every other, facing every way: always a distance and a first move, never a blank.
for(const a of places)for(const b of places)if(a!==b)for(let k=0;k<8;k++){
 const text=way(b,a.x,a.y,k*Math.PI/4);assert.match(text,/^(\d+ m|\d\.\d km)\. \S/,a.name+" to "+b.name+": "+text);
}
// Anywhere in the lot at 519 Chester, facing any way, you are there. It used to say "20 m. Turn round" in the west end of it.
for(const [x,y] of [[111,-558],[111,-622],[169,-622],[169,-558],[113,-575],[124,-584]])for(let k=0;k<8;k++)assert.equal(way(place("519 Chester"),x,y,k*Math.PI/4),"You're here");
// Facing Station 9's doors, the quay is to the right, and the first corner is at E 145.
assert.match(way(place("Ferry"),73,10,Math.PI/2),/^\d+ m\. Right, then right in 70 m$/);
