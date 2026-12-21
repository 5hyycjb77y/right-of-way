const ts=require("typescript"),path=require("node:path"),fs=require("node:fs");
const config=ts.readConfigFile("tsconfig.json",ts.sys.readFile);
const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,process.cwd());
const host=ts.createCompilerHost(parsed.options);
const real=file=>{try{return fs.realpathSync(file)}catch{return file}};
const cache=ts.createModuleResolutionCache(process.cwd(),host.getCanonicalFileName,parsed.options);
host.resolveModuleNames=(names,from)=>names.map(name=>{
 const mod=ts.resolveModuleName(name,from,parsed.options,host,cache).resolvedModule;
 return mod&&{...mod,resolvedFileName:real(mod.resolvedFileName)};
});
const program=ts.createProgram(parsed.fileNames.map(real),parsed.options,host);
const errors=[...parsed.errors,...ts.getPreEmitDiagnostics(program)];
console.log(ts.formatDiagnostics(errors,host));console.log(errors.length+" diagnostics");process.exitCode=errors.length?1:0;
