// What Free drive needs before its screen opens. Kept out of the menu's first download.
// The web build swaps files by their "/web/" path, so these imports spell it out.
import {isResponseRig,isFreeRig,isYardRig,type FreeRig} from "../machines/free-fleet";
import {ensureWorksSite} from "../web/works-site-init";

/** The XL Map's opening film, unless the line is slow, metered or asks for less data. */
export async function xlOpening(still:boolean){
 const line=(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
 if(line?.saveData||/2g|3g/.test(line?.effectiveType??""))return;
 return (await import("../cine/xl-film")).xlFilm({still});
}
/** The two rigs picked, or on the solo XL Map every ride there is. */
export async function openFree(mode:string,picked:string[],query:URLSearchParams){
 if(!picked.every(isFreeRig))throw new Error("Choose two Free drive rigs");
 const choices=picked as FreeRig[],every=mode==="solo"&&query.get("map")==="works-xl"&&query.get("rides")!=="off";
 const types=every?(await import("../station9/rides")).wholeFleet(choices):choices,yard=types.filter(isYardRig);
 if(every)types.push("pickup");
 // Start the models needed by this session during the site load. The normal
 // reads share these promises and still report or retry any failed transfer.
 if(every&&!query.has("room")){
  void import("../web/family-src").then(({familyFile})=>Promise.all([0,1,2,3].map(familyFile))).catch(()=>{});
  void import("../web/response-assets").then(({loadResponseGlb})=>
   Promise.all(types.filter(isResponseRig).flatMap(t=>[0,1].map(i=>loadResponseGlb(t,i))))).catch(()=>{});
 }
 const [,{launchFree}]=await Promise.all([ensureWorksSite(),import("../render/free-screen"),
  yard.length?import("../web/yard-assets").then(({ensureYardRigs})=>ensureYardRigs(yard)):undefined]);
 return {types,launchFree};
}
