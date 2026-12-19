# How the referee works

Certified means the game asked the modeled engine for a verdict; sampled means it tried selected moves and did not prove every possible move. Neither is approval for a real machine or job site. A flagged source means the game has not substantiated that label with a traceable call.

## Beacon / Yard Tag

| Basis | Check | Engine function | Source status |
|---|---|---|---|
| sampled | Checks whether the whole movement fits, not just where it starts and ends. | `checkSweptPath` | pass |
| certified | The claimed check could not be tied to an engine function. | Not verified | fail |
| certified | Checks how much of the survey beam passes through the scene. | `rayTransmittance` | pass |

## Crossdock / Commissioning

| Basis | Check | Engine function | Source status |
|---|---|---|---|
| certified | Checks whether the line of sight crosses a solid box. | `rayIntersectsAabb` | pass |
| certified | Checks whether the moving door links clear obstructions. | `checkChainMoveCached` | pass |
| certified | Checks whether the whole movement fits, not just where it starts and ends. | `checkSweptPath` | pass |

## Shared yard checks

| Basis | Check | Engine function | Source status |
|---|---|---|---|
| certified | Checks whether a moving part has room to slide. | `checkStraightMove` | pass |
| certified | Checks the full range of the parked digging motion against the modeled ground and obstacles. | `checkPaveMove` | fail |
| certified | Checks whether a turning part clears nearby objects. | `checkTurnMove` | pass |
| certified | Checks whether the line of sight crosses a solid box. | `rayIntersectsAabb` | pass |
| certified | Checks whether the whole movement fits, not just where it starts and ends. | `checkSweptPath` | pass |

## The Works

| Basis | Check | Engine function | Source status |
|---|---|---|---|
| certified | Checks whether the whole movement fits, not just where it starts and ends. | `checkSweptPath` | pass |
| certified | Checks whether a turning part clears nearby objects. | `checkTurnMove` | pass |
| certified | Checks whether a moving part has room to slide. | `checkStraightMove` | pass |
| certified | The claimed check could not be tied to an engine function. | Not verified | fail |
| certified | Checks the full range of the parked digging motion against the modeled ground and obstacles. | `checkPaveMove` | fail |
| certified | Checks whether the line of sight crosses a solid box. | `rayIntersectsAabb` | pass |
| certified | Checks whether the moving door links clear obstructions. | `checkChainMoveCached` | pass |

## Provenance conventions and remaining holds

A reference is to a called checker, not a label copied into a status row. Imported engine definitions are tied to the pinned source bytes; TypeScript declarations resolve the source symbol, and the real implementation must exist at its cited line. Typed adapters, returned controls and positional callbacks can forward receipts. Closed formatters are scanned for the bases their callers actually supply. HUD fields can forward a prior witness from the resolved writer. These checks trace source bindings, not an assertion that arbitrary runtime inputs took a path.

The confinement referee is a **local** configuration-space proof. The proposed receipt should name `local:mech/trap.ts:130#proveTrap` as the checker and `bim-lint/src/geometry/swept-path.ts:1040#checkSweptPath` as the parked-pose/escape input. The local flood uses local `sureOverlap` and pinned interval arithmetic; it never calls the engine-private `sureOverlap` at line 569. Similarly named code is not a valid attribution.

Source-only known red entries, intentionally not suppressed:

- Both dig refusal implementations need `checkPaveMove` at `move-pave.ts:93`; the final comparison keeps these out of the source-only patch because generated refusal bytes explicitly change.
- The belt needs verdict-dependent `checkStraightMove` (`moves.ts:291`) or `checkTurnMove` (`:425`), not a generic file reference.
- D13’s timed crossing wrapper forwards straight train and turn gate receipts; D18’s transfer wrapper forwards straight move receipts. Preserve the witness kind when rendering the diagnostic instead of attributing the scheduling rule itself to the engine.
- D14’s haul call is a swept-path check (`geometry/swept-path.ts:1040)); its discharge call follows the separate certified straight cargo motions (`moves.ts:291`).

The direct positive and negative tests establish the gate’s scope, not all possible JavaScript data-flow or any real-world permission. Integrate the optional aggregate gate last, after adopting the separately reviewed receipt patch and replaying any affected release tapes without re-pinning old data.
