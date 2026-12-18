# A5 · walk binding

Generated 2026-12-18T18:00:10.729Z by `zsh avatar-src/a5.sh`.

## Bindings for the six sample crews (avatar/walk.ts walkBindingFor)

| crew | stature mm | mode | eye m | crouch m | radius m | step-up m | walk / sprint m/s | stairs |
|---|---|---|---|---|---|---|---|---|
| DEV | 1780 | walking | 1.669 | 1.163 | 0.319 | 0.45 | 3.2 / 6.5 | yes |
| ALIX | 1640 | walking | 1.533 | 1.069 | 0.291 | 0.45 | 3.2 / 6.5 | yes |
| SAM | 1700 | manual-wheelchair | 1.282 | 1.282 | 0.34 | 0.013 | 3.2 / 6.5 | no |
| JUNE | 1920 | walking | 1.799 | 1.254 | 0.331 | 0.45 | 3.2 / 6.5 | yes |
| NOOR | 1560 | walking | 1.456 | 1.015 | 0.283 | 0.45 | 3.2 / 6.5 | yes |
| RIO | 1750 | walking | 1.638 | 1.142 | 0.315 | 0.45 | 3.2 / 6.5 | yes |

Game defaults (read): eye 1.65, crouch 1.15, radius 0.32, step-up 0.45, walk 3.2 / sprint 6.5. The table above is casual / free-roam (body-true).

### Ranked (match flag: one standard hull per mobility; game rule, design call 18 Dec)

Walkers: eye 1.65, crouch 1.15, radius 0.32 (the game defaults). Chair users, the seated standard: eye 1.28 (SAM's), no crouch, on the chair's own hull.

| crew | mode | eye m | crouch m | radius m | step-up m | stairs |
|---|---|---|---|---|---|---|
| DEV | walking | 1.65 | 1.15 | 0.32 | 0.45 | yes |
| ALIX | walking | 1.65 | 1.15 | 0.32 | 0.45 | yes |
| SAM | manual-wheelchair | 1.28 | 1.28 | 0.34 | 0.013 | no |
| JUNE | walking | 1.65 | 1.15 | 0.32 | 0.45 | yes |
| NOOR | walking | 1.65 | 1.15 | 0.32 | 0.45 | yes |
| RIO | walking | 1.65 | 1.15 | 0.32 | 0.45 | yes |

Mobility rules stay in ranked: the chair's 13 mm step-up and no stairs come from the chair, not the body.

The chair's own hull (read: wheelchair.json): 680 × 1025 mm (hands on the push rims; back of the drive wheels to the front of the knees and feet). The walk controller sees it as a 0.34 m radius plus the kerb probe's side profile below.

Chair users across bodies (SAM's spec at the stature and body-form ends):

| stature mm | form | casual eye m | ranked eye m | casual radius m | ranked radius m | ranked step-up m |
|---|---|---|---|---|---|---|
| 1480 | -1 | 1.218 | 1.28 | 0.34 | 0.34 | 0.013 |
| 1480 | 1 | 1.192 | 1.28 | 0.34 | 0.34 | 0.013 |
| 1700 | 0.2 | 1.282 | 1.28 | 0.34 | 0.34 | 0.013 |
| 1930 | -1 | 1.391 | 1.28 | 0.34 | 0.34 | 0.013 |
| 1930 | 1 | 1.361 | 1.28 | 0.34 | 0.34 | 0.013 |

Seated eye for SAM: formula 1.282 m vs the posed rig 1.288 m (ran: lab sit clip, head-bone drop 0.303 m, head tilt 7.9°).

## The chair's side profile (walk.ts chairBands, from wheelchair.json, ROUGH)

| part | front, ahead of the eye m | band above the floor m | half-width m |
|---|---|---|---|
| torso and head | 0.24 | 0.013 – 1.37 | 0.25 |
| hands on the push rims | 0.19 | 0.35 – 0.8 | 0.34 |
| drive wheels | 0.245 | 0.013 – 0.61 | 0.31 |
| frame, seat and casters | 0.445 | 0.013 – 0.49 | 0.215 |
| knees and feet | 0.66 | 0.06 – 0.62 | 0.22 |

## The walk controller's wall rays

game-walk.ts:277 (read) casts wall rays at the eye and 0.45 m below it. Walker DEV: 1.669 and 1.219 m. Chair SAM: 1.282 and 0.832 m. Anything wholly below the lower ray and above the step-up limit is not a wall to the controller.

## Lanes (ran: the game's own resolveHorizontalSlide + resolveGroundHeight, 60 Hz, straight ahead at walk speed)

| lane | who | result | end x m | foot max m |
|---|---|---|---|---|
| stair, 17 risers × 176 mm, 280 mm goings, solid below (A3 ST1's rise) | walker | climbs it (foot to 3 m) | 9.013 | 3 |
| stair, 17 risers × 176 mm, 280 mm goings, solid below (A3 ST1's rise) | chair, plain controller | **rolls into it at floor level**: 0.806 m inside, under a 0.529 m top | 2.779 | 0 |
| stair, 17 risers × 176 mm, 280 mm goings, solid below (A3 ST1's rise) | chair + kerb probe | kerb probe stops it: knees and feet meet a surface at 0.176 m; eye 0.667 m short of the obstacle | 1.333 | 0 |
| crew bench 450 mm high, 400 mm deep | walker | climbs it (foot to 0.45 m) | 9.013 | 0.45 |
| crew bench 450 mm high, 400 mm deep | chair, plain controller | **rolls into it at floor level**: 0.427 m inside, under a 0.45 m top | 9.013 | 0 |
| crew bench 450 mm high, 400 mm deep | chair + kerb probe | kerb probe stops it: knees and feet meet a surface at 0.45 m; eye 0.667 m short of the obstacle | 1.333 | 0 |
| table top 720-760 mm, no legs in the lane | walker | **rolls into it at floor level**: 0.8 m inside, under a 0.76 m top | 9.013 | 0 |
| table top 720-760 mm, no legs in the lane | chair, plain controller | **rolls into it at floor level**: 0.8 m inside, under a 0.76 m top | 9.013 | 0 |
| table top 720-760 mm, no legs in the lane | chair + kerb probe | kerb probe stops it: torso and head meet a surface at 0.76 m; eye 0.293 m short of the obstacle | 1.707 | 0 |
| threshold 10 mm | walker | rolls over it (foot to 0.01 m) | 9.013 | 0.01 |
| threshold 10 mm | chair, plain controller | rolls over it (foot to 0.01 m) | 9.013 | 0.01 |
| threshold 10 mm | chair + kerb probe | rolls over it (foot to 0.01 m) | 9.013 | 0.01 |
| threshold 15 mm (over ADA 404.2.5's 13 mm) | walker | rolls over it (foot to 0.015 m) | 9.013 | 0.015 |
| threshold 15 mm (over ADA 404.2.5's 13 mm) | chair, plain controller | **rolls into it at floor level**: 0.107 m inside, under a 0.015 m top | 9.013 | 0 |
| threshold 15 mm (over ADA 404.2.5's 13 mm) | chair + kerb probe | kerb probe stops it: frame, seat and casters meet a surface at 0.015 m; eye 0.453 m short of the obstacle | 1.547 | 0 |
| wall with a 750 mm gap (D2's clear width, A3) | walker | passes (nothing stops it) | 9.013 | 0 |
| wall with a 750 mm gap (D2's clear width, A3) | chair, plain controller | passes (nothing stops it) | 9.013 | 0 |
| wall with a 750 mm gap (D2's clear width, A3) | chair + kerb probe | passes (nothing stops it) | 9.013 | 0 |
| wall with a 600 mm gap (narrower than the 680 mm chair) | walker | passes (nothing stops it) | 9.013 | 0 |
| wall with a 600 mm gap (narrower than the 680 mm chair) | chair, plain controller | passes (nothing stops it) | 9.013 | 0 |
| wall with a 600 mm gap (narrower than the 680 mm chair) | chair + kerb probe | passes (nothing stops it) | 9.013 | 0 |

The obstacle starts at x 2.0 in every lane. The kerb probe is a game rule (walk.ts chairSlide); the A3 swept-path referee (wheelchair.ts chairStep) stays the authority for door fit and turning.
