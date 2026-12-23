# First Crossing 05 · Malahat · handback

Open `Malahat-one-file.html`. Everything is in that one file and it works offline.

You start where the Station 9 ride test left you: on the supplied deck pose, 171 m out, with the swell running. The far gate folds, the shore ramp comes down, the light goes green, and you drive off onto a timber apron and round to a lookout. Nothing steers for you. You can get the approach wrong on purpose, back up, and fix it.

- Keys: W S creep, Shift quicker, A D steer, Space brake, T G lift or drop her far end, 1 to 6 views, P pause and look back, R again.
- Phone: left thumb steers, right thumb creeps, the two small buttons lift or drop her end.
- "Get it wrong" lists eight trials to drive. "Watch it" plays recorded runs, and you can take the wheel in any of them.

## What to run

| Command | What it shows |
|---|---|
| `node tools/repro.cjs` | Same start twice. Today the truck stops on `deck.fargate`. With the adapter it ends up on the apron. |
| `node tools/host-hold.cjs` | The host's own crossing clock, with and without the hold. |
| `node tools/check.mjs` | All 42 checks, about 90 seconds. Add `--write` to regenerate the evidence and replays. |
| `node tools/solids.cjs` | Every far-end solid and surface in world metres. |
| `node tools/corridor.cjs` | Today's pier scenery against the truck's path. |

Node only, nothing to install. `src/core.js` is byte for byte the reference copy.

## Putting it in the host

`adapter/far-end.js` is the whole join. The host keeps its clock, deck, truck and drive law.

```js
const far = new FarEnd();                                   // once, when she docks at 171 m
const { B, green, hold } = far.tick(hostBerth, truck.F, truck.tyres, truck.v);   // every tick
// measure and carry the truck on B, not on hostBerth
const no = far.refuse(from, to, steer);                     // null, or the rule that stopped this step
const why = far.sail();                                     // [] means she may go, else the reasons
```

It costs about 0.03 ms a tick on this Mac. It takes the deck frame from the host every tick and never flips the truck or the pitch. The far terminal is the near one turned half round about the vertical, which is a turn and not a mirror (tested, determinant 1).

### The hold

`berth.ts` pauses for `dwell = 360` ticks at the far end. Green comes at about tick 1,090 on a fair arrival, so today she leaves before the ramp is down.

**Request:** in `sail()`, while the far end returns a `hold`, do not advance `trip`. One line. The deck, swell and tick carry on as they are.

**Release only when all of these are true:**
1. The driver asks. It never goes on a timer.
2. The truck is stopped.
3. All four tyres are on the deck, or all four are on the apron. None on the ramp, none unsupported.
4. No part of the truck is in the gate's sweep or the ramp's.

Then the ramp goes up, the gate shuts, and only after that does the hold drop. I ran this against the sums in `sail()` copied into a script, not against the real `Berth` class.

## Exact replacements

**1. Collision, `core.js:309`.** Remove the single `deck.fargate` box. In its place, four leaves with the ids `deck.fargate.E1 E2 W1 W2`, built by the same `leaves()` as the other two gates. Shut, they stop the truck in the same place as the old box (0 mm apart).

**2. Mesh, `view.js:653–655`.** The two nested loops that draw "far gate, fixed shut" go. Draw the four leaves with the existing `leafMesh`, posed from the same four collision frames. `src/ferry.js` here shows it. The old mesh is still there, and is drawn only when the old box is.

| | East | North | Up |
|---|---|---|---|
| Old box | 497.015 to 503.021 | −770.761 to −770.692 | −4.744 to −3.515 |
| Leaves open, west pair | 496.985 to 497.155 | −770.732 to −769.225 | with the deck |
| Leaves open, east pair | 502.881 to 503.051 | −770.729 to −769.222 | with the deck |

**3. The pier, `inlet-view.ts:139–154`.** It is scenery today and the truck would drive through it. World metres:

| Today | Truck's path | Replace with |
|---|---|---|
| Pier slab, 52 × 13 at E 500 N −783, top U −4.400 | 385 mm into the slab | Lower it to U −4.820 over E 492.0 to 514.3, N −778.549 to −789.300. Leave the rest. |
| Row of piles at N −777, the one at E 500 | in the way | Remove that one. The other six clear by 5 m or more. |
| Shed at E 500, N −784 | in the way | Remove |
| Shed at E 514, N −784 | in the way | Remove. The lookout goes there. |
| Shed at E 486, N −784 | clears by 6.7 m | Keep, now solid |
| Sign at E 500, N −780 | posts clear by 175 and 584 mm | Move behind the back rail, about N −789.7 |
| Dolphins at E 491 and 509 | clear by 7 m | Keep |
| Trees at N −789 to −792 | crowns reach over the apron | Skip them between E 486 and E 520 |

The truck sweeps E 498.24 to 512.61 and N −770.80 to −788.28 past the end of the ferry, on the two recorded runs. Hinge is at N −778.549, level U −4.820. `evidence/solids.json` has every rail, post, kerb and tower.

## What the checks found

42 of 42 pass. "Pass" means the case behaved as described, not that the truck always gets off.

| Case | Result |
|---|---|
| Old fixed gate (negative control) | Stops the truck, nose on the box |
| Truck in the gate's path | Leaves stop half way, then carry on once it backs out |
| Gate open, ramp up | Red. Front axle held 2 mm short of the stop line |
| Green forced on wrongly | Still stopped: by the missing support at the edge, and by a shut gate |
| No landing on the deck | Ramp hangs, never green |
| Ferry 2° crooked | Ramp stays up |
| Up to 1° or 300 mm over | Drivable at every value tried but one. At −1° it stayed red |
| Water ±600 mm, trim left alone | Drives off from −150 to +150 mm. Nose, belly and tail each catch somewhere |
| Water, trim allowed | Can be put right from −550 to +150 mm. At −600, and from +200 up, no trim within ±300 works |
| Arrival height, 24 moments in the swell | 23 clean. One touched by 0.7 mm |
| Straddling the joint for a minute | Tyre owners steady, least gap 19.3 mm, leave refused |
| Drive off to the lookout | No touches. Least 6.1 mm under the nose, 251.9 mm at the side |
| Reverse back aboard and sail home | No touches, truck slid 0.02 mm |
| Random driving, 40 runs, 168,000 ticks | No tyre left unsupported, no wrong sailing |
| Replay and pause | 14 logs repeat to the same hash. 24 look-backs changed nothing |

`evidence/records.json` has the owner of every tyre and the least signed gap, with component, tick, pose and units. A tyre with no surface data reads "not covered", never "clear" or "contact".

## Still blocked

**She drifts off with the truck across the joint.** The toe drops off her deck, and the belly ends up 34 mm into the deck edge. Backing stops after 37 mm. Going forward it gets 3.4 m, then the red light holds it. I left it that way. The page says there is no way out.

*Narrowest fix:* the host must not move the ferry while a tyre is on the ramp. That is the hold above. Nothing on the terminal side can solve it afterwards.

## Worth a look in the shared core

`Run.refuse` in `core.js` only stops a step when *more* tyres lose support than before. So a truck with one wheel already off the edge may keep going. At the far end that let a forced green drive on over the water. Here the rule also keeps 40 mm in hand at each edge. I did not see it bite at the near end, and I did not change `core.js`.

## Made up, not measured

- Terminal level, U −4.820. It is the middle of her far end's swell at the trim she arrives with.
- Hinge position, apron size, rails, shed, bay, sign and everything you see on shore.
- Green limits (1°, 300 mm, and 1.5°, 400 mm to keep it), the 40 mm edge margin and all gate and ramp timings.
- The ramp and frame are copies of the near end's.

The 860 mm hull discrepancy is untouched and plays no part in this.

## Not covered

- The real XL host, its controls and its water. Nobody has integrated this yet.
- A real phone. I used Chrome at phone, tablet and desktop sizes with real touch events, and ran the page in Safari's engine without driving it by hand there.
- Vehicles other than this flatbed, loads, tyre squash, ramp strength, wind, or tide during a trial.
- Between ticks. Contact is checked at each 60 Hz step, not continuously.
- Any real ferry, berth or operating question. This is a toy.

The five docking frames were used for looking only. None are in this package.
