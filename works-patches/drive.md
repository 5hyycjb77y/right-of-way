# Works driving adaptation

`works-drive.ts` adapts the read-only BIG-W2B Works (`buildWorks().model`) for
the v4 referee. `drive-model.ts` carries the native solid-body extraction rule:
all known solid Works bodies remain in the collision inventory; only identified
terrain, level-zero ground support, and the named Forge access floor slabs are
treated as support instead of collision. An unknown solid fails closed.

The native 729-element model is indexed once in 16 m plan cells. A query returns
only cells intersecting the complete current rig envelope plus a 1 m/tick
guard. The v4 referee still performs its swept-path prefilter and checks every
candidate, along with live mechanism and crew obstacles. The cell index is a
broad phase only.

Open channel water is a game-rule obstacle derived from the actual `bed-invert`
slab. Its footprint is cut around the actual causeway slab and the W2B map's
bridge slot only while the bridge is down. Map bounds are game-rule outer
obstacles. The Forge 1:12 profile is read from the native `ForgeStepFreeRamp`
TIN and applied to walkers/chairs after movement; the grade remains provisional
pending Muse R15. Gallery and landing floors stay in the model as support, with
their volumes omitted from collision so walkers/chairs can use them. Native
model sight remains `spatialOcclusionOf`; game water does not change ray
transmittance.
