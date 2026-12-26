// zsh heavy.sh zsh checks/run.sh crew
// The construction crew on the family's walking engine, bone by bone: boots stay where they are put, hands stay outside the
// body, nobody comes apart. Then the wheelchair: a lip it can take, one it can't, a door, a stair, and two dozen of them
// about the real ground.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import * as T from "three";
import {loadCrewKit} from "../avatar/runtime";
import {normalizeSpec,SAMPLE_SPECS,type AvatarSpec} from "../avatar/spec";
import {crew,crewActor,crewLine,crewName,rolls,type CrewActor} from "../family/crew";
import {floorAt,footing,type Foot} from "../station9/footing";
import {push,Roll,spots,type Floor} from "../station9/roll";
const file=(n:string)=>new Uint8Array(readFileSync("avatar/assets/"+n)),V=T.Vector3,at=(o:T.Object3D)=>o.getWorldPosition(new V());
async function main(){
const kit=await loadCrewKit({lod0:file("crew-lod0.glb"),lod1:file("crew-lod1.glb"),lod2:file("crew-lod2.glb"),props:file("props.glb"),clips:file("clips-m2m-game.glb")});
assert.equal(new Set(crew.map(crewName)).size,crew.length);for(const s of crew)assert(crewLine(s).includes(crewName(s)),"a line for "+crewName(s));
assert(crew.some(rolls)&&crew.filter(s=>!rolls(s)).length>=5);
// The smallest, the tallest, the broadest and the leanest the locker room makes, besides the crew.
const odd=[[1500,-1,"18-29"],[2000,-1,"60-70"],[1500,3,"45-59"],[1950,3,"30-44"]].map(([h,b,a],i)=>normalizeSpec({...SAMPLE_SPECS[0],nameTag:"ODD"+i,body:{...SAMPLE_SPECS[0].body,statureMm:h,build:b,ageBand:a}} as AvatarSpec));
let worst={gap:0,slide:0,hand:9},shown:string[]=[];
for(const [k,s] of [...crew,...odd].entries()){
 if(rolls(s))continue;
 const a=crewActor(kit,s,4+k),world=new T.Group();world.add(a.figure);
 const bone=(n:string)=>a.figure.getObjectByName(n)!,joint=(n:string)=>a.figure.getObjectByName(n)!;
 let x=0,gap=0,slide=0,hand=9,low=9,high=0,top=0;const was=[new V(),new V()],down=[false,false],long=()=>[["thigh_l","calf_l"],["calf_l","foot_l"],["upperarm_r","lowerarm_r"],["lowerarm_r","hand_r"],["spine_03","neck_01"],["neck_01","head"]].map(([p,q])=>at(bone(p)).distanceTo(at(bone(q))));
 a.reset();a.figure.rotation.y=.4;a.pose(()=>0);world.updateMatrixWorld(true);const lengths=long();
 const go=(n:number,v:number,run=false,rise?:(t:number)=>[number,number])=>{for(let t=0;t<n;t++){
  x+=v/60;const [y,up]=rise?.(t)??[0,NaN],p={x:x*Math.sin(.4),y,z:x*Math.cos(.4),yaw:.4};a.move(v/60,p,rise?up:undefined);
  a.figure.position.set(p.x,p.y,p.z);a.pose(()=>0);world.updateMatrixWorld(true);
  for(const [j,side] of ["l","r"].entries()){
   const f=at(bone("foot_"+side)),J=at(joint("Foot"+side.toUpperCase())),b=at(bone("ball_"+side));gap=Math.max(gap,f.distanceTo(J));
   const planted=!a.feet[j].air&&!rise;if(planted&&down[j]&&b.y<.03)slide=Math.max(slide,Math.hypot(b.x-was[j].x,b.z-was[j].z));was[j].copy(b);down[j]=planted;
   const h=a.figure.worldToLocal(at(bone("hand_"+side)));if(v)hand=Math.min(hand,Math.abs(h.x));low=Math.min(low,b.y);
  }
  high=Math.max(high,at(bone("head")).y);top=Math.max(top,at(bone("hand_r")).y);
  long().forEach((l,i)=>assert(Math.abs(l-lengths[i])<2e-3,crewName(s)+" comes apart"));
 }};
 go(60,0);const stood=at(bone("head")).y;go(240,2.25);go(120,5.6,true);
 go(44,5,true,t=>[Math.max(0,3.6*t/60-4.905*(t/60)**2),3.6-9.81*t/60]);go(90,0);
 a.wave();top=0;go(40,0);assert(top>stood-.12*s.body.statureMm/1000,crewName(s)+" waves at "+top.toFixed(2));go(80,0);
 // Their habit, and a chair.
 a.act();for(let t=0;t<280;t++)go(1,0);
 a.sit({height:.45,lap:true},1);go(30,0);const sat=at(bone("head")).y;assert(sat<stood-.25,crewName(s)+" sits");a.sit(null,0);
 for(const b of ["head","hand_l","ball_r","index_03_l"])assert(at(bone(b)).toArray().every(Number.isFinite),b);
 assert(gap<.012,crewName(s)+" boots leave their joints by "+gap.toFixed(3));assert(slide<.012,crewName(s)+" slides "+slide.toFixed(3));
 assert(hand>.08,crewName(s)+" hand through the hip at "+hand.toFixed(3));assert(low>-.03,crewName(s)+" boots sink to "+low.toFixed(3));
 assert(high-stood>.4&&high-stood<.8,crewName(s)+" jumps "+(high-stood).toFixed(2));worst={gap:Math.max(worst.gap,gap),slide:Math.max(worst.slide,slide),hand:Math.min(worst.hand,hand)};
 shown.push(crewName(s)+" "+(s.body.statureMm/1000).toFixed(2));a.dispose();
}
console.log("On foot:",shown.join(", "),"· boots off their joints",(1000*worst.gap).toFixed(1),"mm, planted boots move",(1000*worst.slide).toFixed(1),"mm, nearest hand to the middle",(100*worst.hand).toFixed(0),"cm");
// Two of the same person never share bones, and a kit change is a new body.
{const a=crewActor(kit,crew[0],4),b=crewActor(kit,crew[0],4);a.figure.position.set(3,0,0);a.reset();b.reset();a.move(.04);a.pose(()=>0);b.pose(()=>0);a.figure.updateMatrixWorld(true);b.figure.updateMatrixWorld(true);
 assert(at(a.figure.getObjectByName("head")!).x>2.5&&Math.abs(at(b.figure.getObjectByName("head")!).x)<.3);
 assert.notEqual(crewActor(kit,{...crew[0],ppe:{...crew[0].ppe,hat:"red"}},10).hash,a.hash)}

// The chair, on made-up floors. A step across the way, and a door in a wall.
const step=(rise:number):Floor=>p=>p.x>2?rise:0,none=()=>false;
function run(floor:Floor,ticks:number,ask=false,hard=false,h=0,stops:(p:Foot)=>boolean=none,dir=0){
 const r=new Roll();let p:Foot={x:0,y:0,z:0},a=h,most=0,lip=0;
 for(let t=0;t<ticks;t++){if(ask&&t%20===0)r.ask();const o=r.step(p,a,Math.cos(dir),Math.sin(dir),hard,floor,stops);most=Math.max(most,Math.hypot(o.pos.x-p.x,o.pos.y-p.y)*60);p=o.pos;a=o.heading;if(r.told)lip=r.lip}
 return {p,a,most,lip};
}
assert(run(step(.012),400).p.x>4,"13 mm is fine");{const r=run(step(.05),400);assert(r.p.x<1.55&&r.lip===50,"50 mm stops it, and says so")}
assert(run(step(.05),500,true).p.x>4,"tipped up it takes 50 mm");{const r=run(step(.17),500,true);assert(r.p.x<1.55&&r.lip===170,"no stairs")}
assert(run(step(-.1),400).p.x>4&&run(step(-.2),400).p.x<1.6,"off a low kerb, not a high one");
{const a=run(()=>0,300),b=run(()=>0,300,false,true);assert(Math.abs(a.most-push.easy)<.02&&Math.abs(b.most-push.hard)<.02)}
// A ramp of one in twelve is slower. One in five is not a ramp.
{const flat=run(()=>0,300).p.x,ramp=run(p=>p.x/12,300).p.x;assert(ramp>.5*flat&&ramp<.85*flat,"1 in 12: "+(ramp/flat).toFixed(2));assert(run(p=>Math.max(0,p.x-1)/5,300).p.x<1.2,"1 in 5")}
const door=(w:number):Floor=>p=>Math.abs(p.x-3)<.1+.24&&Math.abs(p.y)>w/2-.24?null:0;
assert(run(door(.815),500).p.x>5,"an 815 mm door");assert(run(door(.66),500).p.x<3,"a 660 mm door");
// Behind you: it turns on the spot first.
{const r=run(()=>0,60,false,false,0,none,Math.PI*.9);assert(Math.hypot(r.p.x,r.p.y)<.45,"turns before it goes")}
// Two dozen about the works: nobody ends on something they could not have rolled over, and nobody is penned in.
let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;let far=0,penned=0,n=0,said=0;
for(const [x0,y0,x1,y1] of [[185,-185,246,-152],[52,20,92,42],[-150,-40,40,30],[60,-120,180,-20],[120,-615,165,-565],[240,-260,340,-160]])for(let k=0,tries=0;k<4&&tries<80;tries++){
 const x=x0+rnd()*(x1-x0),y=y0+rnd()*(y1-y0),z=floorAt(x,y);if(z===null)continue;
 let p:Foot={x,y,z},h=rnd()*6.28,d=h;const r=new Roll(),from=p;if(!r.fits(p,h,footing,none))continue;k++;n++;let out=0;
 for(let t=0;t<900;t++){if(t%200===199||r.told===100)d=rnd()*6.28;const was=p,o=r.step(p,h,Math.cos(d),Math.sin(d),rnd()<.5,footing,none);p=o.pos;h=o.heading;
  assert(p.z-was.z<=push.lip+.05*push.steep+1e-9,"climbed "+(p.z-was.z));assert(spots.every(([f,l])=>footing({x:p.x+f*Math.cos(h)-l*Math.sin(h),y:p.y+f*Math.sin(h)+l*Math.cos(h)},p)!==null),"a wheel in something");
  far+=Math.hypot(p.x-was.x,p.y-was.y);out=Math.max(out,Math.hypot(p.x-from.x,p.y-from.y));if(r.told===100)said++}
 if(out<2)penned++;
}
assert(n===24&&penned<=1,penned+" penned in");
// Sam's own wheels turn with the push, and rest when Sam does.
{const sam=crewActor(kit,crew.find(rolls)!,6) as CrewActor;assert(sam.rolls&&sam.height<1.4&&sam.eye<sam.height);sam.reset();for(const v of [0,1.3,0]){sam.roll(v,0);sam.move(v/60);sam.pose(()=>0)}sam.dispose()}
console.log("Chair:",n,"rolled",far.toFixed(0),"m,",said,"lips called out,",penned,"penned in");
console.log("crew check passed");
}
main().catch(e=>{console.error(e);process.exit(1)});
