import type {LogEntry,Match} from "./contract";

/** One append point for mechanics and the sequencer. Array methods that take
 * slices return ordinary arrays, so a HUD copy cannot advance the referee. */
export function orderedLog(state: Match["state"]): LogEntry[] {
 state.eventOrdinal=0;
 class OrderedLog extends Array<LogEntry> {
  static get [Symbol.species](){return Array}
  override push(...entries:LogEntry[]){
   for(const entry of entries){
    const ordinal=state.eventOrdinal+1;
    if(entry.modeEvent && entry.modeEvent.seq!==ordinal)throw Error("Scoring receipt out of sequence");
    super.push({...entry,ordinal});
    state.eventOrdinal=ordinal;
   }
   return this.length;
  }
 }
 return new OrderedLog();
}
