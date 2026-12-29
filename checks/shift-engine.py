"""Materialize the reviewed order solver from local Git. Never build from a changing PR checkout."""
from pathlib import Path
import io
import json
import subprocess
import tarfile
import tempfile

pin = '07d7566d310e067aa579b6d90d82e20920c49f75'
root = Path(__file__).resolve().parents[1]
dest = root / 'checks' / 'out' / ('order-' + pin[:9])
engine = root / '../../moves-answer'
review = root / '../../mutinybim-worktrees/moves-in-order'
# The load cell also uses the host fork's static member calculation in SI.
# Pin these inputs, without requiring unrelated work in that checkout to stop.
structural = '2b4b21b94df56fccb876ae29353712f6add1e1a6'
subprocess.run(['git', '-C', engine, 'diff', '--quiet', structural, '--',
                'packages/bim-pack-structural/src/simple-beam.ts', 'packages/bim-units/src'], check=True)
names = ['bim-' + n for n in ('kernel', 'moves', 'lint', 'authorship', 'formula', 'units')]
paths = ['packages/' + n + '/' + p for n in names for p in ('src', 'package.json')]
# Only the two already-installed external libraries are shared. No packages are installed.
links = {'@permitzip/' + n: Path('../../packages') / n for n in names}
for lib, version in [('zod', '4.6.7'), ('@noble/hashes', '2.5.1')]:
    d = (review / 'node_modules' / lib).resolve(strict=True)
    if json.loads((d / 'package.json').read_text())['version'] != version:
        raise SystemExit('Wrong First Shift dependency version for ' + lib)
    links[lib] = d

archive = subprocess.check_output(['git', '-C', engine, 'archive', pin, '--', *paths])
dest.parent.mkdir(parents=True, exist_ok=True)
create = not dest.exists()
base = Path(tempfile.mkdtemp(dir=dest.parent, prefix='order-build-')) if create else dest
with tarfile.open(fileobj=io.BytesIO(archive)) as files:
    for entry in files:
        if entry.isdir():
            continue
        if not entry.isfile() or '..' in Path(entry.name).parts or not entry.name.startswith('packages/'):
            raise SystemExit('Unexpected file in First Shift sources')
        p = base / entry.name
        data = files.extractfile(entry).read()
        if create:
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        elif p.is_symlink() or p.read_bytes() != data:
            raise SystemExit('First Shift source differs from pinned Git object at ' + entry.name)
for name, path in links.items():
    link = base / 'node_modules' / name
    if create:
        link.parent.mkdir(parents=True, exist_ok=True)
        link.symlink_to(path, target_is_directory=True)
    if link.resolve(strict=True) != (link.parent / path).resolve(strict=True):
        raise SystemExit('Wrong First Shift library for ' + name)
if create:
    base.rename(dest)
