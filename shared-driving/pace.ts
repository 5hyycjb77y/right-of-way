import type {Mode,Pace,PaceFor} from "./contract";
// Build-time experiment only. No profile selection or shared mutable state during a match.
declare const ROW_PACE: "legacy"|"quick"|"sprint";
export const profile=typeof ROW_PACE==="undefined"?"quick":ROW_PACE;
const preset=(speedScale:number,accelScale:number):Pace=>Object.freeze({speedScale,accelScale,brakeScale:speedScale**2});
const profiles=Object.freeze({legacy:preset(1,1),quick:preset(1.12,1.22),sprint:preset(1.2,1.35)});
export const paceFor:PaceFor=(_mode,which)=>profiles[which];
export const vehiclePace=(mode:Mode)=>paceFor(mode,profile);
// One fixed-tick calibration for every vehicle driver, including automated seats.
export const handling=Object.freeze({
 ...vehiclePace("free"), reverse:.45, brake:1.8, rackStep:2.1, speedFalloff:.45, lockMargin:1
});
// Unrelated Spine game types and historic trials retain their original calibration.
export const originalHandling=Object.freeze({
 ...profiles.legacy, reverse:.45, brake:1.8, rackStep:2.1, speedFalloff:.45, lockMargin:1
});
