// A gentler way up to 519 Chester, on foot or on wheels. It leaves the quay beside the ferry and ends level at the lot.
// Each point is east, north, height and how far the ground stays level to either side, in metres. They are about 2 m apart.
// grade() reads this, so the drawing and the support agree.
import survey from "./chester-path.json";
export const path=survey.line;
export const rests=survey.rests;
/** Half the paved width. Two can pass. */
export const half=.95;
const smooth=(k:number)=>{k=Math.max(0,Math.min(1,k));return k*k*(3-2*k)};
const cells=new Map<string,number[]>(),size=16,reach=20;
for(let i=1;i<path.length;i++){
 const [a,b]=path[i-1],[c,d]=path[i];
 for(let x=Math.floor((Math.min(a,c)-reach)/size);x<=Math.floor((Math.max(a,c)+reach)/size);x++)
  for(let n=Math.floor((Math.min(b,d)-reach)/size);n<=Math.floor((Math.max(b,d)+reach)/size);n++){
   const key=x+","+n;
   if(!cells.has(key))cells.set(key,[]);
   cells.get(key)!.push(i);
  }
}
/** Nearest point of the path, if it is near enough to matter. */
export function along(x:number,n:number){
 let best=Infinity,z=0,at=0,level=0;
 for(const i of cells.get(Math.floor(x/size)+","+Math.floor(n/size))??[]){
  const [a,b,c,l]=path[i-1],[e,f,h,r]=path[i],u=e-a,v=f-b;
  const t=Math.max(0,Math.min(1,((x-a)*u+(n-b)*v)/(u*u+v*v)));
  const d=(x-a-t*u)**2+(n-b-t*v)**2;
  if(d<best){best=d;z=c+t*(h-c);at=i-1+t;level=l+t*(r-l)}
 }
 return {distance:Math.sqrt(best),z,at,level};
}
/** Cut or fill the hillside for the path. The deeper the cut, the further its slope lies back. */
export function bench(x:number,n:number,ground:number){
 const {distance,z,level}=along(x,n);
 if(distance>=reach)return ground;
 const slope=Math.min(reach-level,3.5+3*Math.abs(ground-z));
 return ground+(z-ground)*smooth((level+slope-distance)/slope);
}
