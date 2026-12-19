import {spawn} from "node:child_process";
import {createReadStream,mkdtempSync,readFileSync,statSync,rmSync} from "node:fs";
import {createServer} from "node:http";
import {tmpdir} from "node:os";
import {join,basename} from "node:path";
import {once} from "node:events";
const chrome=process.env.CHROME??"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const out=mkdtempSync(join(tmpdir(),"row-score-browser-"));
const server=createServer((req,res)=>{
 const url=new URL(req.url,"http://localhost");
 if(url.pathname==="/"){res.setHeader("Content-Type","text/html");res.end('<!doctype html><script src="/probe.js"></script>');return}
 const p=url.pathname==="/probe.js"?process.argv[2]:url.pathname.startsWith("/audio/")?join("audio",basename(url.pathname)):"";
 if(!p){res.writeHead(404).end();return}
 try{
  const total=statSync(p).size;
  res.setHeader("Content-Type",p.endsWith(".js")?"text/javascript":p.endsWith(".m4a")?"audio/mp4":"audio/ogg");
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??"");
  if(range){const start=Number(range[1]),end=range[2]?Math.min(total-1,Number(range[2])):total-1;
   res.writeHead(206,{"Accept-Ranges":"bytes","Content-Range":`bytes ${start}-${end}/${total}`,"Content-Length":end-start+1});createReadStream(p,{start,end}).pipe(res);
  }else{res.setHeader("Content-Length",total);createReadStream(p).pipe(res)}
 }catch{res.writeHead(404).end()}
});
server.listen(0,"127.0.0.1");await once(server,"listening");
const app=spawn(chrome,["--headless=new","--no-first-run","--remote-debugging-port=0","--user-data-dir="+out,`http://127.0.0.1:${server.address().port}/`],{stdio:"ignore"});
let ws;
try{
 let port;
 for(let i=0;i<100&&!port;i++){try{port=Number(readFileSync(join(out,"DevToolsActivePort"),"utf8").split("\n")[0])}catch{await new Promise(r=>setTimeout(r,100))}}
 if(!port)throw Error("Chrome DevTools unavailable");
 const tabs=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
 ws=new WebSocket(tabs.find(x=>x.type==="page").webSocketDebuggerUrl);await once(ws,"open");
 let seq=0;const pending=new Map();
 ws.addEventListener("message",({data})=>{const msg=JSON.parse(data);if(msg.id&&pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id)}});
 const evalJS=(expression,awaitPromise=false)=>new Promise((resolve,reject)=>{
  const id=++seq;pending.set(id,msg=>msg.error||msg.result.exceptionDetails?reject(Error(JSON.stringify(msg.error??msg.result.exceptionDetails))):resolve(msg.result.result.value));
  ws.send(JSON.stringify({id,method:"Runtime.evaluate",params:{expression,awaitPromise,userGesture:true,returnByValue:true}}));
 });
 for(let i=0;i<100&&!await evalJS('typeof runScoreProbe==="function"');i++)await new Promise(r=>setTimeout(r,100));
 console.log(JSON.stringify(await evalJS(`runScoreProbe(${process.argv.includes("--aac")})`,true)));
}finally{ws?.close();app.kill();server.close();try{rmSync(out,{recursive:true,force:true})}catch{}}
