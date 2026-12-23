type P3=[number,number,number];
interface Basis{modelId:string;revision:number;moveKey:string;geometryKey:string;contact:string;toleranceMm:number}
interface Level{id:string;name:string;elevationMm:number}
/** Where a body stands, in mm. Its size is on its type. */
interface Body<Type extends string>{id:string;typeId:Type;mark:string;position:{x:number;y:number};offsetMm:number}
interface BodyType{id:string;definition:{typeName:string;geometry:[{kind:"box";center:P3;size:P3}]}}
interface Rail{width?:number;offset?:number;post?:number;edge?:number;depth?:number;postDepth?:number;missing?:boolean}
export interface ShuttleModel{
 modelId:string;revision:number;
 elements:{L1:Level;L2:Level;tray:Body<"tray-type">;post:Body<"post-type">;"tray-type":BodyType;"post-type":BodyType};
}
/** Throws when the post is missing, or a size makes no sense. */
export function shuttleModel(options?:Rail):ShuttleModel;
/** start, end, witness and penetration are null unless something was hit. spec and answer are missing when the input was refused. */
export interface Verdict{
 verdict:"Clear"|"Blocked"|"Not proven";start:number|null;end:number|null;witness:number|null;penetration:number|null;
 basis:Basis|null;coverage:{id:string;grade:string;reason?:string}[];reason:string|null;
 spec?:{partId:string;kind:"slide";localAxis:P3;fromMm:number;toMm:number};
 answer?:{state:"clear"|"blocked"|"not-proven";contacts:{obstacleId:string;enterMm:number;exitMm:number}[];basis:Basis};
}
export function sweep(options?:Rail&{travel?:number}):Verdict;
export function lift(options?:{shift?:number;missing?:boolean}):Verdict;
export function withdrawal(options?:{west?:boolean;beam?:string;missing?:boolean}):Verdict;
/** Throws for another material, or a size outside its range. */
export function table(options?:{material?:"clay"|"oak"|"glass";thickness?:number;nudge?:number}):{
 edge:number|null;stress:number;sag:number;allow:number;limit:number;safe:boolean;holds:boolean;proved:boolean;span:number;
 corners:number;claims:number;demoStress:number;demoSpan:number;binding:string|null;receipt:string;
};
export function isMoveAnswerCurrent(a:{basis:Basis},b:{basis:Basis}):boolean;
