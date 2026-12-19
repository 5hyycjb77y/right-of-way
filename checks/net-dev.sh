#!/bin/zsh
# From the repo root, after build.sh. Use a separate temporary asset root.
set -eu
export PATH="$HOME/tools/node-v22.23.5-darwin-arm64/bin:$PATH"
export WRANGLER_SEND_METRICS=false
export npm_config_registry=http://127.0.0.1:1/
export WRANGLER_LOG_PATH="$PWD/checks/out/net-dev/wrangler.log"
mkdir -p checks/out/net-dev/public
gzip -cn Right-of-Way.html > checks/out/net-dev/public/page.gz
python3 -I - <<'PY'
from pathlib import Path
import json
config=json.loads(Path("server/wrangler.template.jsonc").read_text())
config["vars"]["ROOM_LOCAL"]="1"
config["main"]="../../net-local.ts"
config["assets"]["directory"]="public"
config["assets"]["run_worker_first"]=True
Path("checks/out/net-dev/wrangler.jsonc").write_text(json.dumps(config))
PY
cd checks/out/net-dev
exec "${WRANGLER:?set WRANGLER to a wrangler 4.x binary}" dev --local --ip 127.0.0.1 --port 8791 --inspector-port 9291 --config wrangler.jsonc
