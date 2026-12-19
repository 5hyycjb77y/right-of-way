#!/usr/bin/env python3
"""Compare streamed IEEE-754 outputs, never a cryptography workload."""
import argparse, hashlib, json, struct, subprocess, tempfile
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--node', required=True)
p.add_argument('--shell', required=True)
p.add_argument('--historical-node', type=Path, help='Optional X1 native chunk receipts')
args = p.parse_args()
ref = None if args.historical_node is None else json.loads(args.historical_node.read_text())['results']
probe = Path(__file__).with_name('xe-corpus.js').resolve()
names = 'sin cos tan atan atan2 asin acos hypot pow log10'.split()
with tempfile.TemporaryDirectory(prefix='xe-corpus-') as d:
    Left, Right = (str(Path(d) / x) for x in ['node.bin', 'sm.bin'])
    for name in names:
        subprocess.run([args.node, str(probe), name, Left], check=True)
        subprocess.run([args.shell, str(probe), name, Right], check=True)
        count = 0
        first = None
        chunks = [[], []]
        with open(Left, 'rb') as f, open(Right, 'rb') as g:
            for k in range(100):
                a, b = f.read(800000), g.read(800000)
                assert len(a) == len(b) == 800000
                for receipt, blob in zip(chunks, (a, b)):
                    receipt.append(hashlib.sha256(blob).hexdigest())
                if a == b:
                    continue
                for j, (x, y) in enumerate(zip(struct.iter_unpack('>Q', a), struct.iter_unpack('>Q', b))):
                    if x != y:
                        count += 1
                        if first is None:
                            first = (k * 100000 + j, f'{x[0]:016x}', f'{y[0]:016x}')
            assert not f.read(1) and not g.read(1)
        node_check = None if ref is None else ref[name]['chunks'] == chunks[0]
        assert node_check is not False
        evidence = None
        if first is not None:
            i, x, y = first
            l, r = (json.loads(subprocess.check_output([rt, str(probe), name, '--args', str(i)])) for rt in (args.node, args.shell))
            assert l['index'] == r['index'] == i and l['args'] == r['args'] and l['bits'] == x and r['bits'] == y
            evidence = dict(index=i, args=l['args'], node=x, spiderMonkey=y)
        print(json.dumps(dict(fn=name, evaluated=10_000_000, differentBits=count, first=evidence,
                              chunkSize=100000, nodeMatchesX1=node_check, node=chunks[0], spiderMonkey=chunks[1])), flush=True)
