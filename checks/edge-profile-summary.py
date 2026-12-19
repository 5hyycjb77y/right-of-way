#!/usr/bin/env python3
"""Map Node CPU profile sample locations through the matching esbuild .map."""
import argparse, collections, json, pathlib

ap = argparse.ArgumentParser()
ap.add_argument("source_map")
ap.add_argument("profiles", nargs="+")
a = ap.parse_args()
sm = json.loads(pathlib.Path(a.source_map).read_text())
digits = {c: i for i, c in enumerate("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/")}

def vlq(s):
    n = shift = 0
    for c in s:
        v = digits[c]
        n |= (v & 31) << shift
        if v & 32:
            shift += 5
        else:
            yield -(n >> 1) if n & 1 else n >> 1
            n = shift = 0

src = line = col = 0
table = []
for row in sm["mappings"].split(";"):
    out = []
    gcol = 0
    for field in row.split(","):
        if not field:
            continue
        seq = list(vlq(field))
        gcol += seq[0]
        if len(seq) > 1:
            ds, dl, dc = seq[1:4]
            src += ds
            line += dl
            col += dc
            out.append((gcol, sm["sources"][src], line + 1, col + 1))
    table.append(out)

def output(u):
    # Keep project-relative origins and upstream package seams; no host paths.
    p = u.replace("\\", "/")
    for marker in ("moves-answer/", "engine/packages/", "right-of-way/"):
        if marker in p:
            return ({"moves-answer/":"Moves/","engine/packages/":"Moves/packages/"}.get(marker,"")) + p.split(marker)[-1]
    while p.startswith("../"):
        p = p[3:]
    if p.startswith(("/","workspace/","tmp/","home/")):
        for marker in ("packages/", "node_modules/"):
            if marker in p:
                return marker + p.split(marker)[-1]
        return p.split("/")[-1]
    return p

def locate(frame):
    u, l, c = frame.get("url", ""), frame["lineNumber"], frame["columnNumber"]
    if u.endswith("edge-budget.cjs") and 0 <= l < len(table) and table[l]:
        row = table[l]
        x = next((x for x in reversed(row) if x[0] <= c), row[0])
        return f"{output(x[1])}:{x[2]}:{x[3]}"
    return f"{output(u)}:{l + 1}:{c + 1}" if u else None

def summarize(file):
    p = json.loads(pathlib.Path(file).read_text())
    byid = {r["id"]: r for r in p["nodes"]}
    ids = p.get("samples", [])
    cs = collections.Counter(ids)
    wall_us = sum(p.get("timeDeltas", []))
    grouped = collections.Counter()
    for nid, n in cs.items():
        x = byid[nid]["callFrame"]
        grouped[(x["functionName"] or "(anonymous)", locate(x))] += n
    return {"profile": pathlib.Path(file).name, "samples": len(ids), "wallUs": wall_us,
            "top": [{"name": name, "source": loc, "samples": n, "pctOfAll": round(n * 100 / len(ids), 3)}
                    for (name, loc), n in grouped.most_common(25)]}
print(json.dumps([summarize(p) for p in a.profiles], indent=2))
