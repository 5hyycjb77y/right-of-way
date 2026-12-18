#!/usr/bin/env python3
"""Merge complete single-pair tournament outputs into the normal map report."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any


PAIRS = (
    "flatbed-vs-tender",
    "flatbed-vs-broom",
    "flatbed-vs-reach",
    "flatbed-vs-telehandler",
    "tender-vs-broom",
    "tender-vs-reach",
    "tender-vs-telehandler",
    "broom-vs-reach",
    "broom-vs-telehandler",
    "reach-vs-telehandler",
)
MACHINES = ("flatbed", "tender", "broom", "reach", "telehandler")
ROOT = Path(__file__).resolve().parents[1]


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def load_pair(map_name: str, index: int, expected_pair: str) -> dict[str, Any]:
    path = ROOT / "results" / f"tournament-pair-{map_name}-{index:02}.json"
    with path.open() as stream:
        document = json.load(stream)
    require(document.get("mode") == "tournament", f"{path}: not a tournament result")
    require(document.get("tickLimit") == 18_000, f"{path}: unexpected tick limit")
    require(document.get("deliveryTarget") == 1, f"{path}: unexpected delivery target")
    require(document.get("machines") == list(MACHINES), f"{path}: machine roster/order changed")
    require(len(document.get("results", [])) == 1, f"{path}: expected exactly one map")

    result = document["results"][0]
    require(result.get("map") == map_name, f"{path}: expected map {map_name}")
    require(result.get("scriptId") == "tournament", f"{path}: wrong bot script")
    require(result.get("mode") == "capture-the-beacon", f"{path}: wrong game mode")
    require(result.get("tickLimit") == 18_000, f"{path}: wrong map tick limit")
    require(result.get("deliveryTarget") == 1, f"{path}: wrong map delivery target")
    require(result.get("seedsPerPair") == 2, f"{path}: expected two seeds per pair")
    require(result.get("seedStart") == 0, f"{path}: unexpected seed start")
    require(result.get("machines") == list(MACHINES), f"{path}: map roster/order changed")
    require(len(result.get("pairResults", [])) == 1, f"{path}: expected one pair")

    pair = result["pairResults"][0]
    require(pair.get("pair") == expected_pair, f"{path}: expected pair {expected_pair}")
    require(pair.get("races") == 4, f"{path}: each pair must have four races")
    require(pair.get("seeds") == 2 and pair.get("seedStart") == 0, f"{path}: seed coverage changed")
    require(len(pair.get("rows", [])) == 4, f"{path}: expected two seed and side-swap pairs")
    return document


def merge(map_name: str) -> dict[str, Any]:
    require(map_name in ("works", "crossdock"), "map must be works or crossdock")
    documents = [load_pair(map_name, i, name) for i, name in enumerate(PAIRS)]
    first = documents[0]
    first_result = first["results"][0]
    for document in documents[1:]:
        result = document["results"][0]
        require(document["machines"] == first["machines"], "machine roster changed between pair runs")
        require(result["tuning"] == first_result["tuning"], "tuning changed between pair runs")
        require(result["method"] == first_result["method"], "tournament method changed between pair runs")

    pair_results = [document["results"][0]["pairResults"][0] for document in documents]
    by_rig: dict[str, dict[str, int | float]] = {
        machine: {"games": 0, "wins": 0, "losses": 0, "draws": 0, "points": 0}
        for machine in MACHINES
    }
    for pair in pair_results:
        a = by_rig[pair["rigA"]]
        b = by_rig[pair["rigB"]]
        a["games"] += pair["races"]
        b["games"] += pair["races"]
        a["wins"] += pair["wins"]
        b["losses"] += pair["wins"]
        a["losses"] += pair["losses"]
        b["wins"] += pair["losses"]
        a["draws"] += pair["draws"]
        b["draws"] += pair["draws"]
        a["points"] += pair["wins"] + pair["draws"] / 2
        b["points"] += pair["losses"] + pair["draws"] / 2

    decisions = sum(int(row["wins"]) for row in by_rig.values())
    ties = sum(int(pair["draws"]) for pair in pair_results)
    races = sum(int(pair["races"]) for pair in pair_results)
    total_points = sum(float(row["points"]) for row in by_rig.values())
    per_rig: dict[str, dict[str, int | float | None]] = {}
    for machine in MACHINES:
        row = by_rig[machine]
        per_rig[machine] = {
            **row,
            "winSharePct": int(row["wins"]) / decisions * 100 if decisions else None,
            "pointsSharePct": float(row["points"]) / total_points * 100 if total_points else 0,
            "matchPointPct": float(row["points"]) / int(row["games"]) * 100 if row["games"] else 0,
            "tiePct": int(row["draws"]) / int(row["games"]) * 100 if row["games"] else 0,
        }

    map_result = dict(first_result)
    map_result.update(
        {
            "races": races,
            "decisions": decisions,
            "ties": ties,
            "noDecisions": decisions == 0,
            "pairResults": pair_results,
            "perRig": per_rig,
            "winShareTargetPct": 30,
            "winShareTargetMet": decisions > 0
            and all(
                row["winSharePct"] is not None
                and float(row["winSharePct"]) <= 30 + 1e-9
                and float(row["pointsSharePct"]) <= 30 + 1e-9
                for row in per_rig.values()
            ),
        }
    )
    report = {
        "mode": "tournament",
        "tickLimit": 18_000,
        "deliveryTarget": 1,
        "machines": list(MACHINES),
        "results": [map_result],
        # The original runner only marks the top-level target after both maps.
        "winShareTargetMet": False,
    }
    out = ROOT / "results" / f"tournament-{map_name}.json"
    out.write_text(json.dumps(report, indent=2) + "\n")
    return report


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: python3 checks/merge-tournament.py works|crossdock")
    report = merge(sys.argv[1])
    result = report["results"][0]
    print(f"wrote results/tournament-{result['map']}.json ({result['races']} races)")
