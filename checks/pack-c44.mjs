// Writes station9/c44-small.json from station9/c44.json: the same building, every number the same, a tenth of the size.
// Run from the game folder after c44.json changes: node checks/pack-c44.mjs
// Each number is stored as the step from the one before it, split into three byte planes, then gzipped. station9/c44.ts reads it back.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync,gzipSync} from 'node:zlib';
const file=readFileSync('station9/c44.json'),all=JSON.parse(gunzipSync(Buffer.from(JSON.parse(file).gzip,'base64')));
const planes=(list,step,from)=>{
 const n=list.length/step,out=Buffer.alloc(n*3);let last=0;
 for(let j=0;j<n;j++){
  const v=list[j*step+from],d=v-last,u=d<0?-2*d-1:2*d;last=v;
  if(!Number.isInteger(v)||u>=1<<24)throw Error('This building needs a wider format');
  out[j]=u&255;out[n+j]=u>>8&255;out[2*n+j]=u>>16;
 }
 return out;
};
const batches=Object.keys(all).map(key=>[Number(key),all[key].p.length/3,all[key].i.length]);
const bytes=Buffer.concat(batches.flatMap(([key])=>[0,1,2].map(k=>planes(all[key].p,3,k)).concat(planes(all[key].i,1,0))));
const small=JSON.stringify({source:createHash('sha256').update(file).digest('hex'),batches,gzip:gzipSync(bytes,{level:9}).toString('base64')});
writeFileSync('station9/c44-small.json',small+'\n');
console.log('c44.json',file.length,'-> c44-small.json',small.length);
