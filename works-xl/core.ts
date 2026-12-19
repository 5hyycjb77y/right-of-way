// The Works joint runs are commissioned offline in core-bake.ts. XL owns only
// integer positions on those runs. Waiting for occupancy never accrues debt.
import {sin,cos,atan2} from "../spine/deterministic-math";
import {parts as p} from "./core-parts";
import type {Box,Machine,Phase,Rect} from "./machine";
const deg=Math.PI/180,half=Math.PI/2,sides=[-1,1];
const dark=0x1b343f,steel=0x4a6876,alloy=0x9bb1b6,cream=0xf6ebce,glass=0x245267;
const amber=0xffaf22,oxide=0xc45231,red=0xe53f2e,yellow=0xffe25e,green=0x41ffb2,teal=0x16888c;
const lamp=(state:Phase,t:number)=>state==="open"?green:state==="warning"?t%24<12?yellow:amber:red;
const clamp=(n:number,end:number)=>Math.max(0,Math.min(end,n));
type Part=readonly [number,number,number,number,number,number];
const footprint=([x,y,,w,d]:Part):Rect=>[x-w/2,y-d/2,x+w/2,y+d/2];
function strut(b:Box,x:number,y:number,z:number,len:number,w:number,d:number,a:number,c:number){
 b(x+len/2*cos(a),y,z+len/2*sin(a),len,w,d,c,0,a);
}

// D10. The referee protects the entire channel until the deck is seated.
const bridgePhase=(tick:number):Phase=>tick%1200<630?"open":tick%1200<810?"warning":"closed";
const beacons=[-18,6].flatMap(x=>[3.8,16.2].map(y=>[x,y]));
const bridge:Machine={
 id:"T04",area:[-18.5,3.3,6.5,16.7],barrier:[-16.4,4.4,4,15.6],phase:bridgePhase,
 solids:beacons.map(([x,y])=>[x-.44,y-.44,x+.44,y+.44]),
 build(b){
  const [x,y,,w,d]=p.deck;
  b(x,y,.13,w,d,.012,0x34858d);
  for(const [u,v] of beacons){
   b(u,v,1.55,.52,.52,3.1,steel);b(u,v,2.8,.74,.85,1.35,dark);
   for(let i=0;i<3;i++)b(u,v,.3+i*.6,.56,.56,.23,amber);
  }
  for(const sign of sides){
   b(x,y+sign*5.95,.35,w,.55,.7,dark);
   b(x,y+sign*5.95,.75,w,.6,.13,amber);
   for(const edge of [-19.8,7.8])b(edge,y+sign*2.4,.12,.52,4.8,.02,cream);
  }
 },
 move(b,tick){
  const [x,y,,w,d,h]=p.deck,t=tick%1200;
  const step=clamp(Math.ceil(Math.min(t-809,1200-t)/6),p.deckSteps);
  const a=step*half/p.deckSteps,c=cos(a),s=sin(a);
  const at=(u:number,v:number,z:number,l:number,r:number,f:number,color:number,pitch=0)=>
   b(x-w/2+u*c-z*s,y+v,.18+u*s+z*c,l,r,f,color,0,a+pitch);
  at(w/2,0,-h/2,w,d,h,steel);
  for(const sign of sides){
   at(w/2,sign*4.93,.014,w,.14,.025,cream);
   at(w/2,sign*5.37,.16,w,.4,.3,dark);
   at(w/2,sign*5.37,1.27,w,.16,.16,amber);
   for(let i=0;i<5;i++)at(.32+4.84*i,sign*5.37,.75,.14,.14,1.1,alloy);
  }
  for(let i=0;i<5;i++){
   at(i*4+2,0,.016,2,.14,.03,cream);
   at(i*4+2,0,-.36,.36,d,.14,oxide);
  }
  for(const [u,v] of beacons)b(u,v,2.8,.79,.54,.54,lamp(bridgePhase(t),t));
 }
};

// D13 geometry, lights lead and native 300 mm slots. XL game timing
// divides the shuttle at the far siding. Each service reserves one complete
// leg, with 15 s clear, 3 s warning and 19.35 s held (including arm travel).
const lower=90,dwell=60,begin=900,close=begin+p.lights;
const depart=close+lower+dwell,clear=depart+p.leg*p.slot,service=clear+lower;
function railPhase(tick:number):Phase{
 const t=tick%service;
 return t<begin?"open":t<close?"warning":"closed";
}
export function railFrame(tick:number){
 const t=tick%service,step=Math.floor(clamp(t-depart,p.leg*p.slot)/p.slot);
 const distance=Math.min(p.travel,step*p.stride);
 return {
  phase:railPhase(tick),
  angle:half*(1-clamp(t-close,lower)/lower+clamp(t-clear,lower)/lower),
  offset:tick%(2*service)<service?distance:p.travel-distance,
 };
}
const rail:Machine={
 id:"T05",area:[-288,-171,-134,-157],barrier:[-208.5,-170.2,-199.5,-157.8],phase:railPhase,
 solids:[[-288,-165.6,-208.5,-162.4],[-199.5,-165.6,-134,-162.4],...p.posts.map(footprint)],
 build(b){
  const y=p.train[0][1];
  b(-211,y,.02,154,3.88,.035,steel);
  for(let x=-287;x<=-135;x+=2)b(x,y,.06,.34,2.86,.06,0x62473a);
  for(const side of sides)b(-211,y+side*p.track/2,.11,154,.13,.09,alloy);
  for(const post of p.posts){
   const [x,y]=post;
   b(...post as Part,amber);b(x,y,2.4,.28,.25,2,dark);b(x,y,3,1.24,.36,.63,dark);
   for(const sign of sides)b(x,y,3.9,1.65,.12,.22,cream,0,.55*sign);
  }
 },
 move(b,tick){
  const {angle:a,offset,phase}=railFrame(tick);
  const [cross,,z,len,d,h]=p.arm;
  for(const [u,y] of p.posts){
   const sign=u<cross?1:-1,x=cross-sign*len/2,c=sign*cos(a),s=sin(a);
   b(x+c*len/2,y,z+s*len/2,len,d,h,cream,0,sign*a);
   for(let i=.5;i<len;i+=1.5)b(x+c*i,y,z+s*i,.65,d+.01,h+.01,red,0,sign*a);
   for(const side of sides)b(u+side*.31,y,3,.44,.4,.44,phase==="open"?steel:(tick%40<20)===(side>0)?red:oxide);
  }
  for(const [i,car] of p.train.entries()){
   const [u,y,,w,d]=car,x=u+offset;
   b(x,y,1,w,d,.42,dark);
   for(const sign of sides)b(x+sign*(w/2-2.25),y,.51,3,d-.32,.82,steel);
   if(i){
    b(x,y,1.27,w,d,.15,oxide);
    for(const sign of sides)b(x+sign*4.8,y,1.67,.25,d,.75,amber);
    b(x+.5*w+.5,y,.82,1,.38,.36,dark);
   }else{
    b(x,y,2.18,w-.8,d-.32,2,oxide);
    b(x,y,2.02,w-.69,d-.28,.31,cream);
    b(x-3.35,y,3.27,3.88,d,.98,glass);b(x-3.35,y,3.96,4.4,d,.4,amber);
    b(x+.9,y,3.57,.72,.72,.83,dark,0,0,"cylinder");
    for(let j=0;j<7;j++)b(x+1.8+j*.49,y,2.67,.22,d-.22,.61,steel);
    for(const sign of sides)b(x+w/2-.36,y+sign*.89,2.65,.22,.47,.47,yellow);
   }
  }
 }
};

// D16 carrier + trunnion. Out, rotate, pour, right the pot, return.
const forge:Machine={
 id:"T01",area:[196,-12,232,22],solids:[[199,1,229,21]],
 build(b){
  b(214,11,.04,30,20,.1,steel);
  b(...p.bed,dark);
  for(const y of [1.9,20.1]){
   for(const x of [200,214,228]){
    b(x,y,4.25,.73,.73,8.5,oxide);b(x,y,.85,.89,.89,1.7,dark);
    b(x,y,1.42,.93,.93,.34,amber);
   }
   b(214,y,8.62,30,.87,.92,oxide);b(214,y,9.12,30,.32,.12,alloy);
   for(let i=0;i<7;i++)b(202+4*i,y,7.9,4.26,.25,.24,oxide,0,i%2?.32:-.32);
  }
 },
 move(b,tick){
  const [run,tip,walk,total,hold]=p.pour,end=total*p.slot;
  const t=tick%(2*end+hold+90),step=clamp(Math.floor(Math.min(t,2*end+hold-t)/p.slot),total);
  const shift=run*Math.min(step,walk)/walk,a=-tip*deg*clamp(step-walk,total-walk)/(total-walk);
  for(const [i,[x,y,z,w,d,h]] of p.gantry.entries())b(x+shift,y,z,w,d,h,i<5?amber:dark);
  const [x,y,z,w,d,h]=p.pot;
  b(x+shift,y,z,w,d,h,oxide,0,a);
  b(x+shift-.85*sin(a),y,z+.85*cos(a),w+.12,d+.12,.2,dark,0,a);
  if(step===total){
   b(x+shift+.91,y,2.32,.28,.28,3.05,yellow);
   b(p.bed[0],y,.85,2.5,2.5,.09,0xff7029);
  }
 }
};

// T02 and T09 are two sites on one transfer. Yard.advance couples their holds.
// The chute seats before feed, the loader runs for the receipt's full interval,
// then the belt retracts and turns home before the mixer deploys to pour.
const approach=180,stroke=(p.belt.length-1)*p.slot,pause=90;
const aligned=approach+stroke+pause,loaded=aligned+p.charge;
const reverse=loaded+approach,home=reverse+stroke+pause,cycle=home+360;
function beltPhase(tick:number):Phase{
 const t=tick%cycle;
 if(t<approach||t>=loaded&&t<reverse)return "warning";
 return t<aligned||t>=reverse&&t<home?"closed":"open";
}
const belt:Machine={
 id:"T09",area:[212,-137,236,-113],solids:[footprint(p.pedestal),...p.legs.map(footprint)],
 barrier:[210.5,-132,217.5,-118],phase:beltPhase,
 build(b){
  b(...p.pedestal,steel);b(...p.hopper,teal);
  for(const leg of p.legs)b(...leg as Part,amber);
  for(const head of p.heads)b(...head as Part,dark);
  b(224,-125,4.25,1.72,1.72,.33,amber,0,0,"cylinder");
 },
 move(b,tick){
  const t=tick%cycle,u=clamp(Math.min(t-approach,home-t),stroke+pause);
  const step=Math.floor((u-clamp(u-p.laneSteps*p.slot,pause))/p.slot);
  const [angle,extension]=p.belt[step],a=angle*deg,c=cos(a),s=sin(a);
  const [x,y]=p.pedestal,[,,z,w,d,h]=p.sleeve,reach=w/2+extension;
  b(x+4*c,y+4*s,z,w,d,h,steel,a);
  b(x+reach*c,y+reach*s,z,p.slide[3],p.slide[4],p.slide[5],amber,a);
  for(const side of sides)b(x+4*c-side*s*.61,y+4*s+side*c*.61,z+.2,8,.09,.32,teal,a);
  const signal=lamp(beltPhase(t),t);
  b(x,y,z+.43,.45,.45,.46,signal);
  for(const side of sides)b(214,-125+side*7.6,.12,3.8,.44,.02,signal);
  const charging=t>=aligned&&t<loaded;
  if(charging){
   for(let i=0;i<6;i++){
    const distance=(reach+3)*((t+i*24)%144)/144;
    b(x+distance*c,y+distance*s,z+.15,.64,.68,.22,0xbe9062,a);
   }
   b(p.gate[0],p.gate[1],4.05,.32,.32,.58,0xbe9062);
  }else b(...p.gate,red);
 }
};
const chute:Machine={
 id:"T02",area:[216,-140,228,-130],solids:[[218.1,-136.6,226,-133.4]],
 build(b){
  const [x,y]=p.mixer;
  b(x,y,.91,7.66,2.35,.72,dark);
  b(x-2.72,y,2.2,2.22,2.54,2.34,teal);
  b(x-2.85,y,2.62,2.04,2.6,1.05,glass);
  b(x-2.72,y,3.35,2.34,2.66,.18,cream);
  for(const i of [-2.7,1.57,3])for(const s of sides)b(x+i,y+s*1.17,.6,1.14,1.14,.46,dark,half,half,"cylinder");
  b(...p.rearLip,alloy);
  b(x+3.32,y,1.16,1.36,2,.57,amber);
  b(x+3.48,y,.52,1.03,1.7,.55,steel);
 },
 move(b,tick){
  const t=tick%cycle,[turn,end,strokeM]=p.stow;
  const i=clamp(Math.floor(Math.min(t,home+end*p.slot-t)/p.slot),end);
  const a=Math.min(i,turn)*Math.PI/turn,slide=strokeM*clamp(i-turn,end-turn)/(end-turn);
  const [x,y]=p.mixer,[u,v,z,w,d,h]=p.chute;
  const X=u-w/2-slide+w/2*cos(a),Y=v+w/2*sin(a);
  b(X,Y,z,w,d,h,amber,a);
  for(const side of sides)b(X-side*.26*sin(a),Y+side*.26*cos(a),z+.17,w,.07,.16,alloy,a);
  const angle=half+.06;
  b(x+.4,y,3.16,1.89,1.89,3.85,cream,0,angle,"cylinder");
  for(const q of [-1.1,.85])b(x+.4+q,y,3.16+q*.06,1.95,1.95,.36,teal,0,angle,"cylinder");
  if(i===0)b(u+w/2,y,1.34,.23,.23,1.01,alloy);
  b(x-2.72,y,3.56,.38,.38,.27,i===end?green:amber);
 }
};

const dig:Machine={
 id:"T03",area:[210,164,230,184],solids:[[217.5,172.5,229,175.5]],
 build(b){
  b(220,174,.95,3.7,2.41,.48,dark);
  for(const side of sides){
   b(219.9,174+side*.9,.5,4.6,.77,.9,dark);
   for(let i=0;i<6;i++)b(218+i*.74,174+side*1.21,.48,.6,.6,.2,steel,half,half,"cylinder");
  }
  b(219,174,1.63,2.22,2.5,1.27,amber);b(219.55,173.43,2.42,1.42,1.21,1.36,glass);
  b(219.55,173.43,3.14,1.56,1.35,.15,amber);
  b(226,174,.032,4.7,2.5,.033,0x604027);
  b(228.52,174,.4,.25,2.5,.8,steel);
 },
 move(b,tick){
  const t=tick%360,q=p.dig[clamp(Math.floor(Math.min(t,360-t)/7),p.dig.length-1)];
  const [a,h,boom,k,l,stick,x,z,bucket]=q;
  strut(b,220+a,174,h,5.6,.85,.55,boom*deg,amber);
  strut(b,220+k,174,l,2.9,.68,.35,stick*deg,amber);
  strut(b,220+x,174,z,1.17,.9,.6,bucket*deg,steel);
  for(const [u,v] of [[a,h],[k,l],[x,z]])b(220+u,174,v,.49,.49,.99,dark,half,half,"cylinder");
  strut(b,220+a,174,h+.4,3.6,.23,.18,boom*deg,dark);
 }
};

// The T06 installation uses the same 3.2 m platform and interlocked landing
// gates as the Works lift, translated to the CROSSDOCK anchor. T17 is separate.
const lift:Machine={
 id:"T06",area:[-231.2,6.4,-228.8,9.6],solids:[[-230.85,6.5,-229.15,9.5]],
 build(b){
  const [x,y]=p.platform;
  b(x,y,.02,1.68,2.63,.07,dark);
  for(const side of sides)b(x+side*.8,y+1.36,2.2,.13,.18,4.4,teal);
 },
 move(b,tick){
  const t=tick%480,[x,y,z,w,d,h]=p.platform;
  const step=clamp(Math.floor((Math.min(t,480-t)-78)/6),p.liftSteps);
  const height=(p.upper[2]-p.lower[2])*step/p.liftSteps;
  b(x,y,z+height+.07,w,d,h,amber);
  if(t>=60&&t<=420)b(...p.lower,red);
  if(t<192||t>288)b(...p.upper,red);
  const run=Math.sqrt(2.03**2-(height/2)**2);
  for(const s of sides)for(const sign of sides)for(const tier of [0,1])
   b(x+.56*s,y,height*(tier+.5)/2,2.03,.11,.14,steel,half,atan2(sign*height/2,run));
 }
};

// AS6 four-fold, both driven jambs turn through 88 degrees. Derive each
// follower from its track constraint instead of animating an independent leaf.
const bayPhase=(tick:number):Phase=>tick%960<300?"open":tick%960<480?"warning":"closed";
const bay:Machine={
 id:"T08",area:[-289,190,-279,196],phase:bayPhase,barrier:[-286.13,191.75,-281.87,194.25],
 solids:[[-286.58,191.75,-285.65,194.25],[-282.35,191.75,-281.42,194.25]],
 build(b){
  for(const s of sides){
   b(-284+s*2.34,193,2.3,.33,.53,4.6,steel);
   b(-284+s*2.34,193,.63,.42,.63,1.26,amber);
  }
  b(-284,193,4.51,5,.72,.4,oxide);
 },
 move(b,tick){
  const t=tick%960,a=(176-clamp(Math.min(t-479,960-t),176))*.5*deg;
  b(-284,193,4.51,1.24,.77,.19,lamp(bayPhase(t),t));
  const [x,y,u,v,w,d,h]=p.jamb,dy=w*sin(a);
  const rise=p.offset-dy,turn=atan2(rise,Math.sqrt(w*w-rise*rise));
  for(const s of sides){
   let X=s>0?x:u,Y=s>0?y:v;
   for(const angle of [a,turn]){
    const ix=s*w*cos(angle),iy=s*w*sin(angle);
    b(X+ix/2,Y+iy/2,h/2,w,d,h,teal,angle);
    b(X+ix/2,Y+iy/2,2.95,w-.13,d+.01,1.22,glass,angle);
    b(X+ix/2,Y+iy/2,.46,w,d+.015,.25,amber,angle);
    b(X,Y,h/2,.079,.079,h,dark);
    X+=ix;Y+=iy;
   }
  }
 }
};
export const core:Machine[]=[forge,chute,dig,bridge,rail,lift,bay,belt];
