#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export NODE_PATH="$PWD/../../moves-answer/node_modules"
dest=checks/out/rt1b-browser
mkdir -p "$dest"
ui=$(mktemp "$PWD/.rt1b-fixture-XXXXXX.ts")
trap 'rm -f "$ui"' EXIT
python3 -I - "$ui" <<'PY'
from pathlib import Path
import sys
lines=Path("ui.ts").read_text().splitlines()
lines[0]='import {newMatch} from "./checks/rt1b-fixture"; import {idle,type Game} from "./spine/match";'
Path(sys.argv[1]).write_text("\n".join(lines)+"\n")
PY
for target in mech/trap-entry boot/model-worker earthworker; do
  "$NODE_PATH/.bin/esbuild" "$target.ts" --bundle --target=es2022 --format=iife --minify --loader:.glb=binary --log-level=error --outfile="$dest/${target##*/}.js"
done
"$NODE_PATH/.bin/esbuild" "$ui" --bundle --target=es2022 --format=iife --minify --loader:.glb=binary --log-level=error --outfile="$dest/ui.js"
python3 -I - <<'PY'
from pathlib import Path
import base64,json,re
d=Path("checks/out/rt1b-browser")
app=(d/"ui.js").read_text().replace('"__TRAP_BUNDLE__"',json.dumps((d/"trap-entry.js").read_text()))
assert "__TRAP_BUNDLE__" not in app
workers="".join(
    f'<script type="text/plain" id="row-{name}-worker">{base64.b64encode((d/file).read_bytes()).decode()}</script>'
    for name,file in [("boot","model-worker.js"),("earth","earthworker.js")]
)
template=Path("template.html").read_text()
assert template.count("/*APP*/")==1 and template.count("/*LOCKER_CSS*/")==1
template=template.replace("/*LOCKER_CSS*/",Path("locker.css").read_text())
html=template.replace("<script>/*APP*/",workers+"<script>"+re.sub(r"</script",lambda m:"<\\/"+m[0][2:],app,flags=re.I))
assert workers in html and "/*APP*/" not in html
(d/"fixture.html").write_text(html)
assert "/*LOCKER_CSS*/" not in html
print("RT1b fixture offline build",len(html.encode()),"bytes")
PY
