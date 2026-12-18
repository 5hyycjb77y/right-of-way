"""Check the union of level-zero slabs under every mapped turning apron."""
from pathlib import Path
import json

out = Path(__file__).resolve().parents[1] / "results"
native = json.loads((out / "works.native.json").read_text())
turns = json.loads((out / "turns.json").read_text())
ground = []
for element in native["model"]["elements"].values():
    p = element.get("placement", {})
    if (element["kind"] != "slab" or p.get("levelId") != "works-yard"
            or p.get("vertical") != "top" or p["offsetMm"] != 0):
        continue
    pts = {(v["x"], v["y"]) for v in p["outline"]}
    x, y = zip(*pts)
    assert pts == {(a, b) for a in (min(x), max(x)) for b in (min(y), max(y))}
    ground.append((min(x), min(y), max(x), max(y)))
def overlap(r, s):
    a, b, c, d = r
    e, f, g, h = s
    return max(0, min(c, g) - max(a, e)) * max(0, min(d, h) - max(b, f))
for i, r in enumerate(ground):
    assert not any(overlap(r, s) for s in ground[:i])
aprons = {}
for row in turns["rows"]:
    if row["kind"] == "control-60":
        continue
    # Published bounds are rounded to the nearest mm. Expand outwards
    # one additional mm so the check covers the unrounded corners too.
    bounds = [round(m * 1000) + pad for m, pad in zip(row["apronBoundsM"], (-1, -1, 1, 1))]
    area = overlap(bounds, bounds)
    assert area > 0 and sum(overlap(bounds, slab) for slab in ground) == area, row["caseId"]
    assert row["state"] == row["apronEdgeState"] == "clear"
    entry = aprons.setdefault(row["caseId"], {"boundsMm": bounds, "vehicles": []})
    assert entry["boundsMm"] == bounds
    entry["vehicles"].append(row["vehicleId"])
assert len(aprons) == 104
assert all(len(set(v["vehicles"])) == len(v["vehicles"]) == 6 for v in aprons.values())
report = {"levelSlabs": len(ground), "mappedAprons": len(aprons), "checkedTurns": 6*len(aprons),
          "extraMarginMm": 1, "uncoveredAreaMm2": 0, "aprons": aprons}
(out / "aprons.json").write_text(json.dumps(report, indent=2) + "\n")
print("Covered all", len(aprons), "turning aprons on level pavement")
