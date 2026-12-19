import {sha256HexOf} from "../../../../moves-answer/packages/bim-kernel/src/authorship/canonical";
import {building,type BuildingId} from "./buildings";
import {catalogue,files} from "./buildings/data";
import type {Baked} from "./buildings/generate";
import type {Yard} from "./game";
import type {Quay} from "./rivals";

export const rotation=["shed","silo","deck","portal"] as const;
export type Site=typeof rotation[number];
export type Selection={id:BuildingId,physics:string};
export const title={shed:"Shed",silo:"Silos",deck:"Deck",portal:"Portal"};
export const roundSite=(round:number)=>rotation[(round-1)%rotation.length];
export const physics=(data:Baked)=>JSON.stringify({...data,clips:[]});
export function selection(id:Site){
 return id==="shed"?{}:{building:{id,physics:physics(catalogue[id]!)}};
}
// Lockstep and late joins construct the simulation synchronously. Only the
// selected plan carries support and collision data. Clips never enter a tape.
export function register(site:Selection){
 if(!site||Object.keys(site).length!==2||typeof site.id!=="string"||!Object.hasOwn(topology,site.id)||
  typeof site.physics!=="string"||site.physics.length>50000)throw Error("Invalid building selection");
 const {id,physics:body}=site,file=files[id],local=catalogue[id];
 if(file?sha256HexOf(body)!==file.physics:!local||physics(local)!==body)throw Error("Building data differs");
 if(!local)catalogue[id]=JSON.parse(body);
 return id;
}

export const topology={
 silo:{dz:-2.5,caption:"Silo domino",hero:3,cuts:(i:number)=>i===0?[6]:[]},
 deck:{dz:-5.75,caption:"Deck pancake",hero:0,cuts:(i:number)=>i===1?[4,1,2,3]:[1,2,3,4]},
 portal:{dz:-3.25,caption:"Gable falling outward",hero:0,cuts:(i:number)=>i===0?[1,8,2,3,4]:[8,1,2,3,4]}
};
export const siteOf=(q:Yard)=>q.buildingId as Site;
export function structure(q:Yard){
 const id=siteOf(q);
 if(id==="shed")return;
 const bays=q.bays as ReturnType<typeof building>,spec=topology[id];
 const shift=<T extends {z:number}>(box:T)=>({...box,z:box.z+spec.dz});
 return {...spec,id,bays,box:(i:number)=>shift(bays.bayBox(i)),rubble:()=>bays.rubble().map(shift)};
}
export function rebind(q:Quay){
 const id=siteOf(q);
 if(id==="shed")return;
 const live=building(id,q.seed);
 if(live.length!==q.bays.length)throw Error("Wrong building span count");
 q.bays=Object.assign(live,q.bays);
}
export function markedCut(q:Yard){
 const site=structure(q);
 if(!site)return;
 const b=q.bays.find(b=>b.start<0);
 if(!b)return;
 // Leave impacts time to travel down the silo row and across the deck joint.
 if(site.id==="deck"&&b.id===4&&q.bays[3].start>=0&&q.tick-q.bays[3].start<=28)return;
 const part=site.cuts(b.id).find(p=>!(b.removed&(1<<p)));
 if(!part)return;
 const key=part===6||part===8&&(b.id+q.bays[0].variant)%2?256:16;
 const name=part===6?"Cut brace":part===8?"Strip roof":"Cut column";
 return {key,name,part,i:b.id,box:site.box(b.id)};
}
