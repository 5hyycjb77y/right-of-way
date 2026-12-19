import {clipKey,type Cue,type Variant} from "./director";

export type Clip = {
  id:string; line:string; voice:string; variant:Variant; value:string|null;
  durationS:number; ticks:number; ogg:string; m4a:string;
};

// Recording order is fixed, even when a playlist skips or reorders tracks.
export const titles = [
  "Offshore Account of My Heart","Sensible Sedan","Forklift Certified","HOA VIOLATION",
  "Truck Stuck in a Firmware Update","BEEP BEEP I'M A BUS","Whose Yogurt Is This?",
  "Ticket Number G-482","Completely Normal Luggage","Luces de Emergencia (Hazard Lights)",
  "999 Ping","I Licked a 9-Volt",
];
export function measuredDurations(clips:readonly Clip[]) {
  const table:Record<string,number> = {};
  for (const c of clips) {
    const key = clipKey(c.line,c.variant);
    table[key] = Math.max(table[key] ?? 0,c.ticks);
  }
  return table;
}
export function clipId(line:string,variant:Variant,value:string|null) {
  return line + (variant==="clean"?".clean":"") + (value===null?"":"."+value);
}
export function cueId(cue:Cue) {
  const slot:Record<string,string> = {};
  for (const part of cue.clips) if (part.kind==="value") slot[part.slot]=part.value;
  const parts:string[]=[];
  if (slot.title) {
    const i=titles.indexOf(slot.title);
    if (i<0) return;
    parts.push("title"+String(i+1).padStart(2,"0"));
  }
  // The filename always names the tagger first, regardless of spoken word order.
  const side=slot.crew ?? slot.victim;
  if (side) {
    if (![side,...(slot.by?[slot.by]:[])].every(s=>s==="Teal"||s==="Amber")) return;
    parts.push((slot.by ? slot.by+"-"+side : side).toLowerCase());
  }
  if (slot.gate) parts.push("gate"+slot.gate);
  return clipId(cue.lineId,cue.variant,parts.join(".")||null);
}
