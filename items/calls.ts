import lines from "../voice-lines.json";
import type {Event} from "../prix/race";
import type {YardRadio} from "../sound";

export function caster(e:Event,names:string[]){
 if(e.kind!=="tag"||!e.beam||e.target===undefined)return "";
 const id=e.i%2?"caster.tag.laser.chump.01":"caster.tag.laser.engineer.01";
 const line=lines.lines.find(v=>v.id===id&&v.event==="tag.laser")!;
 return line.caption.replace("{by}",names[e.i]).replace("{victim}",names[e.target]);
}
export function itemSound(radio:YardRadio,e:Event,follow:number,names:string[],reel=false){
 if(e.i!==follow&&e.target!==follow)return;
 if(e.kind==="dot")radio.signal({kind:"alarm",label:"Survey lock",source:"Game rule"});
 if(e.kind==="tag"&&e.beam){
  radio.score.fire("tag.laser","game-rule");
  // The shipped caster packs are text. Use only a local device voice, if
  // installed. Captions and the recorded sting work without a speech service.
  if(!reel&&radio.enabled&&"speechSynthesis" in window&&!speechSynthesis.speaking){
   const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.startsWith("en"));
   if(voice){const cue=new SpeechSynthesisUtterance(caster(e,names));cue.voice=voice;cue.volume=.6;speechSynthesis.speak(cue)}
  }
 }
 if(e.kind==="reload")radio.signal({kind:"verdict",label:e.text,source:"Game rule",verdict:"clear"});
}
