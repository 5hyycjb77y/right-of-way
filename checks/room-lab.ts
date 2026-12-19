// Local entry only. Record namespace resolutions and exercise the actual
// alarm handler with its deadline advanced, without waiting two minutes.
import worker,{MatchRoom as Room} from "../server/worker";
export {BudgetGate} from "../server/worker";
export class MatchRoom extends Room{
 override async fetch(req:Request){
  if(new URL(req.url).pathname!=="/lab-expire")return super.fetch(req);
  const self=this as any,storage=self.ctx.storage;
  const due=await storage.getAlarm();
  const lifetime=due-self.life.born;
  self.life.empty=Date.now()-120001;
  await self.alarm();
  return Response.json({lifetime,alarm:await storage.getAlarm(),keys:(await storage.list()).size,
   tables:storage.sql.exec("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('recovery','tape','transfers')").toArray().length});
 }
}
export default {
 async fetch(req:Request,env:any){
  const path=new URL(req.url).pathname;
  if(path.startsWith("/lab-expire/"))return env.ROOMS.get(env.ROOMS.idFromName(path.split("/")[2])).fetch("https://room/lab-expire");
  let resolutions=0;
  const ROOMS={idFromName(id:string){resolutions++;return env.ROOMS.idFromName(id)},get:(id:any)=>env.ROOMS.get(id)};
  const r=await worker.fetch(req,{...env,ROOMS});
  if(r.status===401&&resolutions)throw Error("Refused request reached ROOMS");
  return r;
 }
};
