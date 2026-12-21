import lines from "../voice-lines.json";
import type {Event} from "../prix/race";
import type {YardRadio} from "../sound";
import type {Pack} from "../voice/director";
import {voice} from "../voice/runtime";

type Caption={id:string;event:string;caption:string;explicit?:boolean;clean?:{caption:string}};
/** HUD caption for a laser tag, in the listener's selected caster pack. The selected
 * persona is authoritative: the shooter's seat never picks it. When the voice player chose a
 * caster take for this very event, the HUD draws that line and variant (one take for HUD and
 * caster, no second director call). Otherwise, at once: the pack's first line. The offline
 * build has no voice provider and keeps the Engineer default. Names are always the HUD's. */
export function caster(e:Event,names:readonly string[],pack:Pack=voice?.pack??"engineer",clean=voice?.clean??true){
 if(e.kind!=="tag"||!e.beam||e.target===undefined)return "";
 const all=lines.lines as Caption[],take=voice?.take(e);
 const chosen=take&&all.find(v=>v.id===take.lineId&&v.event==="tag.laser");
 const line=chosen??all.find(v=>v.id==="caster.tag.laser."+pack+".01"&&v.event==="tag.laser")!;
 const copy=chosen?(take!.variant==="clean"?line.clean??line:line):line.explicit&&clean&&line.clean?line.clean:line;
 // One pass with a function: a name is inserted literally ("$&", "$$" or "{victim}" stay as typed).
 return copy.caption.replace(/\{(by|victim)\}/g,(_,slot:string)=>slot==="by"?names[e.i]!:names[e.target!]!);
}
/** Item stings for the followed crew. A laser tag fires the recorded sting only: the
 * spoken caster line comes from the voice player (voice/player.ts prix), once per tag,
 * in the selected pack and clean mode, or as a caption when no recording fits. Nothing
 * here asks the device to speak. */
export function itemSound(radio:YardRadio,e:Event,follow:number,_names:string[],_reel=false){
 if(e.i!==follow&&e.target!==follow)return;
 if(e.kind==="dot")radio.signal({kind:"alarm",label:"Survey lock",source:"Game rule"});
 if(e.kind==="tag"&&e.beam)radio.score.fire("tag.laser","game-rule");
 if(e.kind==="reload")radio.signal({kind:"verdict",label:e.text,source:"Game rule",verdict:"clear"});
}
