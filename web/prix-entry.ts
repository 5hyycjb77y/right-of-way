import {ensureWorksSite} from "./works-site-init.web";
import {ensureYardRigs,GP_YARD_KINDS} from "./yard-assets.web";
import {launchPrix,type PrixLaunchOptions} from "../prix/screen";
import type {QualityPreset} from "../render/quality";
import type {YardRadio} from "../sound";

export interface BootPrixArgs{
 readonly tier:QualityPreset|"auto";
 readonly watch:boolean;
 readonly pick:string;
 readonly test:boolean;
 readonly radio:YardRadio;
 readonly lod1Only:boolean;
 readonly onProgress?:(label:string,fraction:number)=>void;
 readonly options?:PrixLaunchOptions;
}

export async function bootPrixWeb(args:BootPrixArgs):Promise<void>{
 const rigsTask=ensureYardRigs(GP_YARD_KINDS,(done,total)=>{
  args.onProgress?.(`Loading Grand Prix fleet (${done}/${total})…`,0.2+0.5*(done/Math.max(1,total)));
 },{lod1Only:args.lod1Only});
 await Promise.all([ensureWorksSite({priority:"high"}),rigsTask]);
 args.onProgress?.("Building grid…",0.82);
 await launchPrix(args.tier,args.watch,args.pick,args.test,args.radio,args.options);
}
