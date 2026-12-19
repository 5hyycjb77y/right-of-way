import {budget,type Env} from "./budget";
import {opaqueId,randomId,sign,type Ticket} from "./tickets";
import type {Lifetime} from "./lifetime";

const api="https://discord.com/api/v10";
const fail=(status:number,retry?:number)=>new Response("Activity unavailable",{status,
 headers:{"Cache-Control":"no-store",...(retry?{"Retry-After":String(retry)}:{})}});
export const activityOrigin=(env:Env)=>env.DISCORD_CLIENT_ID&&/^\d{1,20}$/.test(env.DISCORD_CLIENT_ID)?
 "https://"+env.DISCORD_CLIENT_ID+".discordsays.com":undefined;

async function discord<T>(path:string,init:RequestInit):Promise<T>{
 const response=await fetch(api+path,{...init,redirect:"error",signal:AbortSignal.timeout(8000)});
 if(response.status===429){
  const body=await response.json<{retry_after?:number}>().catch(()=>({retry_after:undefined}));
  const seconds=Number(body?.retry_after??response.headers.get("Retry-After")??60);
  // A code is single-use. Return a cooldown instead of replaying the exchange.
  throw fail(429,Number.isFinite(seconds)?Math.max(1,Math.ceil(seconds)):60);
 }
 if(!response.ok)throw fail(response.status===404?404:response.status===400?403:502);
 return response.json<T>();
}

export async function discordTicket(req:Request,env:Env,secret?:string){
 const origin=activityOrigin(env);
 if(!origin)return fail(404);
 if(req.headers.get("Origin")!==origin)return fail(403);
 if(req.method!=="POST")return fail(405);
 if(!secret||!env.DISCORD_CLIENT_SECRET||!env.DISCORD_BOT_TOKEN||!env.API_RATE||!env.BUDGET)return fail(503);
 if(req.headers.get("content-type")?.split(";")[0]!=="application/json"||Number(req.headers.get("content-length"))>2048)return fail(400);
 const body=await req.json<{code?:unknown,instanceId?:unknown}>().catch(()=>null);
 const code=body?.code,id=body?.instanceId;
 if(typeof code!=="string"||!code||code.length>512||typeof id!=="string"||!/^[-_a-zA-Z0-9]{1,200}$/.test(id))return fail(400);
 try{
  const token=await discord<{access_token:string,scope:string}>("/oauth2/token",{method:"POST",
   body:new URLSearchParams({grant_type:"authorization_code",client_id:env.DISCORD_CLIENT_ID!,
    client_secret:env.DISCORD_CLIENT_SECRET,code,scope:"identify"})});
  if(!token.access_token||token.scope!=="identify")return fail(403);
  const user=await discord<{id:string,global_name?:string,username:string}>("/users/@me",
   {headers:{Authorization:"Bearer "+token.access_token}});
  if(typeof user.id!=="string"||!/^\d{1,20}$/.test(user.id))return fail(403);
  const key=await opaqueId(secret,"discord-rate:"+user.id);
  if(!(await env.API_RATE.limit({key})).success)return fail(429,60);
  const instance=await discord<{users:string[],instance_id:string,application_id:string}>(
   "/applications/"+env.DISCORD_CLIENT_ID+"/activity-instances/"+id,
   {headers:{Authorization:"Bot "+env.DISCORD_BOT_TOKEN}});
  if(instance.application_id!==env.DISCORD_CLIENT_ID||instance.instance_id!==id||
     !Array.isArray(instance.users)||!instance.users.includes(user.id))return fail(403);
  // Never use a Discord identifier in a durable object name, URL, or ticket.
  const room=await opaqueId(secret,"discord:"+id);
  const jti=await opaqueId(secret,"discord-member:"+room+":"+user.id);
  const name=Array.from(user.global_name||user.username||"Driver").slice(0,32).join("");
  const response=await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch("https://room/discord/"+room,
   {method:"POST",body:JSON.stringify({jti,name})});
  if(!response.ok)return fail(response.status,response.status===429?60:undefined);
  const generation=await response.text();
  const ticket=await sign(secret,{room,jti,role:"seat",discord:generation,exp:Date.now()+1800000});
  return Response.json({room,ticket},{headers:{"Cache-Control":"no-store"}});
 }catch(error){return error instanceof Response?error:fail(502)}
}

// Only the verified internal route enters here, inside the object's input gate.
// Keep names out of Member, socket attachments, SQL and agent messages.
export class ActivityRoster{
 private names=new Map<string,string>();
 async register(req:Request,env:Env,life:Lifetime,init:(request:Request)=>Promise<Response>){
  const room=new URL(req.url).pathname.slice("/discord/".length);
  const {jti,name}=await req.json<{jti:string,name:string}>();
  if(!life.room){
   if(!(await budget(env,room,"reserve")).ok)return fail(429);
   try{
    const response=await init(new Request("https://room/init/"+room,{method:"POST",headers:{"X-Activity":randomId()}}));
    if(!response.ok){await budget(env,room,"release");return response}
   }catch{await budget(env,room,"release");return fail(503)}
  }
  if(!life.discord||life.room!==room)return fail(409);
  if(this.names.size>=256&&!this.names.has(jti))return fail(409);
  this.names.set(jti,name);
  return new Response(life.discord);
 }
 labels(peers:Iterable<{ticket?:Ticket,member:{id:number}}>) {
  const labels:Record<number,string>={};
  for(const {ticket,member} of peers){
   const name=ticket&&this.names.get(ticket.jti);
   if(name)labels[member.id]=name;
  }
  return labels;
 }
}
