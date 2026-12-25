import {xlFile,xlUrl} from "./xl-files";

export const hasScenery=(name:string)=>!!xlUrl(name);
export const sceneryBytes=(name:string)=>xlFile(name);
