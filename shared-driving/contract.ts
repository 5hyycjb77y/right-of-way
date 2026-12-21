// Integration contract v1. Fixed 60 Hz, mm, seconds, degrees. Positive vehicle steer = left.
export type Mode = "free" | "gp" | "rolling";
export type Intent = Readonly<{throttle:number;steer:number;route:-1|0|1;reverseAllowed:boolean}>;
export type Motion = Readonly<{v:number;steer:number}>;
export type Rig = Readonly<{wheelbase:number;maxSteerDeg:number;maxSpeed:number;accel:number}>;
export type Pace = Readonly<{speedScale:number;accelScale:number;brakeScale:number}>;
export type Segment = {kind:"straight";length:number}|{kind:"arc";radius:number;side:"left"|"right";deg:number};
export type Proposal = Readonly<{next:Motion;segment:Segment}>;
export type Propose = (state:Motion, intent:Intent, rig:Rig, pace:Pace, options:Readonly<{yardBrake?:number;surfaceSpeed?:number;held?:boolean}>)=>Proposal;
export type PaceFor = (mode:Mode, profile:"legacy"|"quick"|"sprint")=>Pace;
