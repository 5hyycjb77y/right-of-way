// What the hosted page costs before you can drive in XL: every file, in order, raw and as a server would send it.
//   node checks/xl-cost.mjs [--dir=dist/web] [--start=dig-west] [--phone] [--most=MiB] [--out=file.json] [--fault=twice]
// The limit is what the public build at a501788 needs, 10.61 MiB sent: XL with the hill and the ferry should open no slower.
// Raw is the file on disk. Sent is gzip level 6 for text and raw for everything else. Cloudflare usually does a little better.
import assert from 'node:assert/strict';
import http from 'node:http';
import {existsSync,readFileSync,statSync,writeFileSync} from 'node:fs';
import {extname,join,resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {withChrome} from './web.mjs';
const opt=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=').slice(1).join('='),phone=process.argv.includes('--phone');
const root=resolve(opt('dir')??'dist/web'),most=+(opt('most')??10.61);
const type={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.glb':'model/gltf-binary','.ogg':'audio/ogg','.m4a':'audio/mp4','.mp4':'video/mp4'};
const text=new Set(['.html','.js','.json','.css','.svg']),zipped=new Map(),log=[];
const server=http.createServer((q,r)=>{
 const path=decodeURIComponent(new URL(q.url,'http://x').pathname),file=join(root,path==='/'?'index.html':path);
 if(!file.startsWith(root)||!existsSync(file)||!statSync(file).isFile()){r.writeHead(404);return r.end()}
 const raw=readFileSync(file),ext=extname(file);let sent=raw.length;
 if(text.has(ext)){if(!zipped.has(file))zipped.set(file,gzipSync(raw,{level:6}).length);sent=zipped.get(file)}
 log.push({file:path.replace('/assets/',''),raw:raw.length,sent});
 r.writeHead(200,{'Content-Type':type[ext]??'application/octet-stream','Content-Length':raw.length,'Cache-Control':'no-store'});r.end(raw);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const sum=a=>({files:a.length,raw:+(a.reduce((s,x)=>s+x.raw,0)/1048576).toFixed(2),sent:+(a.reduce((s,x)=>s+x.sent,0)/1048576).toFixed(2)}),report={dir:root,phone};
try{await withChrome(async({product,call,evaluate,waitFor,pause})=>{
 report.chrome=product;
 if(phone){await call('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:3,mobile:true});await call('Emulation.setTouchEmulationEnabled',{enabled:true})}
 const origin='http://127.0.0.1:'+server.address().port;
 await call('Page.navigate',{url:origin+'/'});
 await waitFor("Boolean(window.row?.ready&&document.getElementById('solo')&&!document.getElementById('solo').disabled)");
 report.menu=sum(log);
 // Leave the menu before counting, so nothing it fetches late is charged to XL.
 await call('Page.navigate',{url:'about:blank'});await pause(500);log.length=0;
 await call('Page.navigate',{url:origin+'/?intro=0&map=works-xl&shift=free&mode=solo&pick=flatbed&bench=constrained&test=1'+(opt('start')?'&start='+opt('start'):'')});
 await waitFor('!!window.hero',90000);
 if(opt('fault')==='twice')log.push(log.at(-1));
 const drive=[...log];report.drive=sum(drive);
 const twice=drive.map(x=>x.file).filter((f,i,a)=>a.indexOf(f)!==i);report.twice=[...new Set(twice)];
 await pause(8000);report.after=sum(log.slice(drive.length));
 report.files=drive.sort((a,b)=>b.sent-a.sent);report.later=log.slice(drive.length).map(x=>x.file);
})}finally{server.close()}
console.log(JSON.stringify({...report,files:undefined,later:undefined}));
for(const f of report.files.slice(0,24))console.log(String(f.raw).padStart(9),String(f.sent).padStart(9),f.file);
console.log('later:',report.later.join(' ').slice(0,900));
if(opt('out'))writeFileSync(opt('out'),JSON.stringify(report,null,1));
assert.deepEqual(report.twice,[],'the same file came down twice');
assert(report.drive.sent<=most,`XL needs ${report.drive.sent} MiB before you can drive, over ${most}`);
