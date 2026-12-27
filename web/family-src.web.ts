import {xlFile} from "./xl-files";

const names=["arthur","esme","aly","ethel"];
/** One person's model, in cast order. Hosted: fetched by the person it belongs to, so each comes down once. */
const pending=new Map<number,Promise<Uint8Array>>();
export function familyFile(i:number){
 const got=pending.get(i);
 if(got)return got;
 const read=xlFile("family/"+names[i]+".glb");
 pending.set(i,read);read.catch(()=>pending.delete(i));
 return read;
}
export const heroFile=(name:string)=>xlFile("family/"+name+".glb");
