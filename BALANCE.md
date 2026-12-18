# Vehicle balance

The tournament compares every unordered pair of the five garage rigs on each
map. Each pair runs two seeds, once in each side assignment: 40 races and 16
games per rig per map. Matches stop at the first beacon delivery or 18,000
ticks. A win is one point, a tie is half a point, and a loss is zero.

**Win share** is a rig's wins divided by all decisive wins; ties are excluded.
**Points share** is its match points divided by all match points; ties count as
half points. The balance target caps both measures at 30% for every rig on
each map. These are small deterministic samples, so the shares describe this
authored bot and these paired seeds; they are not a general vehicle-performance
claim.

## Tuning and geometry

Speed, acceleration, and laser reach are game rules in [balance.ts](balance.ts).
Steering is not a game balance knob: four machines derive their angle from the
representative sourced outer-tyre turning circle and the referee's one-degree
lock margin. The broom uses its sourced outer radius with a game-rule
wheelbase and chassis-width offset. The tender retains 45° as a game-rule value.
The reconstruction is checked in [checks/balance.ts](checks/balance.ts).

| Rig | Speed (mm/s) | Acceleration (mm/s²) | Steering | Outer turn basis |
| --- | ---: | ---: | ---: | --- |
| Flatbed | 8,000 | 4,000 | 45.960° | Sourced 7,840 mm; offset 1,050 mm |
| Tender | 8,400 | 4,800 | 45.000° | Game rule; no published radius |
| Broom | 8,300 | 4,500 | 41.104° | Sourced 8,755 mm; game-rule wheelbase and 1,250 mm chassis offset |
| Reach stacker | 8,400 | 4,500 | 60.203° | Sourced 8,420 mm; offset 2,001.5 mm |
| Telehandler | 7,600 | 4,000 | 68.215° | Sourced 3,940 mm; width proxy offset 1,180 mm |

## Original tournament baseline

These copied results use the original machine geometry and original speed
settings. They explain the balance work; they are not measurements of the
Addendum 2 geometry.

| Map | Rig | Wins / losses / ties | Win share | Points share |
| --- | --- | ---: | ---: | ---: |
| Works | Flatbed | 16 / 0 / 0 | 43.24% | 40.00% |
| Works | Tender | 3 / 12 / 1 | 8.11% | 8.75% |
| Works | Broom | 7 / 6 / 3 | 18.92% | 21.25% |
| Works | Reach stacker | 2 / 14 / 0 | 5.41% | 5.00% |
| Works | Telehandler | 9 / 5 / 2 | 24.32% | 25.00% |
| Crossdock | Flatbed | 2 / 2 / 12 | 25.00% | 20.00% |
| Crossdock | Tender | 0 / 1 / 15 | 0.00% | 18.75% |
| Crossdock | Broom | 0 / 2 / 14 | 0.00% | 17.50% |
| Crossdock | Reach stacker | 0 / 2 / 14 | 0.00% | 17.50% |
| Crossdock | Telehandler | 6 / 1 / 9 | 75.00% | 26.25% |

Original measurements are retained in
[tournament-baseline-works.json](results/tournament-baseline-works.json) and
[tournament-baseline-crossdock.json](results/tournament-baseline-crossdock.json).

## Revised speeds before sourced geometry

This comparison applies the current speed and acceleration table while the
machines still had their earlier geometry. The full pair-by-pair JSON is kept
in [Works](results/tournament-pre-geometry-works.json) and
[Crossdock](results/tournament-pre-geometry-crossdock.json).

| Map | Rig | Win share | Points share |
| --- | --- | ---: | ---: |
| Works | Flatbed | 20.00% | 16.25% |
| Works | Tender | 26.67% | 28.75% |
| Works | Broom | 23.33% | 25.00% |
| Works | Reach stacker | 30.00% | 30.00% |
| Works | Telehandler | 0.00% | 0.00% |
| Crossdock | Flatbed | 28.57% | 22.50% |
| Crossdock | Tender | 0.00% | 15.00% |
| Crossdock | Broom | 0.00% | 16.25% |
| Crossdock | Reach stacker | 0.00% | 13.75% |
| Crossdock | Telehandler | 71.43% | 32.50% |

## Addendum 2 geometry tournament

| Map | Rig | Wins / losses / ties | Win share | Points share |
| --- | --- | ---: | ---: | ---: |
| Works | Flatbed | 5 / 9 / 2 | 15.15% | 15.00% |
| Works | Tender | 8 / 1 / 7 | 24.24% | 28.75% |
| Works | Broom | 9 / 5 / 2 | 27.27% | 25.00% |
| Works | Reach stacker | 10 / 3 / 3 | **30.30%** | 28.75% |
| Works | Telehandler | 1 / 15 / 0 | 3.03% | 2.50% |
| Crossdock | Flatbed | 2 / 3 / 11 | **33.33%** | 18.75% |
| Crossdock | Tender | 0 / 1 / 15 | 0.00% | 18.75% |
| Crossdock | Broom | 0 / 1 / 15 | 0.00% | 18.75% |
| Crossdock | Reach stacker | 0 / 1 / 15 | 0.00% | 18.75% |
| Crossdock | Telehandler | 4 / 0 / 12 | **66.67%** | 25.00% |

The Works run has 40 races, 7 ties and 33 decisive results. Its reach stacker
win share is 30.30%, just above the 30% target; the map-level target is
therefore **not met**. Its point share is 28.75%. The speed and acceleration
table stayed fixed while the geometry was applied. The full result and the ten
four-race pair outputs are retained in
[tournament-works.json](results/tournament-works.json) and
`results/tournament-pair-works-*.json`.

The first geometry Crossdock run is preserved as a pre-leaf measurement in
[tournament-pre-leaf-crossdock.json](results/tournament-pre-leaf-crossdock.json).
After the 1,300 mm bay leaf adjustment, Crossdock has 40 races, 34 ties and 6
decisive results. The flatbed and telehandler win shares exceed 30%, so its
map-level target is **not met**; every point share is at or below 25%. The final
result and its ten pair outputs are retained in
[tournament-crossdock.json](results/tournament-crossdock.json) and
`results/tournament-pair-crossdock-*.json`. Each map report was assembled from
all ten complete pair outputs with [merge-tournament.py](checks/merge-tournament.py);
the full 40-race coverage, seeds and side swaps are unchanged.

The combined tuning does **not** meet the 30% win-share cap on either map. The
large baseline flatbed and telehandler outliers are lower on their original
problem maps, but the reach stacker now slightly exceeds the Works cap, while
flatbed and telehandler exceed the Crossdock cap. The recorded geometry and
speed settings remain as measured; these figures are reported without claiming
a pass.
