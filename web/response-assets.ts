import a0 from "../machines/art/ambulance.glb";
import a1 from "../machines/art/ambulance-lod1.glb";
import p0 from "../machines/art/pumper.glb";
import p1 from "../machines/art/pumper-lod1.glb";
import h0 from "../machines/art/hazmat.glb";
import h1 from "../machines/art/hazmat-lod1.glb";
import type {ResponseType} from "../machines/spec";

const assets:Record<ResponseType,[Uint8Array,Uint8Array]>={ambulance:[a0,a1],pumper:[p0,p1],hazmat:[h0,h1]};

export async function loadResponseGlb(type:ResponseType,lod:number):Promise<Uint8Array>{
 return assets[type][lod]!;
}
