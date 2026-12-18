import {DEFAULT_SETTINGS, executeCommand, partDefinition, withUpgradePolicy, type Command, type ModelState, type Revision} from "../../../moves-answer/packages/bim-kernel/src/index";
import { PackSet, bindModelPacks } from "../../../moves-answer/packages/bim-kernel/src/packs";
import { CIVIL_PACK } from "../../../moves-answer/packages/bim-pack-civil/src/pack";
import {SERVER_FEATURES, CLIENT_FEATURES} from "../../../moves-answer/packages/bim-sync/src/protocol-version";

export const yard = "works-yard";
export const mm = (v:number) => Math.round(v * 1000);
export const plan = ([x,y]:number[]) => ({x:mm(x), y:mm(y)});
export const rect = (x0:number, y0:number, x1:number, y1:number) =>
  [[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(plan);
export type Rect = [number,number,number,number];
export type Point = [number,number];

export function part(id:string,x:number,y:number,zBottom:number,w:number,d:number,h:number,levelId=yard):Command {
  return {type:"place_part",partId:id,typeId:id+"-type",levelId,position:{x,y},mark:id,
    partType:partDefinition("WORKS",{typeName:id,category:"generic",typeParams:[],typeValues:{},instanceParams:[],connectors:[],
      geometry:[{kind:"box",center:[0,0,zBottom+h/2],size:[w,d,h]}],
      symbol:[{kind:"rect",center:[0,0],size:[w,d]}],tagFields:["mark"],
      source:{kind:"builtin",libraryVersion:"works-2"}})};
}

const packs = PackSet.create([CIVIL_PACK]);
export function start(modelId:string):ModelState {
  bindModelPacks(modelId,packs);
  return {modelId,revision:0 as Revision,elements:{},connections:[],settings:DEFAULT_SETTINGS};
}
export function apply(m:ModelState,cmd:Command):ModelState {
  // Single-process authoring. Our local reader consumes native outlined zone@2 records.
  const result=withUpgradePolicy(f => f==="schema:zone@2" || (SERVER_FEATURES.includes(f) && CLIENT_FEATURES.includes(f)),()=>executeCommand(m,cmd));
  if(!result.ok) throw new Error(cmd.type+" "+JSON.stringify(cmd).slice(0,140)+" "+result.error.code+": "+result.error.message);
  return result.model;
}

export function slab(id:string,box:Rect,levelId=yard,thicknessMm=180):Command {
  return {type:"create_element",kind:"slab",elementId:id,levelId,placement:{kind:"area",outline:rect(...box)},size:{thicknessMm}} as Command;
}
export function zone(zoneId:string,name:string,outline:ReturnType<typeof rect>,role:string,levelId=yard):Command {
  return {type:"create_zone",zoneId,name,purpose:"firm:"+role,outline:{levelId,outline}} as Command;
}

/** LandXML P is northing, easting, elevation. The faces wind upwards in model XY. */
export function tin(name:string,x0:number,x1:number,profile:number[][]):Command {
  const points=profile.map(([y,h],i)=>'<P id="'+(2*i+1)+'">'+y+' '+x0+' '+h+'</P><P id="'+(2*i+2)+'">'+y+' '+x1+' '+h+'</P>').join("");
  const faces=profile.slice(1).map((_,i)=>{
    const a=2*i+1;
    return '<F>'+a+' '+(a+1)+' '+(a+3)+'</F><F>'+a+' '+(a+3)+' '+(a+2)+'</F>';
  }).join("");
  const landXml='<LandXML version="1.2"><Units><Metric linearUnit="meter"/></Units><Surfaces><Surface name="'+name+'"><Definition surfType="TIN"><Pnts>'+points+'</Pnts><Faces>'+faces+'</Faces></Definition></Surface></Surfaces></LandXML>';
  return {type:"civil.import_landxml_surfaces",landXml,levelId:yard,roles:{[name]:"proposed"}} as unknown as Command;
}
