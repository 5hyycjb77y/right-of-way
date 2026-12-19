export type XLCue="freight-stop"|"bridge-beat"|"gate-lead"|"xl-flag";
export type Cue=XLCue|"carnage"|"collapse"|"photo-finish"|"late-pass"|"certified-squeeze"|"certified-block"|"boxed-tagout"|"rolling-knockout"|"foam"|"comeback"|"crew-group";
export type Unit="props"|"s"|"mm"|"m"|"place"|"crews";
const names:Readonly<Record<string,string>>=Object.freeze({flatbed:"Flatbed",tender:"Crash tender",broom:"Broom",
 loader:"Wheel loader",reach:"Reach stacker",telehandler:"Telehandler",mixer:"Mixer",walker:"Walking crew",chair:"Wheelchair crew"});
export function caption(cue:Cue,rig:string,n:number):string{
 const name=Object.hasOwn(names,rig.toLowerCase())?names[rig.toLowerCase()]!:"Crew";
 switch(cue){
  case "freight-stop":return `Crew ${rig} stops within ${n} mm of the freight stop line.`;
  case "bridge-beat":return n===0?`Crew ${rig} clears the bridge just as it closes.`:
   `Crew ${rig} clears the bridge about ${n} s before it closes.`;
  case "gate-lead":return `Crew ${rig} takes the lead within ${n} m of the gate.`;
  case "xl-flag":return `Crew ${rig} wins Seven Yards in ${n} s.`;
  case "carnage":return `${name} scatters ${n} ${n===1?"prop":"props"} in one hit.`;
  case "collapse":return `${name} brings it down at ${n} s.`;
  case "photo-finish":return n===0?"The two leaders have the same recorded time.":`${name} wins by ${n} s on the race clock.`;
  case "late-pass":return `${name} takes the lead with at most ${n} m left (replay sample).`;
  case "certified-squeeze":return `${name} clears with at least ${n} mm to spare. Referee certified.`;
  case "certified-block":return n===0?`Referee certified a blocked path for ${name} at entry.`:
   `Referee certified a block ${n} mm into ${name}'s proposed sweep.`;
  case "boxed-tagout":return `Referee proved no exit within ${n} mm before the tag-out.`;
  case "rolling-knockout":return `Crew knocked out at ${n} s on the game clock.`;
  case "foam":return `${name} deploys foam at ${n} s on the game clock.`;
  case "comeback":return `${name} goes from last in a replay sample to P${n} at the flag.`;
  case "crew-group":return `${n} crews close together in a replay sample.`;
 }
}
