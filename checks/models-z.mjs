// Every model in the hosted build opens to exactly the file in the tree, through the same code the page uses.
// After build.sh --web: node checks/models-z.mjs [--fault=byte|short]
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const fault=process.argv.find(a=>a.startsWith('--fault='))?.slice(8),{build}=createRequire(process.cwd()+'/../../moves-answer/package.json')('esbuild');
const out=await build({entryPoints:['web/assets.ts'],bundle:true,format:'esm',write:false});
const {fileBytes}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].contents).toString('base64'));
const files=readdirSync('dist/web/assets').filter(f=>f.endsWith('.glb')),have=new Map(),sha=b=>createHash('sha256').update(b).digest('hex');
for(const dir of ['machines/yard','machines/art','avatar/assets','family'])for(const f of readdirSync(dir).filter(f=>f.endsWith('.glb')))have.set(sha(readFileSync(dir+'/'+f)),dir+'/'+f);
let small=0,full=0;
for(const [k,f] of files.entries()){
 assert(f.endsWith('.z.glb'),f+' went up as it was');
 let bytes=readFileSync('dist/web/assets/'+f);small+=bytes.length;
 if(fault==='byte'&&k===3){bytes=Buffer.from(bytes);bytes[bytes.length>>1]^=1}
 if(fault==='short'&&k===3)bytes=bytes.subarray(0,bytes.length>>1);
 const got=await fileBytes('/assets/'+f,new Response(bytes)).catch(e=>assert.fail(f+' does not open: '+e.message));full+=got.length;
 assert(have.delete(sha(got)),f+' opened to something else');
}
assert.equal(have.size,0,'missing from the site: '+[...have.values()]);
console.log(`Models passed: ${files.length}, ${full} bytes sent as ${small}`);
