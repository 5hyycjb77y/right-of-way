import * as T from "three";
import type {responseView} from "../render/response";
import {mountReclaimPad} from "./reclaim-pad";
import {mountLoader} from "./loader-view";
import type {Cleanup} from "./cleanup";
import {RECLAIM_RULES} from "./reclaim";

export function installCleanup(view:Awaited<ReturnType<typeof responseView>>,work:Cleanup){
 const rig=work.loader,site=RECLAIM_RULES.depot;
 const pad=new T.Group();pad.position.set(site.east,.036,-site.north);view.scene.add(pad);
 const target=mountReclaimPad(pad);
 view.customYard(1,parent=>{
  const loader=mountLoader(parent);
  return ()=>{
   loader.draw({distanceM:rig.metres,steerDeg:rig.c.steer,lift:work.lift,
    curl:work.dump?0:work.carry!==null?1:work.progress,loaded:work.carry!==null});
   target.draw(work.delivered);
  };
 });
}
