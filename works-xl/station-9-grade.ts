// Opt-in Works XL terrain. Coordinates are east, north, up in metres.
// Derived from the C44 proposed surface. See STATION-9-GRADING.md for credits,
// the slab mask, changes to the road tie and limits of the study.
import xl from "./works-xl.json";

export type XYZ = [number, number, number];
export type Face = [number, number, number];
export const station9 = {
  name: "WorksXLStation9",
  road: "lane-north-bridge",
  bays: [63.253, 68.124, 73, 77.877, 82.749],
  doorY: 46.323,
  slabY: 45.7255,
  lowY: 28.171,
  edgeY: 15,
  southY: 5,
  west: 21,
  east: 128,
  north: 88,
} as const;

// Spot elevations in mm. Within the apron, retain C44 samples to the nearest
// mm. Cap the foundation at floor level. Regrade the side yards and back
// verge, closing on the existing XL datum along all four outside edges.
const {west,east,north,edgeY,southY,slabY,lowY} = station9;
const eastings = [west,37,52.7825,60.7073,63.253,68.124,73,74.677,77.877,82.749,85.2955,90.782,105,116,east];
const rows: [number, number[]][] = [
  [edgeY,   eastings.map(()=>0)],
  [lowY,    [0,-160,-226,-274,-288,-341,-416,-442,-418,-381,-362,-385,-398,-290,0]],
  [30,      [0,-155,-211,-257,-285,-340,-390,-393,-388,-358,-339,-354,-390,-290,0]],
  [34,      [0,-150,-177,-193,-222,-275,-282,-284,-289,-278,-270,-275,-365,-280,0]],
  [38,      [0,-150,-123,-131,-158,-167,-174,-176,-181,-182,-175,-144,-350,-280,0]],
  [40.07,   [0,-150, -76, -99,-104,-111,-118,-120,-125,-132,-125, -92,-350,-280,0]],
  [43.1855, [0,-150,   0,   0, -53, -53, -53, -53, -53, -53,   0,   0,-350,-280,0]],
  [slabY,   [0,-155,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,-350,-280,0]],
  [56,      [0,-142,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,-360,-280,0]],
  [71.7351, [0,-240,   0,   0,   0,   0,   0,   0,   0,   0,   0,   0,-296,-270,0]],
  [80,      [0,-200,-177,-201,-205,-221,-230,-228,-220,-210,-200,-195,-240,-210,0]],
  [north,   eastings.map(()=>0)],
];

// Shape-preserving cubic at design time only. Harmonic tangents on each
// monotone run, horizontal at turns and flat joins. No overshoot in a sag.
function profile(knots: number[], values: number[]) {
  const slopes = knots.slice(1).map((v,i)=>(values[i+1]-values[i])/(v-knots[i]));
  const tangent = knots.map((_,i)=>{
    const a=slopes[i-1], b=slopes[i];
    return a*b>0 ? 2*a*b/(a+b) : 0;
  });
  return (at:number)=>{
    const i=interval(knots,at), span=knots[i+1]-knots[i], t=(at-knots[i])/span;
    return values[i]+(values[i+1]-values[i])*t*t*(3-2*t)
      +span*t*(1-t)*((1-t)*tangent[i]-t*tangent[i+1]);
  };
}

function interval(axis:number[], value:number) {
  let lo=0, hi=axis.length-1;
  while(hi-lo>1) {
    const mid=(lo+hi)>>1;
    if(axis[mid]<=value) lo=mid; else hi=mid;
  }
  return lo;
}

function subdivide(axis:number[], spacing:(at:number)=>number) {
  const out=[axis[0]];
  for(let i=1;i<axis.length;i++){
    const a=axis[i-1], b=axis[i], count=Math.ceil((b-a)/spacing(a));
    for(let j=1;j<count;j++) out.push(+(a+(b-a)*j/count).toFixed(5));
    out.push(b);
  }
  return out;
}

export function station9Grade(){
  const road=xl.lanes.find(l=>l.id===station9.road);
  if(!road || road.gradePct!==0 || road.widthM!==edgeY-southY ||
      road.polylineM.length!==2 || road.polylineM.some(([,y])=>y!==(edgeY+southY)/2) ||
      road.polylineM[0][0]>15 || road.polylineM[1][0]<140)
    throw Error("Recheck Station 9 against the north road");

  const northings=rows.map(([y])=>y);
  const xs=subdivide(eastings, x=>x>=52 && x<91 ? 1.6 : 3);
  const ys=[southY, ...subdivide(northings, y=>y<slabY ? .85 : 2.5)];
  const across=rows.map(([,z])=>profile(eastings,z));
  const columns=xs.map(x=>profile(northings,across.map(f=>f(x))));
  const points:XYZ[]=[], faces:Face[]=[];
  const n=xs.length;
  for(const y of ys) for(let i=0;i<n;i++){
    const z=y<=edgeY ? 0 : columns[i](y)/1000;
    points.push([xs[i],y,+z.toFixed(6)]);
  }
  // SW-NE diagonal. The sampler below uses exactly the exported facets.
  function cell(a:number,b:number,c:number,d:number) {
    faces.push([a,b,d],[a,d,c]);
  }
  for(let j=0;j<ys.length-1;j++) for(let i=0;i<n-1;i++){
    const k=j*n+i;
    cell(k,k+1,k+n,k+n+1);
  }
  // Extend only the road for long front overhangs at the ends of the turns.
  // Stop short of the actual moving bridge and the eastern junction.
  const end=points.length;
  points.push([15,southY,0],[15,edgeY,0],[140,southY,0],[140,edgeY,0]);
  cell(end,0,end+1,n);
  cell(n-1,end+2,2*n-1,end+3);

  function heightM(x:number,y:number):number|null {
    if(!Number.isFinite(x)||!Number.isFinite(y)||y<southY||y>north) return null;
    if(x<west||x>east) return y<=edgeY && x>=15 && x<=140 ? 0 : null;
    const i=interval(xs,x), j=interval(ys,y), k=j*n+i;
    const u=(x-xs[i])/(xs[i+1]-xs[i]), v=(y-ys[j])/(ys[j+1]-ys[j]);
    const z=points[k][2], far=points[k+n+1][2];
    return (1-Math.max(u,v))*z + Math.min(u,v)*far
      + (u>=v ? (u-v)*points[k+1][2] : (v-u)*points[k+n][2]);
  }
  return {points,faces,heightM};
}

// LandXML uses northing first, with one-based point references.
export function station9LandXml(grade:ReturnType<typeof station9Grade>){
  const p=grade.points.map(([x,y,z],i)=>'<P id="'+(i+1)+'">'+y+' '+x+' '+z+'</P>');
  const f=grade.faces.map(([a,b,c])=>'<F>'+(a+1)+' '+(b+1)+' '+(c+1)+'</F>');
  return ['<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- Station 9 benchmark, MutinyBIM contributors, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).',
    'Modelled from City of Winnipeg tender 543-2022B. Drawings and specifications by the City of Winnipeg',
    'and the design team of record named on the tender documents. Modified from the original for Works XL.',
    'Translated and resampled apron, new slab pad, road tie and verge grades. Game study only. -->',
    '<LandXML version="1.2"><Units><Metric linearUnit="meter"/></Units><Surfaces>',
    '<Surface name="'+station9.name+'"><Definition surfType="TIN"><Pnts>',
    ...p,'</Pnts><Faces>',...f,'</Faces></Definition></Surface></Surfaces></LandXML>',''].join("\n");
}
