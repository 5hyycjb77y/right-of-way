// The first 150 m at Malahat: a causeway off the pier, a gentle climb ashore and a short level street that ends at a hall.
// One height for the drawing, the tyres and the shoes, and one table of what stands there. Metres east, north and up.
// All of it is made up. Nothing here is traced from a real street, survey, building or map.
import {coast} from "./inlet";
export const level=-1.9,pier=-4.82,joint=492,bridge=434;
const lane=-783.5,bend=18,cx=426,cn=-801.5,quarter=joint-cx+bend*Math.PI/2;
/** Metres along the road from the edge of the ferry's apron, and metres to the right of its middle. */
export function along(x:number,n:number){
 if(n<=cn)return {s:quarter+cn-n,o:cx-bend-x};
 if(x>=cx)return {s:joint-x,o:n-lane};
 return {s:joint-cx+bend*Math.atan2(cx-x,n-cn),o:Math.hypot(x-cx,n-cn)-bend};
}
/** The point back again. */
export function spot(s:number,o=0):[number,number]{
 if(s<=joint-cx)return [joint-s,lane+o];
 if(s>=quarter)return [cx-bend-o,cn-(s-quarter)];
 const a=(s-joint+cx)/bend;return [cx-(bend+o)*Math.sin(a),cn+(bend+o)*Math.cos(a)];
}
// Level on the pier, then three climbs of 4.6% with a level place after each. The third ends at the street.
export const profile=[[0,pier],[18,pier],[39,pier+.966],[43,pier+.966],[64,pier+1.932],[68,pier+1.932],[68+(level-pier-1.932)/.046,level]];
export function climb(s:number){
 for(let i=1;i<profile.length;i++){const [a,z]=profile[i-1],[b,h]=profile[i];if(s<b)return z+(h-z)*Math.max(0,s-a)/(b-a)}
 return level;
}
export const circle={x:408,n:-861,r:11.3,island:3.4};
export const bay={x:413.35,n:-827,w:4.1,d:18};
/** Half the paved width of the walking strip, as on the way up to 519 Chester, and its middle: beside the road, round the circle, to the door. */
export const half=.95;
export const strip:[number,number][]=[...Array.from({length:58},(_,i)=>spot(2*i,3.95)),[404.05,-845],[404,-847],...ring(13,1.89,4.2),[405.4,-873.9],[408,-874.4],[408,-876]];
type Thing={id:string;kind:"shop"|"terrace"|"cottage"|"hall";x:number;n:number;w:number;d:number;h:number;door:"east"|"north"};
// What stands on the street. x and n are the middle, w runs east, d runs north, h is the ridge. Swap a better model in by its id.
export const places:Thing[]=[
 {id:"Corner shop",kind:"shop",x:397.5,n:-807.5,w:9,d:8,h:7.4,door:"east"},
 {id:"Terrace 1",kind:"terrace",x:397.8,n:-815,w:8.4,d:6,h:8.2,door:"east"},
 {id:"Terrace 2",kind:"terrace",x:397.8,n:-821,w:8.4,d:6,h:8.2,door:"east"},
 {id:"Terrace 3",kind:"terrace",x:397.8,n:-827,w:8.4,d:6,h:8.2,door:"east"},
 {id:"Cottage 1",kind:"cottage",x:395.6,n:-835.5,w:7.4,d:7.4,h:6.2,door:"east"},
 {id:"Cottage 2",kind:"cottage",x:394.6,n:-845.5,w:7.4,d:7.4,h:6.2,door:"east"},
 {id:"Cottage 3",kind:"cottage",x:388.4,n:-861,w:7.4,d:8.4,h:6.2,door:"east"},
 {id:"Hall (stand-in)",kind:"hall",x:408,n:-888,w:12,d:22,h:9,door:"north"},
];
type Post={id:string;x:number;n:number;r:number};
/** Small solid things. r is half their width. */
export const lamps:Post[]=[spot(4,5.65),spot(41,5.65),spot(66,6.4),[412.1,-806.5],[413.3,-841],[401.7,-876.4],[414.6,-876.4]].map(([x,n],i)=>({id:"Street lamp "+(i+1),x,n,r:.12}));
export const trees:Post[]=[[415.4,-809.2],[416.4,-844.6],[394.6,-853.4],[420.3,-873.8],[398,-876]].map(([x,n],i)=>({id:"Maple "+(i+1),x,n,r:.25}));
/** They keep trucks off the hall's front and let everyone else through. */
export const bollards:Post[]=ring(11.55,2.3,5.55,1.75).map(([x,n],i)=>({id:"Bollard "+(i+1),x,n,r:.09}));
export const bench={id:"Bench",x:416.9,n:-874.9,turn:0};
/** Rails, walls and fences: each a line of points and how thick it is. */
export const edges:{id:string;kind:"rail"|"wall"|"fence";line:[number,number][]}[]=[
 {id:"Causeway rail north",kind:"rail",line:[[492,-778.35],spot(58,5.15)]},
 {id:"Pier rail south",kind:"rail",line:[[492,-789.4],[474.1,-789.4],[474.1,-787.1],spot(58,-3.6)]},
 {id:"Shore wall",kind:"wall",line:[...[58,66,70,74,78,82,86,90,quarter].map(s=>spot(s,-3.6)),[411.6,-810.9],[415.7,-817.7],[415.7,-836.2],[411.7,-842.1],[414,-843.4],...ring(11.7,.93,-.7),[419.4,-870.5],[419.4,-877.2],[414.2,-877.2]]},
 {id:"Bank wall",kind:"wall",line:[58,66,70,74,78,82,86,90,quarter].map(s=>spot(s,5.6))},
 {id:"Garden fence",kind:"fence",line:[[402.2,-830.2],[402.2,-847.6],...ring(14.75,2.05,4.0),[401.8,-877.2]]},
];
function ring(r:number,from:number,to:number,gap=3):[number,number][]{
 const k=Math.ceil(Math.abs(to-from)*r/gap);
 return Array.from({length:k+1},(_,i)=>{const a=from+(to-from)*i/k;return [circle.x+r*Math.cos(a),circle.n+r*Math.sin(a)]});
}
/** The bay with an easy way in and out: how far outside it a point is. The two slopes are unit normals and offsets. */
export const mouth=[[.853,.522,-72.66],[.8257,-.5642,814.66]] as const;
const lay=(x:number,n:number)=>Math.max(408-x,x-bay.x-bay.w/2,...mouth.map(([a,b,c])=>a*x+b*n-c));
const rect=(x:number,n:number,w:number,e:number,s:number,t:number)=>Math.max(w-x,x-e,s-n,n-t);
/** How far outside the ground you may use a point is. Below zero is inside. */
export function out(x:number,n:number){
 const {s,o}=along(x,n);
 const r=Math.hypot(x-circle.x,n-circle.n);
 return Math.min(rect(x,n,474.4,494,-789.2,-778.55),rect(x,n,428,484,-786.9,-778.55),s>60&&n> -853?Math.abs(o-.95)-4.35:9,
  lay(x,n),r-circle.r,rect(x,n,404,413.5,-853,-843.5),x<408&&n<-846?Math.abs(r-12.8)-1.75:9,rect(x,n,401.5,419,-876.75,-870.5));
}
export type Solid={id:string;x:number;n:number;w:number;d:number;h:number;turn:number};
/** Everything a bumper or a shoulder can meet. */
export const solids:Solid[]=[
 ...places.map(p=>({...p,turn:0})),
 ...lamps.map(({id,x,n,r})=>({id,x,n,w:2*r,d:2*r,h:5,turn:0})),...trees.map(({id,x,n,r})=>({id,x,n,w:2*r,d:2*r,h:6,turn:0})),
 ...bollards.map(({id,x,n,r})=>({id,x,n,w:2*r,d:2*r,h:1,turn:0})),
 {id:bench.id,x:bench.x,n:bench.n,w:1.9,d:.6,h:.9,turn:bench.turn},
 ...edges.flatMap(({id,kind,line})=>line.slice(1).map(([x,n],i)=>{const [a,b]=line[i];
  return {id:id+" "+(i+1),x:(a+x)/2,n:(b+n)/2,w:Math.hypot(x-a,n-b),d:kind==="wall"?.36:.2,h:1,turn:Math.atan2(n-b,x-a)}})),
];
const island=circle.island+.2;
export const shore={open:false};
/** May someone r wide stand here? Wheels ask with r = 0. */
export function reach(x:number,n:number,r:number){
 if(!shore.open||x<370||x>494||n> -778||n< -898||out(x,n)>-r)return false;
 if(Math.hypot(x-circle.x,n-circle.n)<island+r)return false;
 return !solids.some(b=>{const u=x-b.x,v=n-b.n,c=Math.cos(b.turn),s=Math.sin(b.turn);return Math.abs(u*c+v*s)<b.w/2+r&&Math.abs(v*c-u*s)<b.d/2+r});
}
/** The few words a driver gets over here. h is the truck's heading in radians. */
export function shoreHint(x:number,n:number,h=0){
 if(Math.abs(x-bay.x)<bay.w/2+1.5&&Math.abs(n-bay.n)<bay.d/2+3)return "Stop here to get out";
 return Math.sin(h)>.5||x>415&&Math.cos(h)>.5?"The boat's waiting":"Malahat";
}
// The land itself, on the same 2 m triangles as the hill. Between its edges it replaces the wide 10 m rows drawn there.
export const land={west:370,east:440,north:-770,south:-910} as const;
const wide=(land.east-land.west)/2+1,deep=(land.north-land.south)/2+1;
const smooth=(k:number)=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
/** What the wide mesh draws at an even east. */
export function before(x:number,n:number){const a=10*Math.ceil(n/10),t=(a-n)/10;return coast(x,a)*(1-t)+coast(x,a-10)*t-.015}
function shape(x:number,n:number){
 const raw=before(x,n);if(x>=bridge+2||x<=land.west||x>=land.east||n>=land.north||n<=land.south)return raw;
 const z=climb(along(x,n).s),off=Math.min(out(x,n),...places.map(p=>rect(x,n,p.x-p.w/2,p.x+p.w/2,p.n-p.d/2,p.n+p.d/2)));
 return raw+(z-raw)*smooth(1-(off-3)/(1.5+1.5*Math.abs(z-raw)));
}
let made:Float64Array|undefined;
/** The heights at the corners, west to east and north to south. */
export function corners(){return made??=Float64Array.from({length:wide*deep},(_,k)=>shape(land.west+2*(k%wide),land.north-2*Math.floor(k/wide)))}
export const size=[wide,deep] as const;
export function height(x:number,n:number){
 if(x>=bridge&&n>-790&&n<-777)return climb(joint-x);
 // Nobody gets past the edges of the fine ground, but a camera may ask what lies there.
 if(x<=land.west||x>=land.east||n>=land.north||n<=land.south)return before(x,n);
 const g=corners(),i=Math.max(0,Math.min(wide-2,Math.floor((x-land.west)/2))),j=Math.max(0,Math.min(deep-2,Math.floor((land.north-n)/2)));
 const u=(x-land.west)/2-i,v=(land.north-n)/2-j,k=j*wide+i;
 return u+v<=1?g[k]*(1-u-v)+g[k+1]*u+g[k+wide]*v:g[k+wide+1]*(u+v-1)+g[k+1]*(1-v)+g[k+wide]*(1-u);
}
