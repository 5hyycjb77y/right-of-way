import {fitSpec,normalizeSpec,canonicalJson,specHash,SAMPLE_SPECS,type AvatarSpec} from "./avatar/spec";
import {walkBindingFor} from "./avatar/walk";
import measures from "./avatar/assets/crew-measures.json";
import type {CrewState} from "./spine/contract";
export type BodyMode="ranked"|"casual";
export type CrewLooks=Record<string,{spec:AvatarSpec;hash:string}>;
const outfits=new WeakMap<CrewState,AvatarSpec>();
export const fitted=(s:unknown)=>fitSpec(normalizeSpec(s),measures);
function forSeat(s:AvatarSpec,c:CrewState){
 const mobility=c.def.type==="chair"?{mode:"manual-wheelchair",frame:s.mobility.mode==="manual-wheelchair"?s.mobility.frame:"graphite"}:{mode:"walking"};
 return fitted({...s,mobility});
}
export function crewSpec(c:CrewState):AvatarSpec{
 const index=(c.team*4+Number(c.id.split("-").at(-1)||1)-1)||0;
 return outfits.get(c)??forSeat(SAMPLE_SPECS[index%SAMPLE_SPECS.length]!,c);
}
export function crewLooks(crews:CrewState[],personal:AvatarSpec,selected?:string):CrewLooks{
 return Object.fromEntries(crews.map((c,i)=>{
  const sample=SAMPLE_SPECS[i%SAMPLE_SPECS.length]!;
  const src=c.id===selected?personal:i<SAMPLE_SPECS.length?sample:normalizeSpec({...sample,nameTag:i===6?"SOL":"ASH",skin:i,patch:{...sample.patch,emblem:i===6?"bar":"wave"}});
  const spec=forSeat(src,c);
  return [c.id,{spec,hash:specHash(spec)}];
 }));
}
export function bindCrew(crews:CrewState[],mode?:BodyMode,looks?:CrewLooks){
 if(mode===undefined&&looks===undefined)return;
 if(!looks||!["casual","ranked"].includes(mode??"")||Object.keys(looks).length!==crews.length)throw Error("Missing crew appearance or match type.");
 for(const c of crews){
  const row=looks[c.id];
  if(!row||!row.spec)throw Error("The crew appearance does not match this roster.");
  const spec=forSeat(row.spec,c);
  if(canonicalJson({spec,hash:specHash(spec)})!==canonicalJson(row))throw Error("Crew fit or appearance hash differs for "+c.id);
  outfits.set(c,spec);
  const walking=c.def.type==="walker";
  if(!walking&&c.def.type!=="chair")continue;
  const {config}=walkBindingFor(spec,measures,{match:mode});
  const cab=Math.round(config.eyeHeightM*1000);
  if(walking){
   const r=Math.round(config.collisionRadiusM*1000),height=mode==="ranked"?1800:spec.body.statureMm;
   c.def={...c.def,cab,track:2*r,layers:[{id:"body",x:[-r,r],y:[-r,r],z:[0,height]}]};
  }else c.def={...c.def,cab};
 }
}

// A working note holds at most 200 characters on this pin. The in-page hub
// carries the fitted spec once, in indexed pieces, separately from movement.
export function lookNotes(look:CrewLooks[string]){
 const raw=canonicalJson(look.spec),size=148,total=Math.ceil(raw.length/size);
 return Array.from({length:total},(_,i)=>["rw-kit",look.hash,i,total,raw.slice(i*size,(i+1)*size)].join("|"));
}
export function receiveLooks(){
 const messages=new Map<string,string[]>(),verified=new Map<string,string>();
 function receive(id:string,note:string){
  const [tag,hash,index,count,part]=note.split("|");
  if(tag!=="rw-kit")return false;
  if(!/^rw1-[a-f0-9]{16}$/.test(hash)||!part||!Number.isInteger(+index)||!Number.isInteger(+count)||+count>12||+index<0||+index>=+count)throw Error("Unexpected crew presence");
  const key=id+"/"+hash,parts=messages.get(key)??Array<string>(+count).fill("");
  if(parts.length!==+count)throw Error("Crew presence size changed.");
  messages.set(key,parts);parts[+index]=part;
  if(parts.every(Boolean)){
   const raw=parts.join(""),spec=fitted(JSON.parse(raw));
   if(specHash(spec)!==hash||canonicalJson(spec)!==raw)throw Error("Crew presence confirmation failed");
   verified.set(id,hash);messages.delete(key);
  }
  return true;
 }
 return {receive,verified};
}
