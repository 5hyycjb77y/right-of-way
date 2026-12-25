// A session with its drive save, put together the way launchFree() does it.
import {session,type Step,type Store} from "../trip/session";
import {openDrive,key as DRIVE} from "../../station9/drive-save";
import {sha256Text} from "../../station9/flood-engine/hash.mjs";
export type {Step,Store};
export type Disk={getItem(k:string):string|null;setItem(k:string,v:string):void};
export function open(disk:Store=new Map(),storage?:()=>Disk,doors=false){
 const s=session(disk,storage,doors),seat={follow:0,fair:0},said:string[]=[],say=s.yard.say;
 s.yard.say=(text,ticks)=>{said.push(text);say(text,ticks)};
 const drive=openDrive({...s,seat} as any,storage??(()=>({getItem:k=>disk.get(k)??null,setItem:(k,v)=>{disk.set(k,v)}})));
 return {...s,drive,seat,said,
  step(gas=0,turn=0){drive.step();s.step(gas,turn)},
  /** pagehide: the dig, the water, then the drive. */
  leave(){s.leave();drive.flush()},
  /** Everything a drive can be told apart by. The log is a list of what was said, and nothing reads it back. */
  all(){
   const b=s.world.surface as any,t=s.job.tooth!;
   return JSON.parse(JSON.stringify({...s.state(),blocked:s.game.match.state.blocked,metres:s.game.units.map((u:any)=>u.metres),until:s.game.units.map((u:any)=>u.until),
    ferry:b.active?b.save():null,berth:b.active?{B:b.run.B,current:b.current}:null,dig:[s.job.excavating,s.job.onePress,s.job.cut,s.job.dumped,s.job.cast],crawler:[s.job.crawler!.x,s.job.crawler!.y,s.job.crawler!.heading,s.job.crawler!.travel],
    loader:t.loader.record(),rain:[t.shower.frame,[...t.shower.s.V]],apron:[...s.flood.s.V],contacts:s.contacts.save(),salvage:s.salvage.save(),row:s.row.save(),yard:s.yard.save()}));
  }};
}
export function run(s:ReturnType<typeof open>,tape:readonly Step[],from=0,to=Infinity,each?:(tick:number)=>void){
 let at=0;
 for(const [n,gas,turn,key] of tape){
  if(at>=to)break;
  if(key&&at>=from)for(const k of key)s.press(k);
  for(let i=0;i<n;i++,at++)if(at>=from&&at<to){s.step(gas,turn);each?.(at+1)}
 }
 return s;
}
/** Change something inside a drive save and seal it again, as if the game had written it that way. */
export function edit(disk:Store,change:(a:any)=>void){
 const save=JSON.parse(disk.get(DRIVE)!),a=JSON.parse(save.body);change(a);
 const body=JSON.stringify(a);disk.set(DRIVE,JSON.stringify({...save,sum:sha256Text(body),body}));return disk;
}
/** The truck a millimetre east of where it stood. The ferry keeps a copy of the truck, so both are moved. */
export const nudge=(disk:Store)=>edit(disk,a=>{
 a.units[0].c.pose.x+=1;if(!a.ferry)return;
 const f=JSON.parse(a.ferry),b=JSON.parse(f.body);b.truck.pose.x+=1;for(const t of b.me.anchors??[])t.k[1]+=1;const body=JSON.stringify(b);a.ferry=JSON.stringify({...f,sum:sha256Text(body),body});
});
