/**
 * CROSSDOCK-8 planning lanes used by row-match `via` declarations.
 *
 * These centre lines are in millimetres in the same yard frame as world.ts.
 * They intentionally describe only the eight straight apron approaches that
 * the current model can check. A lane is planning data, not an extra road
 * solid; every submitted route is re-checked against the built model.
 */
export interface CrossdockLanePoint { readonly x:number; readonly y:number; readonly level:string }
export interface CrossdockLane {
  readonly id:string;
  readonly widthMm:number;
  readonly points:readonly [CrossdockLanePoint,CrossdockLanePoint];
  readonly basis:"game rule";
}

const west = (id:string,y:number):CrossdockLane => ({
  id,widthMm:6000,basis:"game rule",
  points:[{x:-34000,y,level:"yard"},{x:-33000,y,level:"yard"}],
});
const east = (id:string,y:number):CrossdockLane => ({
  id,widthMm:6000,basis:"game rule",
  points:[{x:34000,y,level:"yard"},{x:33000,y,level:"yard"}],
});

export const CROSSDOCK8_LANES:Readonly<Record<string,CrossdockLane>> = {
  "west-south-apron": west("west-south-apron",-20000),
  "west-mid-south-apron": west("west-mid-south-apron",-14000),
  "west-mid-north-apron": west("west-mid-north-apron",-8000),
  "west-north-apron": west("west-north-apron",-2000),
  "east-south-apron": east("east-south-apron",-20000),
  "east-mid-south-apron": east("east-mid-south-apron",-14000),
  "east-mid-north-apron": east("east-mid-north-apron",-8000),
  "east-north-apron": east("east-north-apron",-2000),
};
