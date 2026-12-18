# Match contract v2

The baseline is ../right-of-way/spine/contract.ts at the BIG1 handoff. See spine/contract.ts and spine/history.ts for the executable types and digest.

| v1 → v2 | Why |
| --- | --- |
| Pose XY and degrees → Point XYZ, h and level | Keep upstairs walkers out of ground collisions. |
| cab → cab and cabX | Eye height and the forward offset from the axle have different axes. |
| Button alone → Input.action paper, elementId, slot, open, raise and crank | Replay can locate a markup or actuator without mouse state. |
| No shared sight → sight with purpose, beam and transmission | Steel is opaque to both survey and work-light queries. D5 illumination remains pending. |
| onAction gains input and accepted Shot | Cooldown and the nearest obstruction determine the actual clipped segment. |
| vehicleFor hook | Feed posed mast geometry to the mover. |
| Match gains state, scores, rng, last, seq and inputs | Keep timers, poses, loading dwell, pending pings, held controls, bot choices and hub order with the match. |
| workerResults + replay mode | Acceptance tick, snapshot key, verdict and work can be replayed without consulting a clock. |
| LogEntry gains tagOut, stallDrop, shot, work and seq | Separate game scoring from sampler and checker evidence. |
| Async step and apply bound to one match | A following action sees the sequenced edit. |
| Serialized modeState and crew zones | Preserve mode and floor or annex membership. The local yard keeps all geometry loaded. Every client receives every pose. |
| Three input ticks per packet | The local referee runs at 60 Hz. Every third tick a loopback checks wire order and the hub fans out the roster at 20 Hz. |
| Earthwork action | The dig timer and accepted command are recorded. Recheck the surveyed ground and registries on completion. A sheet-only markup may arrive while the bucket is in motion. |
| Mode events | Log entries share a match-wide ordinal. Mode evidence uses that same ordinal. Model edits still have their own synchronization sequence. |
| Equipment and power | Use an explicit open, raise or power value for an idempotent setting. The keyboard toggles by omitting the value. The two landing gates interlock with platform travel. |
| Toy scheduler | The cursor, slot deadlines and admission decisions are saved alongside the accepted poses of each joint. |
| Model sha plus continuation digest | Canonical model data alone cannot detect changed timers or buttons. Encode sorted maps and preserve signed zero. |

Use certified, sampled and game-rule for displayed calls. The host decides outcomes. The v0.3 save format records the roster, inputs, accepted worker results, events, checkpoints and final state digest. Chrome saves can be checked in Node with the replay runner.
