# Station 9 · Works XL grading study

The bay doors face south toward the north road, east of Lift Bridge. XL Free Drive uses this surface for the apron mesh and flatbed wheel contacts. Ranked routes keep their existing terrain.

## Use the surface

Run `zsh heavy.sh zsh checks/run.sh xl-station-9 --export` from the game root with the sibling Moves checkout. This imports the proposed surface into a disposable Civil model and writes two files under `checks/out/`.

- `station-9-xl.xml` is a LandXML TIN in metres. Select **WorksXLStation9** as proposed ground. LandXML lists northing before easting.
- `station-9-xl.json` contains both sections, the local grade along the route and per-vehicle sampling results. Distances and elevations are metres except `oldMm`, which is the unmodified proposed C44 elevation in millimetres or null outside its coverage. The original surface has no driving floor inside the bay.

For a game consumer, build `station9Grade()` once. Its `points` are east, north, up in metres. Its `faces` are zero-based, counterclockwise triangles. For Three.js use `[x,z,-y]`. Sample the same triangles with `heightM(x,y)`. A null result means outside the study. Keep the existing flat ground out of the recessed area when integrating. A flat mesh or collider underneath the apron would conceal the dip.

## Grading choices

- Place the C44 reference at (+49.43, +43, 0) m without rotation. Convert building millimetres once. Grade coordinates are already metres. Exclude the old survey and demolition layers.
- The parcel runs from x 21 to 128 and y 15 to 88. Preserve the stepped main-floor footprint at z 0, including the two wings projecting south to y 43.1855. The five doors sit at y 46.323 and the bay slab ends at y 45.7255.
- Use the proposed apron as control points, checked against C44 on the five bay axes and at x 74.677. The design low point is −442 mm at (74.677, 28.171). Blend back to the level north road at y 15 over 13.171 m measured normal to the road. Regrade the side and rear verges to meet XL. Keep the 10 m road flat for this pass, including short extensions for vehicle overhangs. The moving bridge lies outside the surface.
- The dip forms a local basin. Decide how to drain it before adding water simulation. No road crown, curbs, drainage structures or hydraulic checks are included.

## What was tested

The check compares the game height query with Civil at every vertex and face centre and checks footprint, boundary and spot elevations. It samples the Bay C rear-axle line at intervals of 0.1 m or less. Both a 15 m right turn toward Lift Bridge and a 21 m left turn toward Forge Bay have a 30 m straight finish. Each rig also returns nose first along the reversed geometry.

Wheel positions use the current game steering axes and rear tyre band centres, including both hazmat rear axles. The pumper dimensions include game assumptions. Local face slopes are resolved along and across the vehicle heading. Stowed layer corners are sampled for ground coverage only. A cut under one pumper wheel and a raised vertex are independent negative controls on disposable copies.

Before opening the route, check underbody, overhangs, header, bollards and moving doors on grade, then drive both directions in Free Drive. Check visible wheel contact, pitch, roll and the avatar and wheelchair at the threshold. The sampling study alone cannot establish clearance or suspension behaviour.

## Source and changes

[Station 9 benchmark](https://github.com/permitzip/mutinybim/tree/main/benchmarks/station-9), MutinyBIM contributors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modelled from City of Winnipeg tender 543-2022B. Drawings and specifications by the City of Winnipeg and the design team of record named on the tender documents.

Modified from the original for a hypothetical game site. The C44 proposed apron was translated, resampled and blended with a level floor, new road transition and regraded verges. The source model is unchanged.
