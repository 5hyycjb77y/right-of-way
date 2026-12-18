#!/usr/bin/env python3
"""Generate a typecheck config that keeps engine package imports on the source path.

The game imports engine source through ../../moves-answer, a symlink in the local
checkout. Engine package self-imports would otherwise resolve through node_modules
to the symlink target's physical path, giving TypeScript two identities for each
engine type. Reuse the engine's published source-path map, but spell every target
through the same relative ../../moves-answer path as the game's direct imports.
"""

import json
import os
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
ENGINE_PACKAGES = "../../moves-answer/packages"


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("usage: python3 checks/typecheck-config.py OUTPUT.json")

    output_path = Path(sys.argv[1])
    if not output_path.is_absolute():
        output_path = ROOT / output_path
    output_path.parent.mkdir(parents=True, exist_ok=True)

    base = json.loads((ROOT / "tsconfig.json").read_text())
    engine = json.loads((ROOT / ENGINE_PACKAGES / "tsconfig.bim.json").read_text())
    base_paths = base.get("compilerOptions", {}).get("paths", {})
    engine_paths = engine["compilerOptions"]["paths"]

    def absolute_target(base_dir: Path, target: str) -> str:
        # abspath removes ../ components but intentionally does not resolve
        # symlinks: all aliases must retain the path spelling used by the game.
        return os.path.abspath(base_dir / target)

    # The engine's map is relative to its packages directory. Keep the symlink
    # spelling here (as an absolute, checkout-derived path) so it resolves to
    # the same TypeScript file identity as the game's ../../moves-answer/...
    # relative imports. The absolute form also lets this generated config live
    # in TMPDIR rather than adding build debris to the game tree.
    mapped_paths = {
        alias: [
            absolute_target(ROOT / ENGINE_PACKAGES, target)
            for target in targets
        ]
        for alias, targets in engine_paths.items()
    }
    mapped_paths.update({
        alias: [absolute_target(ROOT, target) for target in targets]
        for alias, targets in base_paths.items()
    })

    generated = {
        "extends": str(ROOT / "tsconfig.json"),
        "compilerOptions": {"paths": mapped_paths},
    }
    output_path.write_text(json.dumps(generated, indent=2) + "\n")


if __name__ == "__main__":
    main()
