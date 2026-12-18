/** W2 was authored in a compact shared frame. Translating an entire district
 * preserves all internal dimensions. The bridge and its banks remain fixed. */
import site from "./works-map.v3.json";

export function shiftM(zoneId:string):[number,number] {
  const delta=(site.translationsM as Record<string,number[]>)[zoneId];
  if(!delta || delta.length!==2 || !delta.every(Number.isFinite))throw new Error("Missing district transform "+zoneId);
  return [delta[0],delta[1]];
}
export function shiftMm(zoneId:string):[number,number] {
  const [x,y]=shiftM(zoneId);
  return [1000*x,1000*y];
}
