import shed from "./shed.json";

// Register another baked JSON here and select its id once for the whole
// build. Browser, room simulation, replay and film must use the same bake.
type Bake=typeof shed;
const catalog:Readonly<Record<string,Bake>>={shed};
export function building(id:string){
 if(!Object.hasOwn(catalog,id))throw Error("Unknown Quay 04 building: "+id);
 const b=catalog[id];
 if(b.count!==9||!b.pieces.length||b.pieces.length%b.count||!b.clips.length||b.frames<2||
  b.pieces.some((p,i)=>p.part!==i%b.count||p.bay!==Math.floor(i/b.count)))
  throw Error("Expected ordered nine-part shed bays");
 return b;
}
export const buildingId="shed",data=building(buildingId);
