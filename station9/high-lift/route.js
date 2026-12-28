import {height} from '../headwaters';
import {roll} from '../hill-road';
export const ground=(e,n)=>n<470?roll(e,n):height(e,n);
export const width=6,spurStart=86,bay=100;
// Plan chainage in metres. The first 86 m overlap the existing road.
const line=[];
const add=(e,n,h)=>{
  const a=line.at(-1),s=a?a.s+Math.hypot(e-a.e,n-a.n):0;
  line.push({s,e,n,u:0,h});
};
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
function curve(a,b,t,ma,mb) {
  return a+(b-a)*t*t*(3-2*t)+t*(1-t)*((1-t)*ma-t*mb);
}
// The last 135 degrees of the turn are a continuous 21 m centreline radius.
const r=21,ce=-717,cn=1033.9-r,q=r/Math.SQRT2;
const knots=[
  [340,-598,0],[426,-598,0],[470,-598,0],[492,-598,0],
  [605,-646,0],[695,-615,0],[777,-622,-.075],[829,-639,-.32],
  [896,-680,-.33],[940,-685,-.17],[cn-q,ce-q,-1]
];
for(let j=1;j<knots.length;j++) {
  const [n0,e0,m0]=knots[j-1],[n1,e1,m1]=knots[j],d=n1-n0;
  const count=Math.ceil(d*2);
  for(let k=j===1?0:1;k<=count;k++){
    const t=k/count,e=curve(e0,e1,t,m0*d,m1*d);
    const de=6*t*(1-t)*(e1-e0)/d+(1-4*t+3*t*t)*m0+(3*t*t-2*t)*m1;
    add(e,n0+d*t,Math.atan2(1,de));
  }
}
for(let i=1;i<=120;i++) {
  const h=3*Math.PI/4*(1-i/120);
  add(ce-r*Math.sin(h),cn+r*Math.cos(h),h);
}
const tangent=line.at(-1).s;
for(let i=1;i<=40;i++)add(ce+18.7*i/40,1033.9,0);
export const length=line.at(-1).s;
export const widthAt=s=>width-2*smooth((s-(length-52))/33);
const northStation=n=>line.find(p=>p.n>=n-1e-7).s;
const levels=[
  [0,.026],[spurStart,.026],[130,.12],[northStation(550),.45],
  [northStation(605),.78],[northStation(675),2.21],[northStation(730),4.17],
  [northStation(778),6.32],[northStation(830),7.32],[northStation(879),8.10],
  [northStation(941),10.23],[northStation(970),12.29],[northStation(992),13.90],
  [tangent,16.485],[length,16.485]
];
const slopes=levels.slice(1).map(([s,u],i)=>(u-levels[i][1])/(s-levels[i][0]));
const grade=levels.map((_,i)=>slopes[i-1]*slopes[i]>0?2*slopes[i-1]*slopes[i]/(slopes[i-1]+slopes[i]):0);
for(const p of line){
  const i=levels.findIndex(([s],j)=>j>0&&s>=p.s);
  const [a,u]=levels[i-1],[b,v]=levels[i],d=b-a;
  p.u=curve(u,v,(p.s-a)/d,d*grade[i-1],d*grade[i]);
  Object.freeze(p);
}
export const samples=Object.freeze(line);
export function at(s) {
  if(!Number.isFinite(s))throw new TypeError("finite plan station required");
  s=Math.max(0,Math.min(length,s));
  let i=0,j=line.length-1;
  while(j-i>1){const k=(i+j)>>1;if(line[k].s<s)i=k;else j=k}
  const a=line[i],b=line[j],t=(s-a.s)/(b.s-a.s);
  const mix=k=>a[k]+t*(b[k]-a[k]);
  return {s,e:mix("e"),n:mix("n"),u:mix("u"),h:mix("h")};
}
