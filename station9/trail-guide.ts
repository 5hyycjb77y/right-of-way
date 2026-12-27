import {path,rests} from "./chester-path";

// Keep the signed path in survey order, then follow the east side of
// the lot and turn behind the chairs. Never shortcut across a switchback.
export const trail=[...path,[167,-564],[164,-567],[164,-606],[163.4,-608.5],[161.5,-610.4],[159,-611],[148,-611],[146,-612.2],[146,-614.2]];
const lengths=[0];
for(let i=1;i<trail.length;i++){
 const [x,y]=trail[i-1];
 lengths.push(lengths[i-1]+Math.hypot(trail[i][0]-x,trail[i][1]-y));
}
export const edge=(x:number,y:number)=>x>=60&&x<=465&&y>=-700&&y< -470&&
 (y< -691?"Map edge · head north":x<69?"Map edge · head east":"")||"";
export function onFoot(x:number,y:number,heading:number){
 let k=1,gap=Infinity,s=0;
 for(let i=1;i<trail.length;i++){
  const [a,b]=trail[i-1],dx=trail[i][0]-a,dy=trail[i][1]-b,l=lengths[i]-lengths[i-1];
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(l*l)));
  const d=Math.hypot(x-a-dx*t,y-b-dy*t);
  if(d<gap){gap=d;s=lengths[i-1]+l*t;k=i}
 }
 const entry=x>=466||y> -465;
 if(entry){s=0;k=0;gap=Math.hypot(x-trail[0][0],y-trail[0][1])}
 const rest=rests.findIndex(r=>r.i>k+.5),table=Math.hypot(x-144.4,y+614.2);
 while(k<trail.length-1&&lengths[k]<s+(gap>4?0:5))k++;
 const [a,b]=table<6?[144.4,-614.2]:trail[k];
 const arrow=["↑","↖","←","↙","↓","↘","→","↗"][(Math.round((Math.atan2(b-y,a-x)-heading)*4/Math.PI)%8+8)%8];
 if(table<6)return "Family table "+arrow+" · "+Math.ceil(table)+" m";
 const target=entry?"Quay sign":gap>4?"Join trail":rest>=0?"Rest "+(rest+1):"Family lantern";
 return target+" "+arrow+(gap>4?" "+Math.round(gap)+" m":"")+" · Trail "+Math.round(lengths.at(-1)!-s)+" m";
}
