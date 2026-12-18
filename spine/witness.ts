// Stabilize browser/Node diagnostics. Geometry verdicts still use the checker’s full precision.
const replayNumber=(x:number|undefined)=>x===undefined?x:Math.round(x*1e6)/1e6;
export const replayWitness=(w:any)=>w?{...w,...("lower" in w?{lower:replayNumber(w.lower)}:{}),...( "upper" in w?{upper:replayNumber(w.upper)}:{}),...("at" in w?{at:replayNumber(w.at)}:{}),...("from" in w&&typeof w.from==="number"?{from:replayNumber(w.from)}:{}),...("to" in w&&typeof w.to==="number"?{to:replayNumber(w.to)}:{})}:w;
