import type {ResponseType} from "../machines/spec";
import {fetchAssetBytes} from "./assets";

export function loadResponseGlb(type:ResponseType,lod:number):Promise<Uint8Array>{
 return fetchAssetBytes(`art/${type}${lod?"-lod1":""}.glb`);
}
