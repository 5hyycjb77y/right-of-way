import {xlFile} from "./xl-files";

const names=["arthur","esme","aly","ethel"];
/** One person's model, in cast order. Hosted: fetched by the person it belongs to, so each comes down once. */
export const familyFile=(i:number)=>xlFile("family/"+names[i]+".glb");
export const heroFile=(name:string)=>xlFile("family/"+name+".glb");
