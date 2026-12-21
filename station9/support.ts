export type TerrainHeight = (east: number, north: number) => number | null;
export type BodySupport = { z: number; pitch: number; roll: number; residual: number; supported: boolean };

/** Least-squares contact plane in the vehicle frame, including tandem axles. */
export function support(height:TerrainHeight,x:number,y:number,heading:number,points:readonly import("./tracks").Contact[]):BodySupport{
 const c=Math.cos(heading),s=Math.sin(heading);
 let a=0,b=0,z=0;
 const samples=points.map(([f,l])=>{
  const h=height(x+c*f-s*l,y+s*f+c*l)??NaN;
  a+=f;b+=l;z+=h;return {f,l,h};
 });
 a/=points.length;b/=points.length;z/=points.length;
 let ff=0,ll=0,fl=0,fz=0,lz=0;
 for(const {f,l,h} of samples){
  ff+=(f-a)**2;ll+=(l-b)**2;fl+=(f-a)*(l-b);fz+=(f-a)*(h-z);lz+=(l-b)*(h-z);
 }
 const det=ff*ll-fl*fl;
 if(!Number.isFinite(z)||!(det>1e-10))return {z:height(x,y)??0,pitch:0,roll:0,residual:Infinity,supported:false};
 const along=(fz*ll-lz*fl)/det,cross=(lz*ff-fz*fl)/det;
 const base=z-a*along-b*cross;
 const residual=Math.max(...samples.map(({f,l,h})=>Math.abs(h-(base+f*along+l*cross))));
 return {z:base,pitch:Math.atan(along),roll:Math.atan(cross),residual,supported:true};
}
