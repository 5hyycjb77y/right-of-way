"""Prepare just the two direct dependencies checked by shift-engine.py."""
import json
import os
from pathlib import Path
import subprocess

def manifest(engine, pin):
    data = subprocess.check_output(["git", "-C", engine, "show", pin + ":package-lock.json"])
    packages = json.loads(data)["packages"]
    result = {}
    for name in ("zod", "@noble/hashes"):
        key = "node_modules/" + name
        item = packages[key]
        if (not item["resolved"].startswith("https://registry.npmjs.org/" + name + "/-/")
                or not item["integrity"].startswith("sha512-")
                or any(item.get(k) for k in ("dependencies", "peerDependencies", "optionalDependencies", "hasInstallScript"))):
            raise ValueError("Review the changed dependency graph for " + name)
        result[key] = {k: item[k] for k in ("version", "integrity", "resolved")}
    return result

def main():
    root = Path.cwd()
    engine = root / "moves-answer"
    packages = manifest(engine, os.environ["SHIFT_SHA"])
    if packages != manifest(engine, os.environ["STAND_SHA"]):
        raise ValueError("First Shift and the stands need different dependencies")
    out = root / "mutinybim-worktrees/moves-in-order"
    out.mkdir(parents=True, exist_ok=False)
    deps = {key[len("node_modules/"):]: val["version"] for key, val in packages.items()}
    project = {"name": "xl-order-deps", "version": "1.0.0", "private": True, "dependencies": deps}
    lock = {"name": project["name"], "version": "1.0.0", "lockfileVersion": 3,
            "requires": True, "packages": {"": project, **packages}}
    (out / "package.json").write_text(json.dumps(project) + "\n")
    (out / "package-lock.json").write_text(json.dumps(lock) + "\n")
    print("Pinned Moves dependencies", deps)

if __name__ == "__main__":
    main()
