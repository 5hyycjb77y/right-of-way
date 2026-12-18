# Works haul ramp · D19 terrain response

`seedHaul(model)` adds the proposed native `Works Haul Ramp` TIN to the W2B
Works model. The selected path is the 40 ft reach-spreader case; it remains a
single lane and returns to yard grade at both route endpoints. This is a D19
terrain control, not a dispatch route or an equipment-capability certificate.

## Geometry

- Centerline: x = 300 m, y = −30 m to 96 m. Both endpoints are z = 0 m. The
  raised section is y = 0 m to 66 m; each endpoint has a 30 m level approach.
- Native TIN bounds: x = 270.85 m to 329.15 m and y = −55 m to 121 m, leaving
  at least 25 m of surface beyond both route endpoints for the full vehicle
  envelope. The side slopes taper to yard grade at the TIN boundary.
- The 18.3 m lane is 1.5 × the optional 12.2 m 40 ft spreader width. The
  standard 6.1 m spreader requires 9.15 m at the same multiplier; the Broom's
  5.8 m widest working width also fits. The test includes both reach-spreader
  configurations. A transit mixer and the other Works rigs are checked too.
- Crossfall is 2%, falling east, across the 18.3 m deck (366 mm edge-to-edge).
- The 10% maximum rise and descent use 8 m parabolic vertical curves, 8 m
  10% tangents and an 8 m level crest. The summit is 1.6 m above yard grade.
- Each side has a 2 m trapezoidal berm with a 1 m top. At the road edge, its
  height reaches 610 mm where the drop-off exceeds 0.5 m. That height is 50%
  of the largest 1,220 mm tyre represented by current v4 Works wheel geometry.

`HAUL_RAMP` exports the centerline endpoints, TIN/deck bounds, and longitudinal
station elevations so the plan renderer and the Civil harness can read the same
geometry.

## Source tags and limits

- **Grade:** sourced from Queensland RS19 (2019), “typically not exceed 10%.”
  This is a haul-road guideline, not a limit for a particular Works rig. The
  Works-specific R17 design review is still pending.
- **Lane width:** sourced (secondary), RS19 single-lane multiplier 1.5 via the
  Hazview RS19 summary. Spreader dimensions (6.1 m / 12.2 m) are sourced from
  the representative Hyster RS46 technical guide. The design chooses the
  optional 40 ft spreader, so 1.5 × 12.2 m = 18.3 m.
- **Crossfall:** sourced (secondary), RS19 summary range 1–4%; the design uses
  2%.
- **Berm:** sourced from RS19: a trapezoidal berm at least 50% of tyre diameter
  where a drop-off exceeds 0.5 m. Tire diameters are not published in the
  addendum source pack; the 1,220 mm maximum is an explicit game-rule reading
  of current v4 wheel bounds. The derived minimum is 610 mm.

Sources: [Queensland RS19 (2019)](https://www.rshq.qld.gov.au/__data/assets/pdf_file/0008/1453175/recognised-standard-19-mine-roads.pdf),
[RS19 summary via Hazview](https://hazview.com/mine-road-design-calculator/),
[Hyster RS46 Series technical guide](https://dev.hyster.com/4a4983/globalassets/coms/hyster/emea/documents/trucks-literature/container-handlers/rs46/3990525-rs46-f222-tg-rev07-en-low-res.pdf).

## What the checks establish

`checks/haul.ts` checks the native TIN's sampled centerline grade (including its
10% tangent), then runs all eight Works rig configurations through the plan
envelope in both directions. It also samples the production `worksElevation`
adapter at 1 m steps for a loaded flatbed with its source crate and a loaded
transit mixer with an 8 m³ batch. Each load is checked uphill and downhill from
both yard approaches, using the posed cargo envelope; all four routes reach
the 1.6 m crest and return to grade. `results/haul-works.json` records the
drive and grade samples. `checks/haul-civil.ts` checks the terrain against all
five Civil presets on the same serialized model.

These are model geometry, plan sweep and post-step height checks. Cargo is
represented by geometry, not simulated mass or center of gravity. They do not
prove tyre contact, traction, braking, rollover stability, loaded gradeability
or cross-slope vehicle dynamics. Civil's five preset vehicles also remain
different from the Works rigs, as D19 notes.
