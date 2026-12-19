# Tape doctor: find the first divergent tick

One command replays two sides of a match, finds the first tick where they split, shows which crew and which field moved, and names the likely cause.

## Run it

```sh
zsh checks/run.sh tape-doctor <tapeA> [<tapeB> | --live] [--sig]
# after the first run the bundle is at checks/out/tape-doctor.cjs:
node checks/out/tape-doctor.cjs <tapeA> [<tapeB> | --live] [--sig]
```

- **Two tapes:** compares their recordings, replays both here and walks to the first tick where the replays differ.
- **One tape, or `--live`:** replays the tape here and checks it against its own recording.
- **`--sig`:** prints both sides' math signature, one line per X1 probe, with an arrow on any probe that differs.

Exit code: 0 for no split, 1 for a split, 2 for a usage or load error.

## Which tapes

Every tape kind on `87b39cf`. The doctor recognises each by its shape.

| Tape | Example |
|---|---|
| GP with or without items (`row/works-pit-1`) | `checks/fixtures/prix.json.gz+checks/fixtures/prix-ticks.json.gz`, `Finish.json+checks/fixtures/items-ticks.json.gz` |
| Room tapes `row-gp/1`, `/2`, `/3` | `checks/fixtures/net-original-v1.json.gz`, `checks/fixtures/net-away-v2.json.gz`, `checks/out/net2/away.json` |
| Room tapes `row-rolling/1`, `/2` | `checks/out/rolling/four.json` |
| Royale Classic and Driven traces | `proof/node.json`, `proof/driven-node.json`, `proof/all-node.json.gz#7` |
| Driven 60 Hz clip | `proof/driver.json` |
| Works XL rows | `checks/fixtures/xl-chrome.gz` (all 15 rows) or `checks/fixtures/xl-chrome.gz#3` |

- **`a+b`** adds a per-tick trace to a GP tape. Without one, only the final hash is checked.
- For GP tapes with items, `itemRules: 2` selects `last-gate`. Version 1 and tapes without a version, including `Finish.json`, use `archive-items1`. The doctor rejects other versions.
- **`file#n`** picks one record from a corpus. Without it, each record is compared in turn and the doctor stops at the first split.

## Reading the report

```
FIRST DIVERGENT TICK 10  (checkpoints 0..60, walked tick by tick)
fields that differ at tick 10: 4
  crew 0 (reach) · mm: 1.25 vs 0
  crew 0 (reach) · speed: 75 vs 0
CAUSE: input
  inputs differ first at tick 10: {"keys":[1,1],"idle":0} vs {"keys":[0,1],"idle":0}
```

- **Fields:** for GP and room races, these are exactly the fields that `Race.fingerprint()` hashes, with names. Under `extra` are the runner numbers that `fingerprint()` leaves out, such as `pace` and `input`. For Royale, Driven and Rolling, the fields are the whole match object that `hash()` digests. For XL, they are the numbers that the XL trace mixes. When two numbers are under a million ulps apart, the distance is shown.
- **Cause:** the doctor checks the causes in this order.
  - **rules:** the headers differ (plan `version`, `rules`, `config`, item policy), or the headers match but the two sims start in different states, which points to a constructor default.
  - **input:** the inputs differ at or before the split tick. The report gives the tick, the seat's keys and `idle`.
  - **state:** a snapshot taken at the last checkpoint before the split, or at a catch-up, does not restore every field. The report names the lost fields.
  - **math:** none of the above. The report prints both signatures. If the probes match, the drift is in a Math function outside the probe set, or on the machine that wrote the tape.
- **A side that throws:** the throw becomes that side's state, and its tick is the split.

## How it finds the tick

Each side is hashed every 60 ticks and at its end, and checked against its own recording. The first checkpoint where the pair differs closes a window. Where the sim has snapshots (GP rooms, Rolling, Royale, Driven), both sides restore the checkpoint before the window and walk it one tick at a time. Each restore is checked against that checkpoint's own field view first. A restore that doesn't match is reported as state, and that side replays from tick 0 instead. Sims without snapshots (solo GP, XL) replay from tick 0.

## Across two machines

You can't rebuild the other machine's state from its hashes. Instead, dump the field view on each machine and diff the two dumps:

```sh
node checks/out/tape-doctor.cjs tape.json --dump 454 > mac.json      # on one machine
node checks/out/tape-doctor.cjs tape.json --dump 454 > linux.json    # on the other
node checks/out/tape-doctor.cjs mac.json linux.json                 # field-by-field diff
```

## Test-only shims (side B only)

- **`--shim math:<fn>[:<fromTick>]`:** flips the lowest mantissa bit of every finite `Math.<fn>` result once side B reaches that tick. The flip is exactly 1 ulp.
- **`--shim snapshot-drop:<field>`:** deletes one field from every snapshot side B writes. It implies `--catch-up 120` unless you give another tick.
- **`--catch-up <tick>`:** side B restores a snapshot at that tick and plays on, as a room client does.

Shims swap `globalThis.Math` only while side B's sim code runs, and they filter snapshots on the way out. They never touch a pinned file.

## The proofs

`zsh checks/run.sh tape-doctor-proofs [kinds|proofs|all]` runs the doctor on every tape kind (no split expected) and on the four known splits. It writes derived tapes and a gzipped ledger to `checks/out/tape-doctor/`. Set `TD_TRIG=0` to skip the five-minute trig sweep.
