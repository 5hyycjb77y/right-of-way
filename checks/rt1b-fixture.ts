// Dedicated QA board for the RT1b browser/worker check. The production app
// never imports this fixture; the headless harness swaps it into one build.
import {newMatch as play} from "../spine/match";
import {machine,walker} from "../garage";
import {roster} from "../spine/bots";
import {partDefinition,type Command} from "../../../moves-answer/packages/bim-kernel/src/index";

export async function newMatch(...args:Parameters<typeof play>){
 const crews=args[1]??roster();
 for(const c of crews)c.human=true;
 const flatbed=crews[0]!,rival=crews[7]!;
 flatbed.def=machine("flatbed");flatbed.mast=0;
 flatbed.pose={x:0,y:-24000,z:0,h:180,level:"yard"};
 rival.def=walker;rival.mast=0;
 rival.pose={x:3500,y:-24000,z:0,h:0,level:"yard"};
 const match=await play(...([args[0]??5308,crews,args[2],args[3],args[4]] as Parameters<typeof play>));
 // A compact four-wall bay with 300 mm parked gaps around the flatbed.
 const walls:[number,number,number,number][]=[
  // The flatbed is parked at heading 180°, so its local front reach is on
  // the negative world-X side. Keep 300 mm clearances in that orientation.
  [-7140,-6640,-26000,-22000],[2500,3000,-26000,-22000],
  [-7140,3000,-26000,-25500],[-7140,3000,-22500,-22000],
 ];
 await match.apply(walls.map(([x0,x1,y0,y1],i):Command=>{
  const id="qa-rt1b-wall-"+i,w=x1-x0,d=y1-y0,h=3500;
  return {type:"place_part",partId:id,typeId:id+"-type",levelId:"yard",position:{x:(x0+x1)/2,y:(y0+y1)/2},mark:id,
   partType:partDefinition("CROSSDOCK",{typeName:id,category:"generic",typeParams:[],typeValues:{},instanceParams:[],connectors:[],
    geometry:[{kind:"box",center:[0,0,h/2],size:[w,d,h]}],symbol:[{kind:"rect",center:[0,0],size:[w,d]}],
    tagFields:["mark"],source:{kind:"builtin",libraryVersion:"crossdock-8"}})};
 }));
 return match;
}
