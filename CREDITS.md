# Credits

## Crew avatar assets

The bundled crew meshes use selected geometry from the MakeHuman Community system-assets pack, built through MPFB: `male_worksuit01` and `shoes06`. The pack manifest identifies its 94 assets as CC0. The source pack was `makehuman_system_assets_cc0.zip` from files.makehumancommunity.org (SHA-256 recorded in the Addendum 7 source return: `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107`). The runtime kit contains the generated, modified meshes; it does not include the source pack or its textures.

The retargeted human motion clips in `avatar/assets/clips-m2m-game.glb` use Mesh2Motion human clips distributed under CC0. The avatar lane records the source commit (`342da149`) and keeps the upstream license files with its source materials.

The CC0 notes above apply to those selected source assets and clips. They do not describe the license of the MPFB software or other reference data. The game-specific rig, PPE, wheelchair, palette, and integration are separate work in this project.

## The family

Arthur, Esme, Aly and Ethel are fictional. Their models in `family/` were made for this game: `family/build.py` shapes, paints and rigs all four in Blender from code, and reads no outside model, scan, photo or texture.

## Audio

The 34 cues and stings in `audio/` (6 cues, 28 stings) were generated for this game with ElevenLabs on a paid plan. They are released as part of the game under this repository's licence (Apache-2.0), to the extent any rights exist in them. They are not offered as a standalone sample library.

## Station 9

[Station 9 C44](https://github.com/5hyycjb77y/mutinybim/tree/2b4b21b94df56fccb876ae29353712f6add1e1a6/benchmarks/station-9), MutinyBIM contributors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modelled from City of Winnipeg tender 543-2022B, drawings and specifications by the City of Winnipeg and design team of record. The game changes it: `station9/README.md` lists how.

## Pages inside Works XL

Each is one self-contained page. The first two are Tideglass pages; `bench/` was adapted for Tideglass too.

| Page | File | Contains |
|---|---|---|
| The Last Ferry | `station9/last-ferry.html` | MutinyBIM, three.js, zod, @noble/hashes; licences inside the page |
| The Moon Missed the Matinée | `station9/moon.html` | the same four; licences inside the page |
| The yard | `station9/yard.html` | three.js |
| After hours at the Dome | `overnight/night-replay-01/fixed.html` | three.js |
| Ring seat | `station9/ring-exhibit.html` | no outside code. Steel layout from this project's Astrodome model; truss depth from HAER TX-108, page 6 |
| Astrodome site ground, 1962 | `overnight/civil/viewer.html` | no outside code. Heights read and traced from scans of the 1962 site drawings; no scans inside. Not a survey |

The Astrodome you drive to is built from data that came with it: its steel (`station9/dome.json`, from this project's own Astrodome model) and its ground (`overnight/civil/civil.json`, `north.json` and `north-tiles.json`, worked from the 1962 site drawings). Both were worked from public archive material, gathered for this project. No scans are inside. The Apache-2.0 notice covers this project's code, not the archive material itself.

`station9/clay.jpg` is the ground around the dig: a picture of the game's own bowl and two haul roads. The build notes call it a terrain bake, for looks only. The script that made it was not found, so its tool is not recorded here.

The wake, swell and mist around the ferry (`station9/klitsa/coast-data.ts`) are also bakes, for looks only. Their originals and tools are not in this repository.

## Machines and places

Every machine is a generic type: no makes, models or unit numbers. Sourced vehicle figures are kept beside the game tuning and labelled as sourced; game values are labelled game rules. Nothing here certifies real equipment, sites or procedures.

