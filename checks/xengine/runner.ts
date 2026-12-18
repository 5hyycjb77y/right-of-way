import {newMatch} from "../../spine/match";
import {checkpoint,decode,digest,encode} from "../../spine/history";
import type {Input} from "../../spine/contract";

type Spec={variant:"pre"|"candidate";kind:"autonomous"|"fixed";tape?:Readonly<Record<string,Input>>[];includeInputs?:boolean};

export async function execute(specJson:string):Promise<string>{
 const spec=JSON.parse(specJson,decode) as Spec;
 if(spec.kind==="fixed"&&(!Array.isArray(spec.tape)||spec.tape.length!==600))throw Error("XENGINE fixed tape must contain 600 frames");
 const g=await newMatch(5308);
 try{
  g.warmup();
  const frames:{input:string;model:string;continuation:string;gameplay:string}[]=[];
  for(let tick=0;tick<600;tick++){
   if(spec.kind==="fixed")await g.step(spec.tape![tick] as Record<string,Input>,true);
   else await g.step();
   const checkpointNow=checkpoint(g.m),input=g.m.inputs[g.m.inputs.length-1]!;
   const gameplay={scores:g.m.scores,crews:g.m.crews.map(c=>({id:c.id,team:c.team,pose:c.pose,v:c.v,steer:c.steer,mast:c.mast,carrying:c.carrying,holdUntil:c.holdUntil,pinnedSince:c.pinnedSince})),
    tags:g.m.state.tags,mode:g.m.modeState};
   frames.push({input:digest(input),model:checkpointNow.sha,continuation:checkpointNow.continuation,gameplay:digest(gameplay)});
  }
  return JSON.stringify({variant:spec.variant,kind:spec.kind,botRules:g.m.state.options?.botRules??null,frames,
   final:checkpoint(g.m),eventCount:g.m.log.length,eventDigest:digest(g.m.log),workerCount:g.m.workerResults.length,
   ...(spec.includeInputs?{inputs:g.m.inputs}:{})},encode);
 }finally{g.close()}
}
