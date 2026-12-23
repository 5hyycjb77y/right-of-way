import {xlFile,xlUrl} from "./xl-files";
import type {Exhibit} from "./station9-src";

// Hosted: an exhibit is megabytes, so fetch it when somebody opens it.
export function exhibit(name:Exhibit,show:(html:string,ok:boolean)=>void){
 xlFile("station9/"+name+".html").then(bytes=>show(new TextDecoder().decode(bytes),true),
  ()=>show('<body style="background:#0b161f;color:#e2f4f6;font:18px/1.5 system-ui;padding:2em">This didn’t download. Go back to XL, check your connection and open it again.',false));
}
export const clay=()=>xlUrl("station9/clay.jpg");
