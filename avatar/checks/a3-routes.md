# A3 · wheelchair routes, refereed by checkSweptPath

Generated 2026-12-18T18:00:10.536Z by `zsh avatar-src/a3.sh` · about 12643 checker calls · 25.4 s.

Labels: **certified** = a checkSweptPath result · **sampled** = a search over spots or strategies · **game rule** = a modelling choice · **read** = from a standard or source file.

First contact is the bisected first touch (the longest Clear prefix, to 0.5 mm, then the pairs that lose clearance just past it). The checker's own `firstContact` is a witnessed contact pose, often the segment's end; it is in the JSON as `checkerWitness`.

## Route table

| id | route | state | first contact (layer · obstacle @ route mm) | least clearance | label |
|---|---|---|---|---|---|
| R1 | D1 head-on, outside → crew room | Clear | — | 87.5 mm to D1 · leaf (open 90°) | certified |
| R2a | D1 along the wall 450 mm off the face, spin, through | **Blocked** | chair · footplate · D1 · jamb (latch side); occupant · knees and feet · D1 · jamb (latch side) (+2 more) @ 1861.9 | — | certified |
| R2b | D1 along the wall 625 mm off the face, spin, through | Clear | — | 10.3 mm to D1 · jamb (latch side) | certified + sampled |
| R3.1l | turn round (180° spin left) · crew room centre | Clear | — | 242.7 mm to D1 · leaf (open 90°) | certified |
| R3.1r | turn round (180° spin right) · crew room centre | Clear | — | 277.7 mm to D1 · leaf (open 90°) | certified |
| R3.2l | turn round (180° spin left) · just inside D1, beside the open leaf | **Blocked** | chair · drive wheels and push rims · D1 · leaf (open 90°) @ 2.9 | — | certified |
| R3.2r | turn round (180° spin right) · just inside D1, beside the open leaf | **Blocked** | chair · drive wheels and push rims · D1 · leaf (open 90°) @ 3.4 | — | certified |
| R3.3l | turn round (180° spin left) · one chair length in from D1 | **Blocked** | chair · footplate · D1 · leaf (open 90°); occupant · knees and feet · D1 · leaf (open 90°) @ 10.8 | — | certified |
| R3.3r | turn round (180° spin right) · one chair length in from D1 | Clear | — | 192.5 mm to D1 · leaf (open 90°) | certified |
| R3.4l | turn round (180° spin left) · in front of the lockers | Clear | — | 70.7 mm to Crew lockers [a3-lockers] | certified |
| R3.4r | turn round (180° spin right) · in front of the lockers | Clear | — | 70.7 mm to Crew lockers [a3-lockers] | certified |
| R3.5l | turn round (180° spin left) · beside the bench | **Blocked** | occupant · knees and feet · Crew bench [a3-bench] @ 0.5 | — | certified |
| R3.5r | turn round (180° spin right) · beside the bench | **Blocked** | occupant · knees and feet · Crew bench [a3-bench] @ 0.5 | — | certified |
| R3.6l | turn round (180° spin left) · south-west corner | **Blocked** | occupant · knees and feet · Crew room · west wall · piece 1 @ 5.4 | — | certified |
| R3.6r | turn round (180° spin right) · south-west corner | **Blocked** | occupant · knees and feet · Crew room · south wall · piece 1 @ 13.3 | — | certified |
| R3.7l | turn round (180° spin left) · washroom, past the D2 leaf | Clear | — | 170.7 mm to Washroom · east wall · piece 1 | certified |
| R3.7r | turn round (180° spin right) · washroom, past the D2 leaf | Clear | — | 170.7 mm to Washroom · east wall · piece 1 | certified |
| R4.1 | forward · roll, spin right 90°, roll in (x 4925; none Clear: the one that got farthest of 19) | **Blocked** | chair · drive wheels and push rims · Crew room / corridor wall · piece 1; occupant · hands on the push rims · Crew room / corridor wall · piece 1 @ 3480.5 | — | certified + sampled |
| R4.2 | backwards · roll, spin left 90°, back in (x 5025; none Clear: the one that got farthest of 19) | **Blocked** | chair · frame, seat and casters · Crew room / corridor wall · piece 1; chair · footplate · Crew room / corridor wall · piece 1 (+1 more) @ 3481.9 | — | certified + sampled |
| R4.3 | forward · roll, arc right 90°, roll in (x 4975, R 200; none Clear: the one that got farthest of 194) | **Blocked** | occupant · knees and feet · D2 · jamb (hinge side) @ 3480.4 | — | certified + sampled |
| R4.4 | backwards · roll past, reverse arc 90°, back in (x 5075, R 750; best Clear) | Clear | — | 24.1 mm to D2 · jamb (hinge side) | certified + sampled |
| R4w.1 | forward · roll, spin right 90°, roll in (x 5075; best Clear) | Clear | — | 35 mm to D2 · leaf (open 90°) | certified + sampled |
| R4w.2 | backwards · roll, spin left 90°, back in (x 5375; best Clear) | Clear | — | 35 mm to D2 · leaf (open 90°) | certified + sampled |
| R4w.3 | forward · roll, arc right 90°, roll in (x 5025, R 100; best Clear) | Clear | — | 35 mm to D2 · leaf (open 90°) | certified + sampled |
| R4w.4 | backwards · roll past, reverse arc 90°, back in (x 5375, R 50; best Clear) | Clear | — | 35 mm to D2 · leaf (open 90°) | certified + sampled |
| R5 | stair ST1 to the mezzanine (17 risers × 176.5 mm) | **Blocked** | occupant · knees and feet · ST1 · riser 1 @ 1280.3 | — | certified |
| R1w | D1 head-on, live v4 world.ts obstacle reader | clear | — | — | certified |

## Door clear widths (ADA 2010 404.2.3, 815 mm min: read)

| door | width | clear (from boxes) | certified probe | build | ADA 815 | chair 680: slack each side |
|---|---|---|---|---|---|---|
| D1 | 915 | 855 | 854.99 | 915 − leaf 45 (hinge side) − stop 15 (latch side) | passes | 87.5 mm |
| D2 | 810 | 750 | 749.97 | 810 − leaf 45 (hinge side) − stop 15 (latch side) | **fails by 65** | 35 mm |

## Spin radius and spin circle

- Rmin = wheelbase / tan(maxSteerDeg) = 430 / tan(89.5°) ∈ [3.75255315, 3.75255315] mm. Smallest radius the checker accepts: **3.75255315 mm** (bisected; below it the path halts `steer-lock-exceeded`). R = 5 accepted: true. (certified)
- Chair reach from the drive-axle midpoint: 752.9 mm (knees-and-feet corner), footprint spin diameter 1505.7 mm (geometry).
- Wall distance a full R5 spin needs (certified, bisected): ahead 754.3, left 759.3, behind 754.3, right 749.3 mm → spin circle **1508.6 mm** across (left + right) vs ADA 304.3.1 **1525 mm** (read).

## Crew-room turn-around grid (sampled, 100 mm)

1453 free points: a 360° spin is Clear at 314; a 180° turn (4 headings × 2 sides) at 608; a 1525 mm circle fits at 309 (circle but no spin: 0; spin but no circle: 5).

360° spin vs the 1525 circle (`@` both · `o` spin only · `A` circle only · `.` neither · `#` obstacle; north up; D1 is on the bottom edge at x 2265):

```
...#################........................
...#################........................
...#################........................
...#################........................
...#################........................
...#################....................####
........................................####
........................................####
............................@@@@........####
...........................@@@@@........####
..........................@@@@@@........####
.........................o@@@@@@........####
........................@@@@@@@@........####
........@@@@@@@@@@@@@@@@@@@@@@@@........####
........@@@@@@@@@@@@@@@@@@@@@@@@........####
........@@@@@@@@@@@@@@@@@@@@@@@@........####
........@@@@@@@@@@@@@@@@@@@@@@@@........####
........@@@@@@@@@@@@@@@@@@@@@@@@........####
........@@@@@@@@@@@@@@@@@@@@@@@@........####
........@@@@@@@@@@@@@@@@@@@@@@@@........####
........@@@@@@@.....o@@@@@@@@@@@........####
........@@@@@.........@@@@@@@@@@............
........@@@@...........o@@@@@@@@............
........@@@.............@@@@@@@@o...........
........@@o..............@@@@@@@@...........
........@@...............@@@@@@@@...........
........@@...............@@@@@@@@@..........
........@@...............@@@@@@@@@@.........
........@@.......#.......@@@@@@@@@@@........
.................#..........................
.................#..........................
.................#..........................
.................#..........................
.................#..........................
.................#..........................
.................#..........................
.................#..........................
```

180° turn-around (`+` fits · `.` no · `#` obstacle):

```
...#################........................
...#################........................
...#################........................
...#################........................
...#################........................
...#################........++++........####
............................++++........####
............................++++........####
........................+++++++++++.....####
.......................++++++++++++.....####
........+++++++++++++++++++++++++++.....####
........+++++++++++++++++++++++++++.....####
........+++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.....####
.....++++++++++++++++++++++++++++++.........
.....+++++++++++++++++++++++++++++++........
.....+++++++++++...+++++++++++++++++........
.....+++++++++.......++++++++++++++++.......
.....+++++++++........+++++++++++++++.......
.....++++++++.........+++++++++++++++.......
.....++++++++.........++++++++++++++++......
.....++++++++....#....++++++++++++++++......
........++.......#....++++++++++++++........
........++.......#.......+++++++++++........
........++.......#.......+++++++++++........
.................#.......+..................
.................#..........................
.................#..........................
.................#..........................
.................#..........................
```

## D2 strategy search (sampled; each path certified)

| corridor | strategy | tried | Clear | Not proven | best Clear (least clearance) |
|---|---|---|---|---|---|
| 1050 clear | forward · roll, spin right 90°, roll in | 19 | 0 | 0 | — |
| 1050 clear | backwards · roll, spin left 90°, back in | 19 | 0 | 0 | — |
| 1050 clear | forward · roll, arc right 90°, roll in | 194 | 0 | 0 | — |
| 1050 clear | backwards · roll past, reverse arc 90°, back in | 200 | 37 | 0 | x 5075, R 750 (24.1 mm) |
| 1200 clear | forward · roll, spin right 90°, roll in | 25 | 5 | 0 | x 5075 (35 mm) |
| 1200 clear | backwards · roll, spin left 90°, back in | 25 | 4 | 0 | x 5375 (35 mm) |
| 1200 clear | forward · roll, arc right 90°, roll in | 254 | 7 | 0 | x 5025, R 100 (35 mm) |
| 1200 clear | backwards · roll past, reverse arc 90°, back in | 260 | 96 | 0 | x 5375, R 50 (35 mm) |

R2 offset search (D1 along the wall, sampled): 350:B 375:B 400:B 425:B 450:B 475:B 500:B 525:B 550:B 575:B 600:B 625:C 650:C 675:C 700:C 725:C 750:C 775:C 800:C 825:C 850:C 875:C 900:C 925:C 950:C 975:C 1000:C 1025:C 1050:C 1075:C 1100:C 1125:C 1150:C 1175:C 1200:C

## Caster-swing variant (certified)

With the conservative caster-swing layer ({"id":"chair · caster swing (conservative)","x":[305,555],"y":[-325,325],"z":[0,150]}), 0 of 22 route verdicts change.

## Findings (for the garage)

| finding | where | rule | label |
|---|---|---|---|
| D1 clear width 855 mm meets 815 mm | crew room door | ADA 2010 404.2.3 door clear width 815 mm min (read 17 Dec, wheelchair.json basis) | read |
| D2 clear width 750 mm is under 815 mm (short by 65 mm) | washroom door | ADA 2010 404.2.3 door clear width 815 mm min (read 17 Dec, wheelchair.json basis) | read |
| stair ST1 to the mezzanine (17 risers × 176.5 mm): Blocked, first contact occupant · knees and feet on ST1 · riser 1 | ST1, bay floor west of the crew room | ADA 2010 404.2.5 thresholds 13 mm max (read 17 Dec, wheelchair.json basis) | certified |
| a 180° turn-around on the spot fits at 608 of 1453 sampled spots (a full spin at 314); a 1525 mm circle fits at 309 | crew room | ADA 2010 304.3.1 turning space, 1525 mm circle (read 17 Dec, wheelchair.json basis) | certified + sampled |
| from the 1050 mm corridor the chair gets through D2 only by backing in: 37 of 219 sampled backing paths Clear, 0 of 213 forward (pivot or arc); with a 1200 mm corridor, 12 of 279 forward and 100 of 285 backing paths Clear | D2, washroom, from the corridor | swept path (checkSweptPath); corridor and door sizes are this test model's | certified + sampled |
| no step-free route to the mezzanine: ST1's first riser (176.5 mm) is over the 13 mm threshold, and the model has no ramp or lift | Mezzanine +3000 | ADA 2010 404.2.5 thresholds 13 mm max (read 17 Dec, wheelchair.json basis); whether an accessible route to the mezzanine is REQUIRED (ADA 206.2.3 and its exceptions) was not read in this run | certified + read |

## Model checks (ran)

- Obstacles: 45, ids unique: true; no mezzanine element on the ground level: true.
- Opening spans agree with the kernel's hostVoidsOf: crew-s true, corr-e true, crew-w true.
- Layer audit: push handles outside chair · frame, seat and casters (x -125, z 920); casters flipped (after reversing) outside chair · frame, seat and casters (x 430..555, y ±200); casters swung sideways (spinning) outside chair · frame, seat and casters (x 430±125, |y| up to 325).
