// Only ids cross the wire. Text, keys and sound are properties of this client.
export const calls=["nice","go","wait","again","ooh","clean","gg","thumbs"] as const;
export const reactions=["cheer","gasp","applause"] as const;
export type Cue=typeof calls[number]|typeof reactions[number]|"horn";
export const captions:Record<Cue,string>={
 nice:"Nice drop!",go:"Go go go!",wait:"Wait for me",again:"Run it back?",
 ooh:"Ooh!",clean:"Clean!",gg:"Good game!",thumbs:"Thumbs up",
 cheer:"Cheer!",gasp:"Gasp!",applause:"Applause",horn:"Honk!"
};
export const hornDelay=3000;
export function allowed(id:unknown,watching:boolean):id is Cue{
 return typeof id==="string"&&(watching?reactions.some(r=>r===id):id==="horn"||calls.some(c=>c===id));
}

// Room member ids survive a role change. A replacement in the same seat has
// a different id and does not inherit a previous driver's mute.
export class CallMutes{
 all=false;
 private muted=new Set<number>();
 toggle(id:number){
  if(!this.muted.delete(id))this.muted.add(id);
 }
 has(id:number){return this.muted.has(id)}
 allows(id:number){return !this.all&&!this.has(id)}
}
