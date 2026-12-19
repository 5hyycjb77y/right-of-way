import type {YardRadio} from "../sound";
export function introAudio(radio:YardRadio){
 let angle=0,clear=false,lit=0;
 const start=()=>{if(radio.enabled){radio.wake();radio.score.play("cue.boot")}};
 start();
 return {start,post:()=>radio.introTone(1180,920,.022),update(next:number,certified:boolean,count:number){
  if(next>angle)radio.introTone(58,58,.065,.05);
  angle=next;
  if(!clear&&certified&&angle===88){
   clear=true;radio.signal({kind:"verdict",verdict:"clear",label:"Bay clear",source:"Works"});
  }
  if(count>lit){radio.introTone(140,58,.14);lit=count}
 },finish(skip:boolean){
  if(skip)radio.score.fadeIntro();
  else setTimeout(()=>radio.score.fadeIntro(),4000);
 }};
}
