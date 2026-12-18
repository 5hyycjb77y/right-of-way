# SURF/1 · movement preview

SURF/1 is an opt-in movement preview. Classic remains the default. It changes
the fixed-step speed response through game-rule rolling resistance, traction,
grade caps and service/secondary braking values. The referee still checks the
same commanded segment with the same swept-path checker, clearance margin,
obstacle set and witnesses. No building or ground geometry is added or removed.

## Version and replay

- Classic v4 is `right-of-way/4` and has no `options.physics` field. This keeps
  its historical continuation and movement contract intact.
- SURF/1 is `right-of-way/4-surface-1` with
  `options.physics: "surface/1"`. The options object is part of the continuation
  hash, so the selected movement rules participate in every checkpoint.
- Historical `right-of-way/3` saves remain a separate parser dispatch. The
  `replayPhysics(format, physics)` guard accepts it only with no physics field.
  It also accepts the two v4 pairs above and rejects mismatches.

## Terrain and labels

`physics/yard-surface.ts` paints six synthetic, read-only material zones over
Crossdock's existing plan. The tags are not kernel materials or a ground
support model. Unpainted Crossdock yard uses compacted fill; non-yard floors
use a declared-slab concrete tag. Other maps use a generic compacted yard tag
and concrete on declared slabs rather than borrowing Crossdock's coordinate
regions.

At a pose on a unique surface named `Apron`, the local TIN rise/run is projected
onto the crew's heading. Reverse movement flips that signed grade. If the named
surface is absent, ambiguous, or does not cover the pose, grade is the flat game
datum. This port does not substitute the Works haul ramp or Forge TIN for the
Crossdock Apron. `surfaceSnapshot(model, crew)` returns the current surface
label and coefficients without mutation; `lastSurface(crew)` returns the last
SURF step, including regime, slip, material, rolling resistance, grip and grade
basis for HUD hints.

## Values and limits

Rolling-resistance values use Caterpillar's published estimates; material to
zone mappings are game judgement. Grip selections and rough-ground proxies
are game judgement informed by the secondary handbook and OTR table in
[`surf-source/sources.md`](surf-source/sources.md). Driven-axle fractions and
per-rig grade caps remain game rules, even where representative machine
references inform the chosen number. The carried Beacon is only a synthetic
loaded/empty selector; it does not change mass or centre of gravity.

The braking bench uses 13.8 m service and 27.6 m secondary distances at
32 km/h, correcting the source draft's shorter secondary distance. These are
preview tuning inputs, not stopping-distance claims for any Works vehicle or
field condition. A contact, game hold or other safety action can stop movement
outside this model.

Contact material is sampled at the rear-axle plan point, not at each tyre.
Grade samples the named TIN's local plane, not full wheel support. This preview
does not model weather, soil deformation, wheel contact, mass transfer,
powertrain behaviour, rollover, or validated vehicle limits. The balance
cohort is not cleared; the 1,200-match comparison was not run here.

## Checks

**Ran:** `zsh heavy.sh zsh checks/run.sh surface` completes a 360-tick Classic
and a 360-tick SURF/1 preview with the same inputs. It checks the common
`serializeReplay`/`parseReplay` preflight, then compares the fresh replay's
tick-300 checkpoint and final continuation before requiring a byte-exact
re-save. [The result](../results/surface.json) records a 13.800083 m service
stop and a 27.600048 m secondary stop at 32 km/h, plus the ±2.5% heading
projection across the Apron TIN.

`checks/surface.ts` also covers the pure motion bench, material tags, version
pairings and continuation-hash binding. `checks/surface-tape.ts` bundles
successfully as a separate 18,000-tick historical-tape counterfactual, but was
not executed here. No browser frame or 1,200-match balance cohort was run.

The supplied relay files and complete source patch are copied under
[`surf-source`](surf-source/). They are provenance, not v4 implementation
instructions for unrelated modules.
