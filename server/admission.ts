import {roomVersion} from "../net/protocol";
import {activityOrigin,discordTicket} from "./discord";
import {budget,type Env} from "./budget";
import {issue,randomId,sign,verify} from "./tickets";

const bad=(status:number)=>new Response("Room unavailable",{status});
const resting=(status=429)=>Response.json({mode:"offline_fallback"},{status});
export const secretFor=(env:Env)=>env.ROOM_SECRET||(env.ROOM_LOCAL==="1"?"local-development-only":undefined);
const json=(v:unknown)=>Response.json(v,{headers:{"cache-control":"no-store"}});
function credential(req:Request){
 const auth=req.headers.get("Authorization");
 if(auth)return auth.startsWith("Bearer ")?auth.slice(7):"";
 return req.headers.get("Sec-WebSocket-Protocol")?.split(",").map(x=>x.trim()).find(x=>x.startsWith("row.auth."))?.slice(9)??"";
}
export default {
 async fetch(req:Request,env:Env){
  const url=new URL(req.url),api=url.pathname.startsWith("/api/");
  if(!api&&!url.pathname.startsWith("/room/"))return env.ASSETS.fetch(req);
  const origin=req.headers.get("Origin");
  const secret=secretFor(env);
  if(url.pathname==="/api/discord/ticket"||url.pathname==="/api/discord/announce")return discordTicket(req,env,secret);
  const activity=origin===activityOrigin(env);
  if(!activity&&origin!==null&&origin!==url.origin)return bad(403);
  if(activity&&api&&(req.method!=="POST"||url.pathname==="/api/rooms"))return bad(403);
  if(api&&!activity){
   const key=req.headers.get("CF-Connecting-IP")??"local";
   if(!env.API_RATE||!(await env.API_RATE.limit({key})).success)return resting();
   if(req.method!=="POST")return bad(405);
   if(!secret||!env.BUDGET)return resting(503);
  }
  if(url.pathname==="/api/rooms"){
   // Creation is public. A credential presented for another operation never
   // carries authority here.
   if(req.headers.has("Authorization")||req.headers.has("Sec-WebSocket-Protocol"))return bad(403);
   const room=randomId();
   if(!(await budget(env,room,"reserve")).ok)return resting();
   try{
    const jti=randomId(),exp=Date.now()+1800000;
    const init=await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch("https://room/init/"+room,{method:"POST",headers:{"X-Crew":jti,"X-Crew-Expiry":String(exp)}});
    if(!init.ok)throw Error("Room registration failed");
    const [host,seat,spectator]=await Promise.all([issue(secret!,room,"host"),issue(secret!,room,"seat"),issue(secret!,room,"spectator")]);
    const crew=await sign(secret!,{room,jti,role:"crew",exp});
    return json({room,host,seat,spectator,crew});
   }catch{await budget(env,room,"release");return resting(503)}
  }
  const path=api?/^\/api\/rooms\/([0-9a-f]{32})\/(invite|status|redeem|kick|agent-pass|kick-agent)$/.exec(url.pathname):
   /^\/room\/([0-9a-f]{32})(?:\/(tape))?$/.exec(url.pathname);
  if(!path||!api&&req.method!=="GET")return bad(404);
  const room=path[1],ticket=secret&&await verify(secret,credential(req),room);
  if(!ticket)return bad(401);
  // Same-origin tape downloads can omit Origin. They still need a signed ticket.
  if(!!ticket.discord!==activity&&!(origin===null&&path[2]==="tape"))return bad(403);
  if(activity&&api&&(!env.API_RATE||!(await env.API_RATE.limit({key:ticket.jti})).success))return resting();
  if((ticket.role==="crew")!==(path[2]==="redeem"))return bad(403);
  if((path[2]==="redeem"||path[2]==="status")&&url.searchParams.has("v")&&url.searchParams.get("v")!==roomVersion)return bad(426);
  if(ticket.role==="standby"&&(api&&path[2]!=="status"||url.searchParams.has("resume")))return bad(403);
  if(ticket.role==="agent"&&(api||path[2]||url.searchParams.has("resume")||url.searchParams.has("watch")))return bad(403);
  if(api&&path[2]!=="status"&&(ticket.role==="spectator"||path[2]==="invite"&&ticket.role!=="host"))return bad(403);
  if(!api&&!path[2]&&(req.headers.get("Upgrade")?.toLowerCase()!=="websocket"||
     url.searchParams.get("v")!==roomVersion||!/^[0-9a-f]{16}$/.test(url.searchParams.get("sig")??"")))return bad(400);
  // Forward verified claims only. Never copy caller-supplied internal headers.
  const headers=new Headers({"X-Room-Claims":JSON.stringify(ticket)});
  if(!api&&!path[2]){
   headers.set("Upgrade","websocket");
   if(req.headers.get("Sec-WebSocket-Protocol")?.split(",").some(p=>p.trim()==="row.v1"))headers.set("Sec-WebSocket-Protocol","row.v1");
  }
  return env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(url.href,{method:req.method,headers});
 }
};
