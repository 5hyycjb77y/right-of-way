// Isolated Discord API double for the node and cross-site browser checks.
import assert from "node:assert/strict";
import {Rig,Sock,Upgrade} from "./crew-night";
import worker from "../server/admission";
import {MatchRoom} from "../server/worker";

export const app="123456789012345678",origin="https://"+app+".discordsays.com";
export const instance="i-test-yard",user=(index:number)=>String(400000000000000000n+BigInt(index));
export function fixture(){
 const rig=new Rig(),keys:string[]=[];
 const env=Object.assign(rig.env,{DISCORD_CLIENT_ID:app,DISCORD_CLIENT_SECRET:"fixture",DISCORD_BOT_TOKEN:"fixture",
  API_RATE:{limit:async({key}:{key:string})=>{keys.push(key);return {success:true}}}});
 globalThis.Response=Upgrade as typeof Response;
 Object.assign(globalThis,{WebSocketPair:class{0=new Sock();1=new Sock()}});
 globalThis.fetch=async(input,init)=>{
  const path=new URL(String(input)).pathname.slice("/api/v10".length);
  const headers=new Headers(init?.headers);
  if(path==="/oauth2/token"){
   const body=init!.body as URLSearchParams;
   assert.equal(body.get("scope"),"identify");assert.equal(body.get("client_id"),app);
   const code=body.get("code");
   if(code==="limited")return Response.json({retry_after:1.25},{status:429});
   return Response.json({access_token:code,scope:code==="broad"?"identify email":"identify"});
  }
  if(path==="/users/@me"){
   const i=Number(headers.get("Authorization")!.slice("Bearer ".length));
   return Response.json({id:user(i),global_name:i===1?"Crane <Ace>":"Pilot "+i,username:"fallback"});
  }
  const prefix="/applications/"+app+"/activity-instances/";
  assert(path.startsWith(prefix));assert.equal(headers.get("Authorization"),"Bot fixture");
  if(path.endsWith("/gone"))return new Response("",{status:404});
  return Response.json({instance_id:path.slice(prefix.length),application_id:app,users:Array.from({length:16},(_,i)=>user(i+1))});
 };
 const route=(path:string,init:RequestInit={})=>worker.fetch(new Request("https://yard.test"+path,init),env);
 const request=(code:string,instanceId=instance,from=origin)=>route("/api/discord/ticket",{method:"POST",
  headers:{Origin:from,"Content-Type":"application/json"},body:JSON.stringify({instanceId,code})});
 const wake=(slot:ReturnType<Rig["room"]>)=>{
  // Recreate the whole object from the SQLite database and socket attachments.
  slot.obj=new MatchRoom(Reflect.get(slot.obj,"ctx"),env);
 };
 return {rig,env,keys,route,request,wake};
}
