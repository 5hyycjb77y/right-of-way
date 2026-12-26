import {Key} from "./track";

// A physical key or pointer owns its press. Releasing one of two aliases
// must not clear the other. Only a normal release can leave a one-tick tap.
export class Presses<Source>{
 private held=new Map<Source,{bit:number;fresh:boolean}>();
 private taps=0;
 down(source:Source,bit:number){
  if(this.held.get(source)?.bit!==bit)this.held.set(source,{bit,fresh:true});
 }
 up(source:Source){
  const press=this.held.get(source);
  if(press?.fresh)this.taps|=press.bit;
  this.cancel(source);
 }
 cancel(source:Source){this.held.delete(source)}
 has(source:Source){return this.held.has(source)}
 active(bit:number){
  for(const press of this.held.values())if(press.bit===bit)return true;
  return false;
 }
 tap(bit:number){this.taps|=bit}
 sample(){
  let mask=this.taps;this.taps=0;
  for(const press of this.held.values()){mask|=press.bit;press.fresh=false}
  return mask;
 }
 clear(){this.held.clear();this.taps=0}
}

export const driveKey:Readonly<Record<string,number>>={
 KeyW:Key.Gas,KeyS:Key.Brake,KeyA:Key.Left,KeyD:Key.Right,
 ArrowUp:Key.Gas,ArrowDown:Key.Brake,ArrowLeft:Key.Left,ArrowRight:Key.Right,Space:Key.Fire
};
