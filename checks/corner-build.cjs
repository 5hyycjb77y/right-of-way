const fs=require("node:fs"),esbuild=require("../../../moves-answer/node_modules/esbuild");
const js=esbuild.buildSync({entryPoints:["checks/corner-play.ts"],nodePaths:[require("node:path").resolve("../../moves-answer/node_modules")],bundle:true,write:false,minify:true,target:"es2022",legalComments:"inline"}).outputFiles[0].text;
fs.mkdirSync("checks/out",{recursive:true});
fs.writeFileSync("checks/out/Turn-Lab.html",fs.readFileSync("checks/corner-play.html","utf8")
 .replace("<!--bundle-->",()=>"<script>"+js.replace(/<\/script/gi,"<\\/script")+"</script>"));
