#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
python3 -I checks/shift-engine.py
python3 -I checks/shift-engine.py --stands
mkdir -p dist
zsh checks/run.sh build-room-grid
if [[ "${1:-}" == "--room-grid" ]]; then exit 0; fi
if [[ "${1:-}" == "--web" ]]; then
 exec node web/build-web.mjs
fi
mkdir -p checks/out
export ROW_VOICE_DIR="${ROW_VOICE_DIR:-$PWD/voice-clips}"
inline_voice=false
if [[ -f "$ROW_VOICE_DIR/voice.json" ]]; then inline_voice=true; fi
# The Astrodome ships with the north hollow, its first tooth and roaming machines switched on.
dome=(--define:globalThis.ROW_TOOTH=true --define:globalThis.ROW_SW1=true --define:globalThis.ROW_ROAM=true)
for target in mech/trap-entry boot/model-worker earthworker toys/worker ui; do
 "$NODE_PATH/.bin/esbuild" "$target.ts" --define:globalThis.ROW_HOSTED=false --define:ROW_INLINE_VOICE="$inline_voice" '--define:ROW_PACE="quick"' --define:ROW_SHORT=50 "${dome[@]}" --bundle --loader:.glb=binary --loader:.bin=binary --loader:.png=binary --loader:.jpg=dataurl --loader:.html=text --target=es2022 --format=iife --minify --log-level=error --metafile="checks/out/${target:t}.meta.json" --outfile="checks/out/${target:t}.js"
done
# Gzip the embedded workers with the pinned Node, not the host Python: deflate bytes follow the
# zlib build Python links against, so the page hash would change from machine to machine.
node -e 'const z=require("zlib"),fs=require("fs");for(const f of process.argv.slice(1))fs.writeFileSync(f+".gz",z.gzipSync(fs.readFileSync(f),{level:9}))' checks/out/model-worker.js checks/out/earthworker.js checks/out/worker.js
python3 -I - <<'PY'
from pathlib import Path
import base64, json, re
# file:// playback cannot route cross-origin media elements through a Web Audio graph.
# Load the small replay subset as data URLs only when exporting.
assets={f.name:base64.b64encode(f.read_bytes()).decode() for f in sorted(Path("audio").iterdir())
        if f.name.startswith(("cue.reel-a.","sting.win.take1.","sting.lose.take1.","sting.blocked.take1.","sting.tag.take1."))}
Path("audio/export.js").write_text("window.reelMasters="+json.dumps(assets)+";")
d=Path("checks/out")
a=(d/"ui.js").read_text().replace('"__TRAP_BUNDLE__"',json.dumps((d/"trap-entry.js").read_text()))
assert "__TRAP_BUNDLE__" not in a and len(a)>1000000
template=Path("template.html").read_text().replace("/*LOCKER_CSS*/",Path("locker.css").read_text())
assert template.count("/*APP*/")==1
worker=base64.b64encode((d/"model-worker.js.gz").read_bytes()).decode()
tag=f'<script type="text/plain" id="row-boot-worker">{worker}</script>'
earth=base64.b64encode((d/"earthworker.js.gz").read_bytes()).decode()
tag+=f'<script type="text/plain" id="row-earth-worker">{earth}</script>'
toys=base64.b64encode((d/"worker.js.gz").read_bytes()).decode()
tag+=f'<script type="text/plain" id="row-toys">{toys}</script>'
# Ship the checked local takes only with the offline artifact. Hosted assets stay separate.
import os
bank=Path(os.environ["ROW_VOICE_DIR"])
if (bank/"voice.json").is_file():
    rows=json.loads((bank/"voice.json").read_text())["clips"]
    for clip in rows:
        for ext,mime in (("ogg","audio/ogg"),("m4a","audio/mp4")):
            file=clip[ext]
            if Path(file).name!=file or file!=clip["id"]+"."+ext: raise ValueError(file)
            clip[ext]="data:"+mime+";base64,"+base64.b64encode((bank/file).read_bytes()).decode()
    data=json.dumps({"clips":rows},separators=(",",":")).replace("<","\\u003c")
    tag+='<script type="application/json" id="row-voice-bank">'+data+'</script>'
    print("Bundled",len(rows),"recorded voice clips")
# Preserve the existing synchronous worker constructors and injected test fixtures.
# Inflate in parallel before launching the offline page, without network access.
a="""(async()=>{
await Promise.all(["row-boot-worker","row-earth-worker"].map(async id=>{
 const tag=document.getElementById(id);
 const bytes=Uint8Array.from(atob(tag.textContent),c=>c.charCodeAt(0));
 const blob=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).blob();
 const reader=new FileReader();
 tag.textContent=await new Promise((resolve,reject)=>{
  reader.onload=()=>resolve(reader.result.split(",")[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
 });
}));
"""+a+"""
})().catch(error=>{console.error(error);document.body.append("Could not start the Works. "+error.message)});"""
html=template.replace("<script>/*APP*/",tag+"<script>"+re.sub("</script",lambda m:"<\\/"+m[0][2:],a,flags=re.I))
assert tag in html and "/*APP*/" not in html
Path("Right-of-Way.html").write_text(html)
Path("ROW-Quick.html").write_text(html.replace("<title>Right of Way · The Works &amp; Crossdock 8</title>","<title>Right of Way · Quick playtest</title>"))
print("Offline build",len(html.encode()),"bytes")
# ROW_OPEN is the address the page opens at when it has none, for a build that starts in the yard.
start=os.environ.get("ROW_OPEN")
if start:
    tag="<script>if(!location.search)history.replaceState(null,\"\","+json.dumps(start)+")</script></head>"
    assert template.count("</head>")==1
    Path("dist/Across-the-Water.html").write_text(html.replace("</head>",tag,1))
    print("Opens at",start)
PY
