import {ensureYardRigs,GP_YARD_KINDS} from "./yard-assets";
import {launchPrix,preparePrixSurvey,type PrixLaunchOptions} from "../prix/screen";
export const preparePlan=async(bell:boolean)=>preparePrixSurvey(bell);
export const prepareCrew=async()=>{await (await import("../crew-assets")).loadMatchKit(true)};
export const prepareFleet=async(_late:boolean)=>ensureYardRigs();
import type {QualityPreset} from "../render/quality";
import type {YardRadio} from "../sound";

export interface PrixBootRequest{
 readonly tier:QualityPreset|"auto";
 readonly watch:boolean;
 readonly pick:string;
 readonly test:boolean;
 readonly radioTask:Promise<YardRadio>;
 readonly lod1Only:boolean;
 readonly onProgress?:(label:string,fraction:number)=>void;
 readonly options?:PrixLaunchOptions;
}

export async function bootPrixMode(req:PrixBootRequest):Promise<void>{
 const [,radio]=await Promise.all([
  ensureYardRigs(GP_YARD_KINDS,(done,total)=>{
   req.onProgress?.(`Loading Grand Prix fleet (${done}/${total})…`,0.2+0.5*(done/Math.max(1,total)));
  },{lod1Only:req.lod1Only}),
  req.radioTask,
 ]);
 await launchPrix(req.tier,req.watch,req.pick,req.test,radio,req.options);
}

export function prefetchPrixRuntime():void{}
