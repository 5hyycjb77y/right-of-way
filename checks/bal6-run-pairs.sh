#!/usr/bin/env bash
# Run from a fresh dedicated directory. Supply the pinned Node executable and the two compiled bundles.
set -euo pipefail
node=$1; bal4=$2; bal5=$3; parallel_slots=${4:-2}
mkdir -p ledger
for seed in $(seq 5000 5 5395); do
  printf '%s %s\n' bal4 "$seed"
  printf '%s %s\n' bal5 "$seed"
done | xargs -n2 -P "$parallel_slots" bash -c '
  set -euo pipefail
  node=$0; bal4=$1; bal5=$2; label=$3; seed=$4;
  dst=ledger/"$label-$seed.jsonl.gz";
  if test -f "$dst"; then gzip -t "$dst"; exit 0; fi;
  bundle=$bal4; if [[ $label == bal5 ]]; then bundle=$bal5; fi;
  part="$dst.part.$BASHPID"; trap '\''rm -f "$part"'\'' EXIT;
  "$node" ./checks/bal6-load.cjs "$bundle" "$label" "$seed" "$((seed+5))" | gzip -1 > "$part";
  test "$(gzip -dc "$part" | wc -l)" -eq 20;
  mv -n "$part" "$dst";
' "$node" "$bal4" "$bal5"
python3 checks/bal6-report.py ledger/*.jsonl.gz > bal6-report.json
