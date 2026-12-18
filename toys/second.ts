import {actuatorFixture} from "../../../moves-answer/packages/bim-lint/src/geometry/elastic-valves-fixtures";
import {proveValve} from "../../../moves-answer/packages/bim-lint/src/geometry/elastic-valves";
import {checkValveWitness} from "../../../moves-answer/packages/bim-lint/src/geometry/elastic-valves-witness";
export const second=["T07","T08","T09","T10","T11","T12"] as const;
export const notes=["C","D","E","G","A","High C"];
export function pressure(){
 const signal=actuatorFixture().signal[1];
 // One signal only so the worst-case row is unambiguously bound to our dial.
 const fixture=actuatorFixture({signal:[signal]});
 const a=proveValve(fixture),w=JSON.parse(JSON.stringify(a.witness)),reader=checkValveWitness(w);
 const band=a.witness.rows.find(r=>r.id==="stroke-for-signal")?.value;
 if(!reader.ok||reader.verdict!=="clear"||a.verdict!=="clear"||!Array.isArray(band)||
  band[0]<signal.s-signal.tol||band[1]>signal.s+signal.tol||
  !["stroke-reached","stroke-for-signal","return-home"].every(id=>a.witness.rows.some(r=>r.id===id&&r.status==="met")))return;
 return {signal,band,reader,w};
}
export const resources:Record<string,string[]>={
 T01:["forge-batch"],T02:["forge-batch"],T03:["east-ring"],T04:["bridge"],T05:["rail"],T06:["lift"],
 T07:["crane-rigs","crane-spur","lift"],T08:["crane-rigs","crossdock"],T09:["forge-batch"],T10:["crossdock"],T11:["channel-bench"],T12:[]
};
export const locks=(id:string)=>[...resources[id]].sort();
export const stationNames=["The Night Pick","The Wrong Way Through","Reach for the Hopper","Lip of the Dock","The Pressure Bell","Clock Off, Cams On"];
