// A workspace mirror can expose one kernel twice, once via ../../../moves-answer
// and once via npm package links. Canonicalize the mirror before TS applies
// module augmentation. No filters on diagnostics, no emission or transpiling.
const ts=require("typescript"), fs=require("node:fs"), path=require("node:path");
const config=ts.getParsedCommandLineOfConfigFile("tsconfig.json",{},{
  ...ts.sys,onUnRecoverableConfigFileDiagnostic(d){throw new Error(ts.flattenDiagnosticMessageText(d.messageText,"\n"))}
});
const alias=path.resolve("../../../moves-answer")+"/", real=fs.realpathSync("../../../moves-answer")+"/";
const host=ts.createCompilerHost(config.options);
const physical=file=>file.startsWith(alias)?real+file.slice(alias.length):file;
const cache=ts.createModuleResolutionCache(process.cwd(),host.getCanonicalFileName,config.options);
host.resolveModuleNameLiterals=(names,from,redirect,options)=>names.map(({text:name})=>{
  const result=ts.resolveModuleName(name,from,options,host,cache,redirect);
  const mod=result.resolvedModule;
  if(!mod)return result;
  return {...result,resolvedModule:{...mod,resolvedFileName:physical(mod.resolvedFileName)}};
});
const program=ts.createProgram(config.fileNames.map(physical),config.options,host);
const errors=[...config.errors,...ts.getPreEmitDiagnostics(program)];
if(errors.length){process.stderr.write(ts.formatDiagnostics(errors,host)); process.exitCode=1;}
