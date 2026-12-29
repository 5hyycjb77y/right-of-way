import {compilePath,type PathPiece} from "../../../moves-answer/packages/bim-lint/src/geometry/path";
import {atan2,cos,sin} from "../spine/deterministic-math";
import {type DrivenFrames,direct,rad,zero} from "./driven-frames";

// M100 transmissions at the existing XL radius. Keep the trolley suspension
// and the two falls separate. The load stays vertical, its rigging follows slew.
export function tower(r:DrivenFrames){
 function ease(t:number,at:number,duration:number){
  const u=Math.min(t%1800,1800-t%1800);
  return .5-.5*cos(Math.PI*Math.max(0,Math.min(1,(u-at)/duration)));
 }
 const motor=r.input("slew motor","deg",[-130,0],t=>-130*ease(t,180,540));
 const wheel=r.input("traction wheel","deg",[720,1800],t=>1800-1080*ease(t,180,540));
 const line=r.input("payout","m",[76,110],t=>110-34*(ease(t,0,200)-ease(t,700,200)));
 const jib=r.joint("jib","R",2,[-224,160,0],[{kind:"gear",driver:motor,teethIn:20,teethOut:40,sign:1}],[-65,0]);
 const car=r.joint("trolley","P",0,[0,0,59],[{kind:"roll",driver:wheel,radius:22/(10*Math.PI)}],[8.8,22],jib);
 const fall=r.joint("hook","plumb",2,zero,[{kind:"rope",driver:line,parts:2}],[38,55],car);
 const n=r.skin.length,turn=r.angle(jib);
 for(let i=0;i<n-7;i++){
  const [x,y,z]=r.skin[i];r.place(i,jib,[x+224,y-160,z],turn);
 }
 r.place(n-7,car,zero,turn);
 r.place(n-6,car,[0,-.42,0],turn);r.place(n-5,car,[0,.42,0],turn);
 r.place(n-4,fall,zero,turn);r.place(n-3,fall,[0,0,-.9],turn);
 r.place(n-2,car,[-.85,0,0],turn);r.place(n-1,car,[.85,0,0],turn);
 r.after((b,p)=>{
  const top=p.origins[car][2],z=p.origins[fall][2];
  for(const i of [n-6,n-5]){b[i][2]=(top+z)/2;b[i][5]=top-z}
  b[n-2][2]=b[n-1][2]=z-.9;
 });
}

// No. 182. Counter-luff at the tip preserves both the world vertical and
// the azimuth of the glazing cradle as the turret moves.
export function gondola(r:DrivenFrames){
 const k=.57,motor=r.input("slew motor","deg",[0,180],t=>90*(1-cos(2*Math.PI*(t%840)/840)));
 const turn=r.joint("turntable","R",2,[-194,193.8,23+3*k],[{kind:"gear",driver:motor,teethIn:18,teethOut:36,sign:1}],[0,90]);
 const boom=r.joint("luff","R",1,zero,[],[-38,-38],turn,-38);
 const tip=r.joint("tip","R",1,[12*k,0,0],[],[38,38],boom,38),a=r.angle(turn);
 r.place(0,boom,[6*k,0,0],a);r.place(1,turn,[-1.1*k,0,0],a);
 r.place(2,tip,zero,a);
 for(const i of [-1,1])r.place(i<0?3:4,tip,[0,i*2.7*k,-.6*k],a);
 r.place(5,tip,[0,0,-1.2*k],a);
 for(let i=0;i<3;i++)r.place(6+i,tip,[0,(2*i-2)*k,-1.2*k],a);
}

// No. 178. Two unequal drums joined by their external tangents. Station
// zero is the crown, and the downhill leg is on the right in the XZ plane.
function belt(){
 const a=Math.asin(.1/30),d=a/rad,c=cos(a),s=sin(a);
 const pieces:PathPiece[]=[
  {kind:"arc",center:[0,0],radius:.5,startDeg:90,sweepDeg:-90-d},
  {kind:"line",from:[.5*c,-.5*s],to:[.4*c,-30-.4*s]},
  {kind:"arc",center:[0,-30],radius:.4,startDeg:-d,sweepDeg:-180+2*d},
  {kind:"line",from:[-.4*c,-30-.4*s],to:[-.5*c,-.5*s]},
  {kind:"arc",center:[0,0],radius:.5,startDeg:180+d,sweepDeg:-90-d}
 ];
 const path=compilePath(pieces,true);
 if(!path)throw Error("Grain belt lost tangency");
 return path;
}
export function elevator(r:DrivenFrames){
 const path=belt(),loop=(path.total[0]+path.total[1])/2;
 const extend=r.input("extension","m",[0,3],t=>1.5*(1-cos((t%636)*2*Math.PI/636)));
 const yaw=r.joint("loader cam","R",2,[246,-162,20.6],[{kind:"linear-cam",driver:extend,degPerMetre:28/3}],[-104,-76],-1,-104);
 const first=r.joint("inner tube","P",0,zero,[direct(extend)],[4,7],yaw,4);
 const second=r.joint("outer tube","P",0,zero,[direct(extend)],[4,7],first,4);
 const a=r.angle(yaw);
 r.place(20,yaw,[2,0,0],a);r.place(21,first,[-2,0,0],a);
 r.place(22,first,[2,0,0],a);r.place(23,second,[-2,0,0],a);
 r.place(24,second,[0,0,-3.6],a);r.place(25,second,[0,0,-10.7],a);
 r.after((b,_p,t)=>{
  for(let i=0;i<20;i++){
   const travel=(t/60*1.8%loop+i*8*loop/157)%loop;
   const [x,z]=path.atF(travel),[dx,dz]=path.tangentF(travel);
   const cup=b[i];cup[0]=253+x-.1075*dz;cup[2]=41+z+.1075*dx;cup[8]=atan2(dx,-dz);
  }
 });
}
