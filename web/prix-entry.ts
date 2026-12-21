import {standardGrid} from "../prix/grid-tables";
import {worksSite} from "../works-site";
import {ensureWorksSite} from "./works-site-init.web";
import {ensureYardRigs,GP_YARD_KINDS} from "./yard-assets.web";
import {launchPrix,preparePrixSurvey,type PrixLaunchOptions} from "../prix/screen";
import type {QualityPreset} from "../render/quality";
import type {YardRadio} from "../sound";

export async function preparePlan(bell:boolean){
 await ensureWorksSite({priority:"high"});
 preparePrixSurvey(bell);
}
export async function prepareCrew(){
 const {loadMatchKit}=await import("../crew-assets");
 await loadMatchKit(true);
}
// Install in the GP bundle's own rig bank before CSM traverses its scene.
// A later LOD0 replacement would miss that pass and compile on the grid.
export async function prepareFleet(late:boolean){
 await ensureYardRigs(late?["tender","reach","mixer"]:["flatbed","broom","telehandler"]);
}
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
 // The kit is independent of the site and rig bank. Start its fetch and
 // decode alongside them, keeping all three prerequisites before launch.
 const crewTask=args.options?.enterGrid&&document.getElementById("cineHud")
  ?import("../crew-assets").then(({loadMatchKit})=>loadMatchKit()):undefined;
 await Promise.all([ensureWorksSite({priority:"high"}),rigsTask,crewTask]);
 args.onProgress?.("Building grid…",0.82);
 await launchPrix(args.tier,args.watch,args.pick,args.test,args.radio,args.options,()=>standardGrid(worksSite().base));
}
