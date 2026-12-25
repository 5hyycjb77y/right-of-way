// The single-file build carries no scenery models, so the map keeps its boxes there.
export const hasScenery=(_name:string)=>false;
export const sceneryBytes=(name:string):Promise<Uint8Array>=>Promise.reject(Error("No scenery model: "+name));
