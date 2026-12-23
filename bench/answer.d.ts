/** One slide of the tray past the post, in mm of travel. Only a blocked slide has numbers. */
export type Inspection={offset:number;missing:boolean}&(
 {state:"blocked";start:number;end:number;witness:number;penetration:number}|
 {state:"clear"|"not-proven";start:null;end:null;witness:null;penetration:null});
/** Whole millimetres from -40 to 0. Anything else throws. */
export function inspect(offset:number,missing?:boolean):Inspection;
