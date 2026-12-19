// Local coordinates are Works metres. Yaw turns +X toward +Y, pitch tips +X upward.
export type Box=(x:number,y:number,z:number,w:number,d:number,h:number,color:number,yaw?:number,pitch?:number,shape?:"box"|"cylinder")=>void;
export type Rect=readonly [number,number,number,number]; // minX, minY, maxX, maxY
export type Phase="open"|"warning"|"closed";
export interface Machine {
 id:string; // Tnn (unique), or descriptive unique name for scenery
 area:Rect; // full swept working envelope, walker/chair presence holds the clock
 solids?:readonly Rect[]; // fixed ground obstacles. Keep clear of all racing lanes.
 barrier?:Rect; // road protected by clock, closed phase blocks entry
 phase?:(tick:number)=>Phase;
 build?:(box:Box)=>void; // static visual geometry
 move?:(box:Box,tick:number)=>void; // integer local clock, 60 Hz
}
