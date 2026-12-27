// East, north and elevation in metres. Drainage grid independent of vehicle suspension.
export const X=-114,boards=-230,mouth=-510;
export const roads=[420,245,150,10,-68,-150,-245,-420];
export const radius=(y:number)=>Math.abs(y)===420?6:5;
// A short lip every 32 m takes 8 cm of the fall. The remaining slope
// stays positive. Invert is the low-water datum, including under roads.
const phase=(y:number)=>y-32*Math.floor((y-9)/32)-9;
export function invert(y:number){
 const t=phase(y);
 return -1.6-(470-y)*.0038-(y<boards?1.1:0)+.08*(Math.min(1,t/2)-t/32);
}
export const defaultCreek=(q:URLSearchParams)=>!q.has("weather")&&!q.has("creek");
export function creekEnabled(){
 if(typeof location==="undefined")return false;
 const q=new URLSearchParams(location.search);
 return q.get("map")==="works-xl"&&q.get("mode")==="solo"&&q.get("shift")==="free"&&
  (defaultCreek(q)||q.get("weather")==="1"&&q.get("creek")==="1");
}
export function crown(y:number){
 for(const n of roads){
  const d=Math.abs(y-n)-radius(n);
  if(d<=0)return -.012*d;
  if(d<6)return -.035*(3-Math.abs(d-3));
 }
 return 0;
}
// Cross sections use offsets from X. Keep the low thread within the
// centre 2 m routing cell, and meet each portal straight on.
export function channel(y:number){
 let taper=1;
 for(const n of roads)taper=Math.min(taper,Math.max(0,(Math.abs(y-n)-radius(n))/6));
 const centre=taper*(.72*Math.sin((y-183)*.204)+.21*Math.sin(y*.39));
 const pool=(1+Math.cos((phase(y)-25)*Math.PI/16))*.5;
 const width=1.24+pool*.91+.14*Math.sin(y*.52);
 const scour=.18+.55*pool;
 return {centre,width,scour};
}
export function grade(x:number,y:number){
 const r=Math.abs(x-X),bank=crown(y);
 if(r<4){
  const {centre,width,scour}=channel(y),dx=x-X-centre,d=Math.abs(dx);
  if(d<=width)return invert(y)-scour*(1-(d/width)**2);
  // Exposed bars meet the original upper bank at both four-metre lines.
  const shoulder=y<=-300&&y>=-390?2.1:(bank-invert(y))/3+.04/3;
  return invert(y)+shoulder*(d-width)/(4-Math.sign(dx)*centre-width);
 }
 // Low tidal shelf on both banks. Keep a 1% fall to the channel.
 if(y<=-300&&y>=-390&&r<8){
  const h=r<=7.4?2.1+.01*(r-4):2.134+(r-7.4)/.6*(bank-invert(y)-2.134);
  return invert(y)+h;
 }
 // Under road cells the stream is in a pipe. The deck is a separate surface.
 return r>=8?bank+(r-8)*.0004:invert(y)+(bank-invert(y))*(r-2)/6+.01*(8-r)/3;
}
export const reach=(y:number)=>(roads.findIndex(n=>n<=y)+9)%9;
export function catchments(){
 // D4 routing on 2 m cells. Outside the banks, crossfall is affine, so we
 // need just one path per northing. Edge samples have half weight.
 const a=Array(9).fill(0) as number[];
 function drain(x:number,y:number):number{
  if(x===X)return reach(y);
  const u=x+2*Math.sign(X-x);
  let v=y,best=grade(u,y);
  for(const n of [y+2,y-2])if(Math.abs(n)<=470&&grade(x,n)<best){v=n;best=grade(x,n)}
  if(best>=grade(x,y))throw Error("Closed creek cell "+x+","+y);
  return drain(v===y?u:x,v);
 }
 for(let y=470;y>=-470;y-=2){
  let n=y;
  while(true){
   const k=[n+2,n-2].filter(t=>Math.abs(t)<=470&&crown(n)-crown(t)>.0008).sort((l,r)=>crown(l)-crown(r))[0];
   if(k===undefined)break;
   n=k;
  }
  const w=Math.abs(y)===470?1:2;
  // Collapse only the two affine outer aprons. Route both shoulders
  // and each interior cell over the same changing bed as the renderer.
  for(const s of [-1,1]){
   a[drain(X+s*8,n)]+=(650-s*X-9)*w;
   for(let r=2;r<=8;r+=2)a[drain(X+s*r,y)]+=2*w;
  }
  a[reach(y)]+=2*w;
 }
 return a;
}

// Both approaches turn north onto the banks. Coordinates are deck centre,
// half width and approach centreline offset. Sections go downhill.
export const bridge={north:181,half:1.7,offset:14,rise:1.8};
export const spans=[0,1,2].flatMap(i=>{
 const y=bridge.north+bridge.half+i*9.3,z=(3-i)*.6;
 return [{y,z,length:7.5,drop:.6},{y:y+7.5,z:(2-i)*.6,length:1.8,drop:0}];
});
export function bridgeFloor(x:number,y:number){
 const d=Math.abs(x-X),{north,half,offset,rise}=bridge;
 if(Math.abs(y-north)<=half&&d<=offset+half)return rise;
 if(Math.abs(d-offset)<=half)for(const s of spans){
  if(y>=s.y&&y<=s.y+s.length+1e-9)return s.z-s.drop*(y-s.y)/s.length;
 }
 return undefined;
}
// Horizontal deck edges, outer corners and both sides of each ramp.
export function edges(){
 const {north:y,half:h,offset:d,rise:z}=bridge;
 const rails=[{x:X,y:y-h,w:2*(d+h),d:.1,z,drop:0},{x:X,y:y+h,w:2*(d-h),d:.1,z,drop:0}];
 for(const a of [-1,1]){
  rails.push({x:X+a*(d+h),y,w:.1,d:2*h,z,drop:0});
  for(const side of [-1,1])for(const s of spans)
   rails.push({x:X+a*(d+h*side),y:s.y+s.length/2,w:.1,d:s.length,z:s.z-s.drop/2,drop:s.drop});
 }
 return rails;
}
