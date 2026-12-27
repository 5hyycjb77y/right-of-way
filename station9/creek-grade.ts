// East, north and elevation in metres. Drainage grid independent of vehicle suspension.
export const X=-114,boards=-230,mouth=-510;
export const roads=[420,245,150,10,-68,-150,-245,-420];
export const radius=(y:number)=>Math.abs(y)===420?6:5;
export const invert=(y:number)=>-1.6-(470-y)*.0038-(y<boards?1.1:0);
export function crown(y:number){
 for(const n of roads){
  const d=Math.abs(y-n)-radius(n);
  if(d<=0)return -.012*d;
  if(d<6)return -.035*(3-Math.abs(d-3));
 }
 return 0;
}
export function grade(x:number,y:number){
 const r=Math.abs(x-X),bank=crown(y);
 // Low tidal shelf on both banks. Keep a 1% fall to the channel.
 if(y<=-300&&y>=-390&&r<8){
  const h=r<=2?.01*r:r<=4?.02+(r-2)*1.04:r<=7.4?2.1+.01*(r-4):2.134+(r-7.4)/.6*(bank-invert(y)-2.134);
  return invert(y)+h;
 }
 // Under road cells the stream is in a pipe. The deck is a separate surface.
 return r>=8?bank+(r-8)*.0004:invert(y)+(bank-invert(y))*Math.max(0,r-2)/6+.01*Math.min(r,2,(8-r)/3);
}
export const reach=(y:number)=>(roads.findIndex(n=>n<=y)+9)%9;
export function catchments(){
 // D4 routing on 2 m cells. Outside the banks, crossfall is affine, so we
 // need just one path per northing. Edge samples have half weight.
 const a=Array(9).fill(0) as number[];
 for(let y=470;y>=-470;y-=2){
  let n=y;
  while(true){
   const k=[n+2,n-2].filter(t=>Math.abs(t)<=470&&crown(n)-crown(t)>.0008).sort((l,r)=>crown(l)-crown(r))[0];
   if(k===undefined)break;
   n=k;
  }
  const w=Math.abs(y)===470?1:2;
  a[reach(n)]+=1286*w;
  a[reach(y)]+=14*w;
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
