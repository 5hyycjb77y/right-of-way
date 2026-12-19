const fs=require("node:fs"), z=require("node:zlib"), Module=require("node:module"),path=require("node:path");
const bundle=path.resolve(process.argv.splice(2,1)[0]);
try{const mod=new Module(bundle,module);mod.filename=bundle;mod.paths=module.paths;mod._compile(z.gunzipSync(fs.readFileSync(bundle)).toString("utf8"),bundle);}
catch(e){process.stderr.write(String(e.stack)+"\n");process.exitCode=1}
