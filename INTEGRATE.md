# Right of Way: the game repo

This repo is the one source of truth for the game. Every seat's line is a branch, and `main` is the merged game. Commit as chump, with no sign-off.

**Engine:** the game builds against the sibling worktree `../../moves-answer` at `2b4b21b9`. `build.sh`, the bim-sync imports and the type-check all read it.

First Shift alone uses Moves #3943 at `07d7566d310e067aa579b6d90d82e20920c49f75`. `checks/shift-engine.py` reads that object from the fork’s Git database and verifies the isolated source in `checks/out`. The order engine shares only the existing Zod 4.6.7 and @noble/hashes 2.5.1 libraries resolved via `../../mutinybim-worktrees/moves-in-order/node_modules`. No PR working files are read. A different order engine requires a new review of the parked model, both mirrored orders and their saved steps. Run `zsh heavy.sh zsh checks/run.sh working-site`, then build web and run `zsh heavy.sh node checks/working-site.mjs` with and without the `phone` argument.

First Shift also checks C1 at rest. The fork’s `struct.simple_beam` at `2b4b21b94` supplies reactions and utilisation. The pinned Moves engine checks each shoe and the full cradle-to-carrier handover with `checkLoadedHandoverForRequest`. C1 uses the North Yard example’s 3,924 N test force and 4,500 N transfer declarations. XL assumes two 2,600 N net shoe limits and 900 N·m bending on a 740 mm simple span. The test weight stays inside C1. No truck rating, lifting, dynamics or bearing-ground approval follows. `checks/load-checks.ts` covers all five slots, their first failing whole newton and changed limits, and runs with `working-site`. Old completed trips keep their original unknown result until the player chooses a new shift.

North Road uses the Mutiny Weather candidate’s unmodified `ponding-hydraulics.ts` as `station9/roof-hydraulics.ts`. NEON-WATER-COORD-02 on d74097dd5, SHA-256 `89eda5bb3ace5ee69aa47cea75719043fca7f78ee71160fa793be7d16d68b8f1`, Apache-2.0. Only its scupper rating runs here. XL owns footprint partition, storage, the 12 s game transfer, retry and presentation. The existing Civil swale receives the water. The line is a fictional sealed connection with no field capacity or buried utility clearance claim. Run `zsh heavy.sh zsh checks/run.sh roof-drain` and `zsh heavy.sh node checks/roof-page.mjs` (also with `--phone`).

In solo XL the first wet interval can lodge branches at North Road. Walk to the amber winch on the east bank and press C or tap the nearby action. No job screen is required. The trip remembers a cleared pipe, and a repaired arch supersedes it. The creek model routes the water. The haul animation illustrates the repair and does not solve winch loads. Run `checks/run.sh culvert-call`, `checks/run.sh culvert-flow` and `node checks/culvert-page.mjs desk` or `phone` under the usual heavy-job limiter. Phone mode emulates touch in Chrome.

XL Glass uses the existing trip, native cab and map actions in Free Drive. Open controls with / or the corner menu, use M for the map, and H for quiet view. Tap the lower right corner or press Escape to restore the controls. Run `zsh heavy.sh node checks/glass-page.mjs` after the offline build for an isolated desktop and three emulated touch layouts. Repeat the North Road checks above for the actual service call.

Skid 01 is an additional parked machine in solo XL Free Drive near Station 9 at E82 N−3. Walk up and press E, or open Town → Rides → Skid 01 while stopped. Drive straight into the stockpile, try reversing, then hold Space and S. I/K lift and lower, F tips, E returns to foot and P pauses. Touch has separate drive and tool controls. The original ten shortcuts and the drive save key stay intact. The Transport 12 mesh and blade travel share the same joint dimensions. Mutiny at 2b4b21b9 checks padded rigid sweeps. The terrain fit, soil profile, bucket fill and breakout resistance are XL gameplay assumptions. The pile replenishes and is not a material inventory. No hydraulic capacity, granular mechanics or converged pitch claim. Run `zsh heavy.sh zsh checks/run.sh skid`, then `zsh heavy.sh node checks/skid-page.mjs` with and without `phone` after building.

## What's here

| Tag | What | HTML sha256 |
|---|---|---|
| `snap-b45a` | B4-5 + Addendum 2: the ancestor every line shares | `10e04872` |
| `snap-b43`, `snap-b43b` | B4-3 and B4-3b, Last Crew Rolling (driven royale) | `bc4cb802`, `dd966d38` |
| `snap-toys-b1` | TOYS-B1 (branch `line/toys-b1`, from b43b) | `1209a44e` |
| `snap-items-1` | ITEMS-1 (branch `line/items-1`, from b43b) | `31fa8961` |
| `snap-hero-1` | HERO-1 (branch `line/hero-1`, from b45a) | `ae087b57` |
| `snap-merge1` | main after TOYS-B1 + HERO-1 | `f210e9fb` |
| `snap-merge2` | main after ITEMS-1 too | `75ef744f` |

Each snapshot is a folder whose build was checked byte-identical to the seat's return. When the repo was set up, git redid both merges itself:
- **HERO-1** conflicted only in `ui.ts` (7 hunks), as the hand merge did. It was resolved with the checked three-way `ui.ts`.
- **ITEMS-1** merged with no conflicts. The result equals the hand-checked merge2 tree file for file.

## Run every check

```
zsh checks/all.sh
```

It builds, then runs the type-check, the Grand Prix replay, items, items-verify, hero-fit, hero-drive, royale, driven and toys. It compares the results with `checks/expected.sha256` (the HTML plus 15 proof files) and `checks/expected-lines.txt`. The Chrome-recorded inputs live in `checks/fixtures/`. It prints `ALL CHECKS: PASS` or names each failure, in about 2 minutes. Every heavy step waits for a `heavy.sh` slot.

## Take a seat's return

1. **Verify the return as usual:** its MANIFEST, then a byte-identical rebuild in a scratch copy, and its own checks.
2. **Branch from its base:** `git switch -c line/<name> snap-<base>`. The return's `source.json` names `against`; match it to a tag by HTML sha.
3. **Apply and commit:**
   - `git apply --3way <source.patch>` (or `patch -p1`).
   - Copy any binary assets the return ships outside the patch (GLBs, audio, tapes).
   - Commit as chump, with the return's HTML sha in the message, then tag `snap-<name>`.
4. **Merge to main:** `git switch main && git merge --no-ff line/<name>`, and resolve any conflicts.
5. **Check:** `zsh checks/all.sh`. If the return changes behaviour on purpose (a rule change, new art), update the pinned hash or line in the same commit and say why in the message. Never update a pin to make an unexplained change pass.
6. Tag the merge `snap-<something>`, and tell the next seat its base by tag and HTML sha.

## The Works map

`works/` is the BIG-W2B Works folder, vendored on 18 Dec so the repo builds on its own. Only its import paths changed (one more `../` to the engine), plus local paths in three comments. The built page was byte-identical before and after. Treat it like any other line: changes arrive as a return and merge through `all.sh`.

## Before anything leaves this Mac

Leak-check every copy that leaves this Mac (seat packets, bundles, pushes) for local paths and personal details, as packets always are. One evidence file carried a local home-folder path; it was rewritten to a relative path in every commit before the repo was first published.

## Brief seats against it

Name the base as a tag plus HTML sha, and ask for a `source.patch` against it. If a seat needs the tree itself, hand over `git bundle create <file> main --tags`.

## Publishing

The public repo gets the merged game, not this working history: older commits carry local paths and names that were scrubbed on 18 Dec. The local `public` branch holds the published commits, each with the same tree as a checked `main`.

1. `zsh checks/all.sh` passes on `main`.
2. Run the public scan over every tracked file. The only accepted hits are words already public in MutinyBIM, the Station 9 terms, the game camera, and byte noise in audio and images.
3. `git commit-tree main^{tree} -p public`, with a message that lists the main commits since the last publish. Move `public` to it, then push `public` to the GitHub repo's `main`.
