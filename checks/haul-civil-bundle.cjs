// Dot's D19 resolver binds every package to the separately checked Civil revision.
const fs=require('node:fs'), path=require('node:path');
const [engine,deps,entry,out]=process.argv.slice(2).map(p=>path.resolve(p));
const esbuild=require(path.join(deps,'esbuild'));
const aliases=new Map;
for(const dir of fs.readdirSync(path.join(engine,'packages'))){
 const p=path.join(engine,'packages',dir,'package.json');
 if(!fs.existsSync(p))continue;const m=JSON.parse(fs.readFileSync(p));
 if(m.name?.startsWith('@permitzip/'))aliases.set(m.name,[path.dirname(p),m]);
}
esbuild.build({entryPoints:[entry],outfile:out,bundle:true,platform:'node',format:'cjs',logLevel:'error',nodePaths:[deps],plugins:[{name:'same-pin',setup(build){
build.onResolve({filter:/moves-answer\/packages\//}, args=>build.resolve(path.join(engine,args.path.split("moves-answer/")[1]),{kind:args.kind,resolveDir:engine}));
build.onResolve({filter:/^@permitzip\/bim-lint-private\//},args=>({path:path.join(engine,'packages/bim-lint/src',args.path.split('/').at(-1)+'.ts')}));
build.onResolve({filter:/^@permitzip\//},args=>{
 const [org,name,...sub]=args.path.split('/'),[dir,m]=aliases.get(org+'/'+name)??[];
 if(!dir)throw Error('No same-pin workspace '+args.path);
 const key=sub.length?'./'+sub.join('/') : '.';
 let file=typeof m.exports==='string'?(key==='.'?m.exports:undefined):m.exports?.[key];
 if(!file&&key!=='.'){for(const [pattern,value] of Object.entries(m.exports??{})){if(pattern.endsWith('/*')&&key.startsWith(pattern.slice(0,-1))&&typeof value==='string'){file=value.replace('*',key.slice(pattern.length-1));break;}}}
 if(typeof file==='object')file=file.default??file.import??file.require;
 file??=key==='.'?(m.module??m.main??'src/index.ts'):undefined;
 if(!file)throw Error('No same-pin export '+args.path);
 return {path:path.resolve(dir,file)};
});}}]}).catch(()=>process.exit(1));
