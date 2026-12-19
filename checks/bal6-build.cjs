const esbuild=require("esbuild"),fs=require("node:fs"),path=require("node:path"),z=require("node:zlib");
const arm=path.resolve("arms",process.argv[2]);
const gameOnly={name:"isolated-arm-overlay",setup(build) {
  build.onResolve({filter:/^\./},args=>{
    if (!args.resolveDir.startsWith(arm)) return;
    const p=path.resolve(args.resolveDir,args.path);
    if (!p.startsWith(arm+path.sep)) return;
    for(const x of [p,p+".ts",p+".js",p+".json",p.endsWith(".js")&&p.slice(0,-3)+".ts",path.join(p,"index.ts")].filter(Boolean)){
      if(fs.existsSync(x)&&fs.statSync(x).isFile())return {path:x,namespace:"bal-arm"};
    }
  });
  build.onLoad({filter:/.*/,namespace:"bal-arm"},args=>{
    return {contents:fs.readFileSync(args.path),resolveDir:path.dirname(args.path),
      loader:path.extname(args.path).slice(1)};
  });
}};
(async()=>{
 const out=await esbuild.build({entryPoints:[path.join(arm,"checks",process.argv[3]??"bal6.ts")],bundle:true,
  minify:true,platform:"node",format:"cjs",write:false,logLevel:"warning",plugins:[gameOnly]});
 fs.writeFileSync(((process.argv[4]??process.argv[2])+".cjs.gz"),z.gzipSync(out.outputFiles[0].contents,{level:1}));
})().catch(e=>{console.error(e);process.exit(1)});
