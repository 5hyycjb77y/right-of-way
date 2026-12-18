import {readFileSync,writeFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const source=readFileSync('checks/out/old-runtime.js','utf8');
const trace=runInThisContext(source+'\nOldBuild.trace');
const node=await trace(readFileSync(process.argv[2],'utf8'));
writeFileSync('checks/out/old-node.json',JSON.stringify(node));
assert.equal(node.event.tick,82);assert.notDeepEqual(node.event,node.recorded);
// Record arguments from the same historical replay in a closure scoped to the
// diagnostic bundle. Leave the host's Math functions and the game untouched.
const math=Object.create(Math),table={};
for(const op of ['sin','cos','tan','atan2','acos','asin','atan','hypot']){
 const values=table[op]=Object.create(null);
 math[op]=(...args)=>{
  const result=Math[op](...args);
  if(Number.isFinite(result)&&!Object.is(result,-0))values[args.map(x=>Object.is(x,-0)?'-0':String(x)).join('|')]=result;
  return result;
 };
}
const instrumented=runInThisContext('(Math=>{'+source+'\nreturn OldBuild.trace})')(math);
const repeat=await instrumented(readFileSync(process.argv[2],'utf8'));
assert.deepEqual(repeat,node);
writeFileSync('checks/out/old-math.json',JSON.stringify(table));
console.log('Matched the historical failure with minified browser bundle',createHash('sha256').update(source).digest('hex'));
