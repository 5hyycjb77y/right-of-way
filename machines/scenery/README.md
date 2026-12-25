# Scenery models

A model here stands in for a landmark's boxes on the XL map. The look changes. What you bump into does not.

1. Name the pair `<piece>.glb` (close) and `<piece>-far.glb`. Extra looks are `<piece>-2.glb`, `<piece>-3.glb`, and so on.
2. Run `node machines/scenery/check.mjs`. It reads the files and opens nothing else.
3. Build the web version. Every slot that has its files uses them. The rest keep their boxes.

Slots and poses: `works-xl/scenery.ts`. Sizes and limits: `spec.json`. Loading: `render/scenery.ts`.
The single-file build keeps the boxes.
