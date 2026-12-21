// Shared interchange. Local XL metres, radians, ticks at 60 Hz.
export type RoofRunPose={tick:number;east:number;north:number;up:number;heading:number;pitch:number;roll:number;speedMps:number;phase:"approach"|"ramp"|"air"|"roof"|"fall"|"ground"|"held"};
export type RampWitness={tick:number;feature:string;stationM:number;east:number;north:number;up:number;measured:number|null;limit:number|null;units:string;reason:string;source:string};
export type RampSample={east:number;north:number;up:number;stationM:number};
export type RampSurvey={south:RampSample[];north:RampSample[];southFoot:RampSample[];northFoot:RampSample[]};
