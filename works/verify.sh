#!/bin/zsh
# Use the engine checkout's installed dependencies and the shared two-slot limiter.
set -euo pipefail
cd "${0:A:h}"
mkdir -p results
echo "Checking the module with strict TypeScript"
zsh run.sh types
# Publish reports locally only after both the checker and the JSON parser
# succeed. A failed check leaves the previous successful capture intact.
capture() {
  local name="$1" temp
  shift
  echo "Checking $name"
  temp=$(mktemp "results/.$name.XXXXXXXX")
  if zsh run.sh "$@" > "$temp" && python3 -m json.tool "$temp" >/dev/null; then
    mv "$temp" "results/$name.json"
  else
    echo "Failed $name. Partial output is at $temp." >&2
    return 1
  fi
}
for check in world corners ifc rules spatial seats port-compact port interlock trips network turns access parity schedule terrain-proof rail batch delivery bay-cache toys workspaces; do
  capture "$check" "$check"
done
capture drive-lanes drive --lanes-only
python3 checks/aprons.py
capture drive-v2-control drive --original
capture drive drive
capture traffic traffic
capture combined combined
python3 checks/performance.py
zsh run.sh plan
zsh run.sh atlas
python3 -c 'from xml.etree import ElementTree as ET; assert ET.parse("results/Works-plan.svg").getroot().tag=="{http://www.w3.org/2000/svg}svg"'
echo "The Works checks completed"
