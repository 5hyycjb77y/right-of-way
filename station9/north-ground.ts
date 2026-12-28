// The road, including its tie to the 90 mm arch plate, has one set of
// triangles. Coordinates in metres. Paint, water and gravel flecks bear no load.
import {creekEnabled,X} from "./creek-grade";
import {approaches,civilSurface,survey} from "./ditch-grade";

const roadCuts=[-34,-26,-18,-12,-8,-3.5,3.5,8,12,18,26,34];
const stations=[5,6,8,10,12,14,15];
function deck(){
 const points=[],faces=[];
 for(const dx of roadCuts)for(const y of stations){
  const i:number=points.length,r=Math.abs(dx),crown=.035+.012*(5-Math.abs(y-10))*Math.min(1,(34-r)/26);
  const elevation=.09+(crown-.09)*Math.max(0,Math.min(1,(r-3.5)/4.5));
  points.push({id:String(i),easting:X+dx,northing:y,elevation});
  if(dx!==roadCuts[0]&&y!==stations[0]){
   const a=i-stations.length-1,b=i-1,c=a+1;
   faces.push({a,b,c},{a:c,b,c:i});
  }
 }
 return civilSurface("north-carriageway",points,faces);
}
export const carriageway=deck();
const enabled=creekEnabled();
const banks=enabled?approaches(new URLSearchParams(location.search).get("weather")==="1").map(d=>({...d,floor:survey(d).floor})):[];
export function northFloor(x:number,y:number){
 if(!enabled||y< -1||y>21||Math.abs(x-X)>36)return;
 if(y>=5&&y<=15&&Math.abs(x-X)<=34)return carriageway.floor(x,y);
 // The west ring road carries its own asphalt over the closed upper end.
 if(x<=-140||Math.abs(x-X)<8)return;
 for(const d of banks)if(x>=d.west&&x<=d.east&&Math.abs(y-d.north)<=d.half)return d.floor(x,y);
}
