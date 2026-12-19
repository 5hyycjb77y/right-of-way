// Optional loopback fixture for a short deck-only browser run. The production
// worker still chooses the site and handles every frame, tape and rematch.
import {MatchRoom as Room} from "../server/worker";
export {default,BudgetGate} from "../server/worker";
export class MatchRoom extends Room{
 override async fetch(req:Request){
  if(req.method==="POST"&&new URL(req.url).pathname.startsWith("/init/")){
   const {life}=this as unknown as {life:{round?:number}};
   life.round=3;
  }
  return super.fetch(req);
 }
}
