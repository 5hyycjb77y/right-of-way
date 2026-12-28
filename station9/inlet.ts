// Rain Atlas world.mjs. Local E,N = XL + (5700,5350) m. Source north to south, centimetres.
const rows=[[9005,9010,9170,9279,9202,9099,9031,8941,8607,8423,8520,8604,8488,8142,7828,7579,7220,6904,6777,6717,6598,6487,6193,5594,5123,4736,4121,3006,1590,994,-190,-1874,-3063,-3735],[9355,9407,9410,9445,9356,9234,9120,8919,8557,8533,8621,8651,8534,8074,7599,7372,7190,6915,6649,6469,6300,6206,5861,5273,4698,4195,3583,2437,954,209,-1039,-2217,-3214,-4102],[9662,9800,9746,9607,9467,9277,9001,8850,8743,8633,8544,8467,8331,7995,7614,7369,7170,6887,6532,6194,5936,5616,5109,4568,3927,3385,2834,1819,656,-67,-957,-1799,-2932,-4044],[9931,9983,9987,9776,9624,9392,9077,8932,8894,8736,8525,8346,8155,7918,7660,7428,7169,6859,6564,6180,5747,5192,4563,4015,3437,2746,1774,681,288,-282,-514,-1378,-2525,-3537],[10147,10177,10234,9909,9735,9509,9336,9213,9192,9025,8703,8406,8077,7779,7594,7432,7188,6852,6577,6317,5887,5205,4558,3978,3264,2378,1169,-86,-630,-629,-891,-1327,-2046,-3143],[10225,10295,10367,10106,9910,9700,9491,9342,9357,9234,8851,8444,8010,7702,7554,7427,7178,6804,6491,6232,5861,5206,4568,3973,3161,1857,457,-666,-1238,-1220,-1374,-1677,-2039,-2716],[10244,10254,10190,10133,10122,10080,9524,9236,9376,9352,9146,8607,8054,7724,7556,7405,7123,6712,6383,6087,5679,5024,4505,4091,2991,1099,-470,-1215,-1419,-1521,-1483,-1784,-2220,-2786],[10286,10300,10185,10187,10255,10277,9735,9495,9600,9550,9446,8887,8179,7775,7559,7358,7012,6539,6264,5960,5465,4956,4524,3775,2253,391,-1539,-1902,-1764,-1805,-1718,-1865,-2404,-3077],[10546,10428,10211,10222,10290,10313,10088,9903,9851,9661,9433,9066,8428,7934,7654,7365,6869,6269,5963,5630,5211,4856,4306,3379,1868,-57,-1598,-1959,-1959,-2103,-1909,-2044,-2695,-3439],[10824,10439,10184,10184,10293,10409,10367,10188,10065,9827,9429,9094,8712,8259,7883,7440,6738,5986,5597,5192,4759,4422,3988,3410,1897,-181,-1338,-1956,-2069,-2195,-1983,-2172,-2787,-3542],[10709,10456,10285,10115,10290,10569,10611,10455,10282,10104,9753,9349,8990,8557,8051,7475,6833,6040,5340,4924,4571,4293,3822,3335,1729,-423,-1410,-1595,-1391,-1507,-1585,-2047,-2627,-3380],[10326,10520,10412,10073,10182,10572,10701,10619,10428,10256,10072,9706,9290,8771,8059,7373,6797,5954,5116,4706,4399,4042,3787,2962,1198,-612,-1291,-1384,-1935,-2091,-2224,-2641,-3108,-3646],[10187,10445,10387,10162,10154,10357,10497,10490,10362,10232,10147,9918,9455,8961,8268,7414,6653,5791,5022,4522,4134,3822,3472,2641,866,-612,-1282,-1652,-2215,-2514,-2769,-3361,-3913,-4241],[10060,10369,10396,10342,10323,10271,10269,10273,10178,10030,10075,9998,9512,8890,8330,7462,6606,5750,4964,4369,3983,3738,3010,2607,1163,7,-770,-1465,-1720,-2449,-3078,-3714,-4240,-4626],[9937,10272,10387,10299,10232,10265,10300,10211,9962,9750,9738,9639,9167,8571,8016,7205,6520,5739,5031,4295,3637,3329,2502,1908,1465,835,-48,-610,-1334,-2295,-3239,-4045,-4501,-4870],[9845,10123,10317,10168,9980,10156,10346,10122,9640,9371,9236,9007,8585,8094,7562,6841,6217,5517,4973,4407,3742,3074,2540,1587,1131,867,401,79,-767,-2155,-3566,-4432,-4912,-5393],[9605,9826,9998,9974,9841,9935,10078,9828,9359,9103,8919,8633,8266,7775,7057,6283,5507,5001,4633,4243,3797,3073,2775,1900,1221,760,563,505,-231,-1858,-3628,-4625,-5199,-5824],[9332,9421,9442,9510,9481,9524,9595,9414,9082,8798,8535,8195,7834,7313,6529,5802,5116,4692,4252,3871,3657,3361,2727,1898,1285,665,446,344,-21,-1510,-3436,-4632,-5327,-6060],[9088,9169,9271,9204,9079,9140,9191,9045,8762,8458,8168,7653,6824,6404,6156,5582,4935,4319,3808,3466,3311,2940,2790,2218,1380,555,323,581,-265,-1796,-3378,-4543,-5374,-6164]];
export const sea=-6,deck=-4.5;
export function atlas(x:number,n:number){
 const a=Math.max(0,Math.min(32.99999,(x+800)/50)),b=Math.max(0,Math.min(17.99999,(-n-300)/50));
 const i=Math.floor(a),j=Math.floor(b),u=a-i,v=b-j,l=rows[j],r=rows[j+1];
 return (u+v<=1?l[i]*(1-u-v)+l[i+1]*u+r[i]*v:r[i+1]*(u+v-1)+l[i+1]*(1-v)+r[i]*(1-u))/100;
}
const smooth=(k:number)=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
export function quay(n:number){return deck*smooth((-n-430)/85)}
// Keep XL pads at their original datum. Feather the authored quay into the atlas beyond the rails.
export function coast(x:number,n:number){
 const mix=smooth((-n-471)/30)*smooth(Math.max(Math.abs(x-500)-34,-n-549)/12);
 return quay(n)*(1-mix)+(sea+atlas(x,n)*.38)*mix;
}
// Game grading only. The reference road runs from the lot toward the quay.
// Turn south on a 16 m radius instead of asking a truck to pivot at the driveway.
import survey from "./chester-road.json";
import {bench} from "./chester-path";
import {inBend,tieIn} from "./chester-grade";
import {reach,height,shore,shoreHint} from "./far-shore";
// Loop hall spans E433–489, N−455…−431. Round its southern face.
export const chesterRoad=Array.from({length:13},(_,i)=>{
 const a=i*Math.PI/24,n=-448-14*Math.sin(a);
 return [486+14*Math.cos(a),n,quay(n)];
});
chesterRoad.push([476,-462,-1.16],[468,-462.5,-.92],[463,-464,-.76],...survey.slice(0,-23).reverse());
for(let i=1;i<=12;i++){
 const a=i*Math.PI/24;
 chesterRoad.push([140-16*Math.sin(a),-551+16*Math.cos(a),17.98-.38*i/12]);
}
chesterRoad.push([124,-557,17.4],[124,-584,17.4]);
// Leave interpolation margin below the 8% design target on the climbing run.
for(let i=16;i<chesterRoad.length;i++){
 const [x,y,z]=chesterRoad[i-1],p=chesterRoad[i];
 p[2]=Math.min(p[2],z+.076*Math.hypot(x-p[0],y-p[1]));
}
export const lot=[140,-590,17.4] as const;
const offsets=new Map<number,number[]>();
for(let i=1;i<chesterRoad.length;i++){
 const a=chesterRoad[i-1],b=chesterRoad[i];
 for(let x=Math.floor((Math.min(a[0],b[0])-12)/16);x<=Math.floor((Math.max(a[0],b[0])+12)/16);x++){
  if(!offsets.has(x))offsets.set(x,[]);
  offsets.get(x)!.push(i);
 }
}
function nearest(x:number,n:number,segments:readonly number[]){
 let best=Infinity,z=0;
 for(const i of segments){
  const [a,b,c]=chesterRoad[i-1],[e,f,h]=chesterRoad[i],u=e-a,v=f-b;
  const t=Math.max(0,Math.min(1,((x-a)*u+(n-b)*v)/(u*u+v*v)));
  const d=(x-a-t*u)**2+(n-b-t*v)**2;
  if(d<best){best=d;z=c+t*(h-c)}
 }
 return {distance:Math.sqrt(best),z};
}
// Scenery seeds use the original hill before the walk and turn were graded.
function original(x:number,n:number,walk=true){
 const {distance,z}=nearest(x,n,n< -430&&n> -600?offsets.get(Math.floor(x/16))??[]:[]);
 const pad=Math.max(Math.abs(x-lot[0])-30,Math.abs(n-lot[1])-33);
 const raw=coast(x,n),hill=raw+(lot[2]-raw)*smooth(1-pad/10),base=walk?bench(x,n,hill):hill;
 // Leave the coast road on its own slope. Level the hill road only once a truck has straightened out.
 const blend=smooth((11-distance)/6)*smooth((490-x)/20);
 return {height:base+(z-base)*blend,distance,pad};
}
// The fit also needs projected grades beyond the 12 m spatial index.
const segments=chesterRoad.map((_,i)=>i).filter(i=>i>0&&Math.max(chesterRoad[i-1][0],chesterRoad[i][0])>=390);
let bend:ReturnType<typeof tieIn>|undefined;
export function lowerBend(){
 return bend??=tieIn(original,coast,(x,n)=>nearest(x,n,segments).z);
}
export function grade(x:number,n:number,walk=true){
 const g=original(x,n,walk);
 if(walk&&inBend(x,n))g.height=lowerBend().floor(x,n);
 return g;
}
// Same 2 m triangles as mountInlet, split SW to NE. Keep quay and dredging independent.
export function hillHeight(x:number,n:number,walk=true){
 // Past the ferry's far end the land has its own shape.
 if(n< -700&&shore.open)return height(x,n);
 if(n>=-430||x<60||x>=494||n< -700||(x>=466&&n< -478))return quay(n);
 if(walk&&inBend(x,n))return lowerBend().floor(x,n);
 const a=2*Math.floor(x/2),b=2*Math.ceil(n/2),u=(x-a)/2,v=(b-n)/2;
 const at=(i:number,j:number)=>grade(a+i,b-j,walk).height;
 return u+v<=1?at(0,0)*(1-u-v)+at(2,0)*u+at(0,2)*v:
  at(2,2)*(u+v-1)+at(2,0)*(1-v)+at(0,2)*(1-u);
}
export const rails=[
 // The west rail stops 4 m short of the corner. That gap is the gate to the walking path.
 [-650,-471,440,-470],[534,-471,650,-470],
 [465,-545,466,-470],[534,-550,535,-470],[466,-550,534,-549]
];
export const road=[[73,10],[145,10],[145,-90],[345,-90],[345,-245]];
for(let j=1;j<=48;j++){
 const t=j/48;road.push([345+155*t*t*(3-2*t),-245-150*t]);
}
road.push([500,-420],[500,-529]);
export function inside(x:number,n:number,r:number){
 // It is the same land as the hill. Nothing joins them, so the ferry is the only way over.
 if(n< -700)return reach(x,n,r);
 if(x>465-r&&x<466+r&&n>=-549+r&&n<=-545-r)return true;
 if(x>=60+r&&x<=465-r&&n>=-700+r&&n< -470+r){
  if(n> -471-r&&x<440+r)return false;
  return hillHeight(x,n)>sea+.05;
 }
 return Math.abs(x)<=650-r&&n<=470-r&&(n>=-470+r||(x>=466+r&&x<=534-r&&n>=-549+r));
}
// h is the truck's heading in radians. With it the hint names what is ahead. Without it, it is the old hint.
// home is a truck that has been out and is on its way back: near the station, only one that faces east is leaving again.
export function coastHint(x:number,n:number,h?:number,home=false){
 if(n< -700)return shoreHint(x,n,h);
 const turn=Math.round(Math.hypot(497-x,-448-n)),up=h===undefined?0:Math.sin(h),out=h===undefined?0:Math.cos(h);
 const north=up>.3,west=!north&&up>=-.3&&out<0,east=!north&&up>=-.3&&out>0;
 if(n< -470&&x<465||h!==undefined&&n< -455&&x<486){
  if(Math.abs(x-140)<=30&&Math.abs(n+590)<=33)return "519 Chester · South hill";
  if(out>.3)return "Coast road in "+turn+" m · Left to Station 9 · Right to the ferry";
  return "Chester hill · "+Math.round(Math.hypot(x-140,n+590))+" m to the lot";
 }
 // Loop hall hides the amber road until the last few metres, so name it 150 m out.
 if(h!==undefined&&x>420&&n< -315&&n>=-505){
  if(east&&n< -440&&n>=-470)return "Left to Station 9 · Right to the ferry";
  if(west&&n< -440&&n>=-470)return "519 Chester · Straight on, up the hill";
  if(north)return n< -440?"519 Chester · Left at the sign · Station 9 straight on":"Blue north to Station 9";
  if(n< -466)return "Straight on to the ferry · For 519 Chester, turn round on the quay";
  return "519 Chester · Right at the sign"+(n< -444?"":" in "+turn+" m · Ferry straight on");
 }
 if(x>440&&x<520&&n< -420&&n>=-470)return "West to 519 Chester · South to the ferry";
 if(x>=137&&x<=155&&n>=-52&&n<=15)return north?"":"Chester Inlet  ·  Follow blue south";
 // The first move is back, off the apron, so the band reaches 15 m behind the starting place.
 if(x>=60&&x<145&&n>=(h===undefined?3:-12)&&n<=15)return west||home&&!east?"":"Chester Inlet  ·  Follow blue east, then turn right";
 if(n< -505&&x>465&&x<535)return "Chester Inlet  ·  Stop and press E to explore";
 if(north&&x>308&&n< -75)return "Blue north to Station 9";
 if(n< -315&&x>305)return "Chester Inlet  ·  "+Math.round(Math.hypot(500-x,529+n))+" m  ·  South quay";
 if(x>308&&n< -75)return west?"":"Chester Inlet  ·  Follow the blue markers south";
 if(n< -52&&x>105&&x<308)return west||north?"":"Chester Inlet  ·  East to the coastal road";
 return "";
}
