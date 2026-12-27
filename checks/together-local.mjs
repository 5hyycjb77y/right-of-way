// One private two-seat practice room. No changes to the XL race clock or network protocol.
import http from "node:http";
import {createReadStream,statSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
const dir=resolve("dist/web"),origin="http://127.0.0.1:8979";
const clients=new Map();
let done=false;
const live=k=>{const c=clients.get(k);return c&&Date.now()-c.time<4000?c:null};
const onPad=p=>p&&p.active&&Math.hypot(p.x-55,p.y-14)<=1.3;
const parked=p=>p&&p.active&&Math.abs(p.x-58)<=1.4&&Math.abs(p.y-10)<1&&Math.abs(p.v)<.08&&Math.cos(p.h)<-.97;
http.createServer(async(req,res)=>{
 const reply=(n,data)=>{res.writeHead(n,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(data))};
 try{
 if(req.headers.host!=="127.0.0.1:8979")return reply(400,{});
 const {pathname}=new URL(req.url,origin);
 if(pathname==="/pair"){
  if(req.method!=="POST"||req.headers.origin!==origin)return reply(403,{});
  let text="";for await(const part of req){text+=part;if(text.length>2048)return reply(413,{})}
  const {seat,id,x,y,h,z,v,active,signal}=JSON.parse(text);
  if(!["guide","driver"].includes(seat)||typeof id!=="string"||![x,y,h,z,v].every(Number.isFinite))return reply(400,{});
  if(live(seat)&&live(seat).id!==id)return reply(409,{});
  if(!live("guide")&&!live("driver"))done=false;
  clients.set(seat,{id,x,y,h,z,v,active,signal,time:Date.now()});
  const driver=live("driver"),guide=live("guide"),ready=driver?.active&&onPad(guide);
  if(ready&&guide.signal==="stop"&&parked(driver))done=true;
  const peer=seat==="driver"?guide:driver;
  return reply(200,{peer:peer&&{x:peer.x,y:peer.y,z:peer.z,h:peer.h,v:peer.v,active:peer.active},
   ready:!!ready,command:ready?guide.signal:"hold",parked:!!parked(driver),done});
 }
 const file=resolve(dir,"."+(pathname==="/"?"/index.html":pathname));
 if(!file.startsWith(dir+sep)||!statSync(file).isFile())return reply(404,{});
 const mime={".html":"text/html",".js":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".ogg":"audio/ogg",".m4a":"audio/mp4",".jpg":"image/jpeg",".png":"image/png"};
 res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});createReadStream(file).pipe(res);
 }catch{return reply(404,{})}
}).listen(8979,"127.0.0.1",()=>{
 for(const seat of ["driver","guide"])console.log(origin+"/?map=works-xl&mode=solo&shift=free&pick=flatbed&other=pumper&start=west&intro=0&resume=off&seed=5308&tier=low&rides=off&pair="+seat)
});
