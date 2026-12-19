# Native SOAK-2 gate

SOAK-1 stays unchanged. This companion gate checks fresh valid game inputs using the native simulator and explicit recorded rules. It does not start a server, change default rules, or generate new archive pins.

```sh
zsh checks/run.sh soak-2 all 8000 4
zsh checks/run.sh soak-2 gp-toys,rolling-toys 8007 1 away late
zsh checks/run.sh soak-2 solo-works-off,solo-works-on,solo-bell-off,solo-bell-on 8004 1
zsh checks/run.sh soak-2 xl-heat,xl-heat-watch 8000 1 zero
zsh checks/run.sh soak-2 sweep 8000 25
zsh checks/run.sh soak-2-host 8000 240 2 on
zsh checks/run.sh soak-2-host 8002 240 1 off surface
zsh checks/run.sh soak-2-clock 8000 2000
zsh checks/run.sh soak-2-items-policy
zsh checks/run.sh tape-codec archive
zsh checks/run.sh tape-codec-desk
```

The full cases run until the game completes or the declared horizon. `finish:"plan limit"` and `finish:"harness cap"` differ from a native race finish. On room runs, snapshot/restore is checked per tick with the same plan, including all eight seats and legal all-away/handback sequences where supported. `sweep` assigns one of the seven room versions to each seed by `(seed-8000)%7` and cycles four scenarios by seed; it records 240 ticks per seed and does not claim full matches. The installed-world harness compares selected continuation checkpoints and every ordered event after native JSON replay, but its default 240-tick sample is not a full game.

The output is JSON Lines. To seal compressed shards without losing a partially completed job, one normal approach is a private 25-seed invocation, checking all 25 rows before moving its gzip file into the evidence ledger. An emitted failure row must be retained even when the CLI also exits nonzero. `python3 checks/soak-2-report.py EVIDENCE` refuses to certify incomplete or duplicated seed shards. `--allow-partial` prints an explicitly partial progress report.

The finite number probes sample labeled game state; the stock positive-infinity value for an unbanked Royale last receipt is recognized and counted separately. Existing state receipts are tested for deterministic equality only. The XL comparison is check-only and does not replace the archive format's historical projection.
