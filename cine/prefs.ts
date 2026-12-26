const key="row.cine.v1";
export function readCinePrefs(){
 try{const p=JSON.parse(localStorage.getItem(key)??"{}");return {seen:p.seen===true,disabled:p.disabled===true,flight:p.flight===true}}
 catch{return {seen:false,disabled:false,flight:false}}
}
function write(p:Partial<ReturnType<typeof readCinePrefs>>){
 try{localStorage.setItem(key,JSON.stringify({...readCinePrefs(),...p}))}catch{}
}
export const markCineSeen=()=>write({seen:true});
/** The XL Map's opening film has played once here. After that it only fills the wait. */
export const markFlightSeen=()=>write({flight:true});
export const setCineDisabled=(disabled:boolean)=>write({disabled});
export function shouldPlayIntro(q:URLSearchParams,access:{reduceMotion?:boolean}){
 const force=q.get("cine")==="1";
 const reason=q.has("room")?"room":q.get("intro")==="0"?"off":
  q.has("test")&&!force?"test":!force&&readCinePrefs().disabled?"disabled":"";
 return {play:!reason,reason,reducedMotion:!!(access.reduceMotion||globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches)};
}
