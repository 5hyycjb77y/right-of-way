// Offline electrical export. Give a local, clean Mutiny tree at the revision below.
// zsh heavy.sh node checks/ternwater-native.cjs /path/to/mutiny
// Run from XL root. The map ships only the replayed model reads.
const path=require("node:path");const fs=require("node:fs");const {createRequire}=require("node:module");const {execFileSync}=require("node:child_process");
const root=path.resolve(process.argv[2]||"."),esbuild=createRequire(path.join(root,"package.json"))("esbuild");
const result=esbuild.buildSync({absWorkingDir:root,platform:"node",target:"node22",format:"cjs",bundle:true,write:false,metafile:true,nodePaths:[path.join(root,"node_modules")],tsconfig:path.join(root,"packages/tsconfig.bim.json"),stdin:{contents:fs.readFileSync(path.join(__dirname,"ternwater-author.ts"),"utf8"),loader:"ts",resolveDir:root}});
const actual=execFileSync(process.execPath,["-"],{input:result.outputFiles[0].contents,cwd:root,stdio:["pipe","pipe","inherit"]});

const {createHash}=require('node:crypto');
const sha=x=>createHash('sha256').update(x).digest('hex');
const inputs=Object.keys(result.metafile.inputs).filter(f=>f.startsWith("packages/")).concat("packages/tsconfig.bim.json").sort();
const signature=sha(JSON.stringify(inputs.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))])));
require("node:assert/strict").equal(signature,"2bc848f8e5a5bb70bd082926f5e9922f61ae5045e5a20626963b7a86d97c7ce1","Mutiny source mismatch "+inputs.length+" "+signature);
require("node:assert/strict").deepEqual(actual,fs.readFileSync(path.join(__dirname,"../station9/ternwater-power.json")));
console.log(inputs.length,"pinned inputs, 5 validated models, 15 native outage reads reproduced",sha(actual));
