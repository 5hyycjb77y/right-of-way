export type Role="host"|"seat"|"spectator"|"crew"|"standby";
export type AgentPass={role:"agent",seat:number,sponsor:string,quota:{messages:number,bytes:number}};
export type Ticket={room:string,exp:number,jti:string,discord?:string}&({role:Role}|AgentPass);
export const agentQuota={messages:32,bytes:4608};
export const randomId=()=>crypto.randomUUID().replaceAll("-","");
const bytes=new TextEncoder();
function pack(data:Uint8Array){
 return btoa(String.fromCharCode(...data)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
}
function unpack(value:string){
 const data=Uint8Array.from(atob(value.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
 if(pack(data)!==value)throw Error("Invalid encoding");
 return data;
}
const key=(secret:string)=>crypto.subtle.importKey("raw",bytes.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
export async function opaqueId(secret:string,label:string){
 const mac=await crypto.subtle.sign("HMAC",await key(secret),bytes.encode(label));
 return Array.from(new Uint8Array(mac,0,16),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function sign(secret:string,ticket:Ticket){
 const body=pack(bytes.encode(JSON.stringify(ticket)));
 const mac=await crypto.subtle.sign("HMAC",await key(secret),bytes.encode(body));
 return body+"."+pack(new Uint8Array(mac));
}
export function issue(secret:string,room:string,role:Role){
 return sign(secret,{room,role,exp:Date.now()+30*60000,jti:randomId()});
}
export async function verify(secret:string,token:string,room:string):Promise<Ticket|undefined>{
 if(!token||token.length>1200)return;
 try{
  const parts=token.split(".");
  if(parts.length!==2)return;
  const [body,mac]=parts;
  if(!await crypto.subtle.verify("HMAC",await key(secret),unpack(mac),bytes.encode(body)))return;
  const t=JSON.parse(new TextDecoder().decode(unpack(body)));
  if(t.room===room&&Number.isSafeInteger(t.exp)&&t.exp>Date.now()&&/^[a-f0-9]{32}$/.test(t.jti)&&
     (["host","seat","spectator","crew","standby"].includes(t.role)||t.role==="agent"&&Number.isInteger(t.seat)&&
      t.seat>=0&&t.seat<8&&/^[0-9a-f]{32}$/.test(t.sponsor)&&
      t.quota?.messages===agentQuota.messages&&t.quota?.bytes===agentQuota.bytes))return t;
 }catch{return}
}
