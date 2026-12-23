// Hosted build only. The menu never needs these addresses, so web/build-web.mjs writes them in here, in XL's own code.
import {fileBytes} from "./assets";
declare const XL_FILES:Record<string,string>;

export const xlUrl=(name:string)=>XL_FILES[name];
export async function xlFile(name:string){
 const response=await fetch(XL_FILES[name]);
 if(!response.ok)throw Error("Couldn't fetch "+name+" ("+response.status+")");
 return fileBytes(XL_FILES[name],response);
}
