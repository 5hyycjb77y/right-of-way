import type {Box,Machine} from "../works-xl/machine";

// staticXL renders build() and move(...,0) once. Match that frozen snapshot,
// never a future swept envelope. Retain authored ground solids as the base.
export function machineContacts(machines:readonly Machine[]){
 const extra:{id:string;x:number;y:number;bottom:number;top:number;width:number;depth:number;yaw:number}[]=[];
 for(const m of machines){
  function collect(source:string):Box{
   let index=0;
   return (x,y,z,w,d,h,_color,yaw=0,pitch=0)=>{
    const id=m.id+"/"+source+"/"+index++;
    const u=Math.abs(Math.cos(pitch)),v=Math.abs(Math.sin(pitch));
    const width=w*u+h*v,height=w*v+h*u;
    const top=z+height/2,bottom=z-height/2;
    // Exclude painted stripes, flush road decks and geometry outside the
    // driving volume. Tilted boxes and cylinders use conservative bounds.
    if(top<=.30||bottom>=9||width<=0||d<=0||height<=0)return;
    const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
    const dx=(width*c+d*s)/2,dy=(width*s+d*c)/2;
    if(m.solids?.some(([l,b,r,t])=>x-dx>=l&&x+dx<=r&&y-dy>=b&&y+dy<=t))return;
    extra.push({id,x,y,width,depth:d,bottom:Math.max(0,bottom),top,yaw});
   };
  }
  m.build?.(collect("fixed"));m.move?.(collect("parked"),0);
 }
 return extra;
}
export function blocksFoot(parts:ReturnType<typeof machineContacts>,x:number,y:number,r:number){
 return parts.some(b=>{
  if(b.bottom>=1.85)return false;
  const dx=x-b.x,dy=y-b.y;
  if(Math.abs(dx)+Math.abs(dy)>b.width+b.depth+2*r)return false;
  const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
  return Math.abs(dx*c+dy*s)<b.width/2+r&&Math.abs(dy*c-dx*s)<b.depth/2+r;
 });
}
