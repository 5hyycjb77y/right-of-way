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
| certified | The claimed check could not be tied to an engine function. | Not verified | fail |
| certified | Checks whether the whole movement fits, not just where it starts and ends. | `checkSweptPath` | pass |

## Shared yard checks

| Basis | Check | Engine function | Source status |
|---|---|---|---|
| certified | Checks whether a moving part has room to slide. | `checkStraightMove` | pass |
| certified | Checks the full range of the parked digging motion against the modeled ground and obstacles. | `checkPaveMove` | fail |
| certified | The claimed check could not be tied to an engine function. | Not verified | fail |
| certified | Checks whether the line of sight crosses a solid box. | `rayIntersectsAabb` | pass |
| certified | Checks whether the whole movement fits, not just where it starts and ends. | `checkSweptPath` | pass |

## The Works

| Basis | Check | Engine function | Source status |
|---|---|---|---|
| certified | Checks whether the whole movement fits, not just where it starts and ends. | `checkSweptPath` | pass |
| certified | Checks whether a turning part clears nearby objects. | `checkTurnMove` | pass |
| certified | Checks whether a moving part has room to slide. | `checkStraightMove` | pass |
| certified | The claimed check could not be tied to an engine function. | Not verified | fail |
| sampled | The claimed check could not be tied to an engine function. | Not verified | fail |
| certified | Checks the full range of the parked digging motion against the modeled ground and obstacles. | `checkPaveMove` | fail |
| certified | Checks whether the line of sight crosses a solid box. | `rayIntersectsAabb` | pass |
| certified | Checks whether the moving door links clear obstructions. | `checkChainMoveCached` | pass |
