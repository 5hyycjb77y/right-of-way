// Royale + driven, seeds 384-447: every state hash, digested. Compare the digests across engines.
import {runTrace,Match} from "../royale/match";
import {drivenTrace,Driven} from "../royale/driven";
import {digest} from "../spine/history";
import {out} from "./xe-shell";
const t0=Date.now();
for(const [name,trace,M] of [["royale",runTrace,Match],["driven",drivenTrace,Driven]] as const){
 const traces:string[][]=[],winners:number[]=[];let n=0;
 for(let seed=384;seed<448;seed++){const t=(trace as any)(seed);traces.push(t);n+=t.length;const m=new (M as any)(seed,[],true);while(!m.finished)m.step();winners.push(m.winner)}
 out(name+" seeds 64 hashes "+n+" traces "+digest(traces).slice(0,16)+" winners "+digest(winners).slice(0,16));
}
out("royale+driven ms "+(Date.now()-t0));
