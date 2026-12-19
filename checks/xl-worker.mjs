// After the room-grid build, run from each checkout with this same script.
// Use esbuild directly so the measurement cannot publish anything.
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {gzipSync} from "node:zlib";
const lib=resolve("../../moves-answer/node_modules");
const esbuild=createRequire(resolve(lib,"_resolver.js"))("esbuild");
const report={esbuild:esbuild.version};
for(const minify of [false,true]){
 const output=esbuild.buildSync({entryPoints:["server/worker.ts"],nodePaths:[lib],write:false,bundle:true,
  format:"esm",platform:"browser",target:"es2022",external:["cloudflare:*"],minify,metafile:true});
 const bytes=output.outputFiles[0].contents;
 if(Object.keys(output.metafile.inputs).some(f=>/three\.module|works-xl\/(screen|scene|hud|room-view)\.ts/.test(f)))
  throw Error("Worker includes a renderer");
 report[minify?"minified":"unminified"]={raw:bytes.length,gzip:gzipSync(bytes,{level:9}).length};
}
console.log(JSON.stringify(report,null,2));
