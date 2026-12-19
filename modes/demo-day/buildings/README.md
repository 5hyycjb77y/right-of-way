# Demolition Day buildings
Import `building` from `./buildings` and use `const bays = building(id, seed)` with `silo`, `deck` or `portal` and a uint32 seed.
The result is a shed-compatible bay array. Call `bays.remove(group, part, owner)` for each cut, then `bays.fail(tick)` once per tick.
Use `bays.rubble()` initially and when `fail` returns true. Use `bays.bayBox(i)` for the standing group.
Draw `bays.pieces` with `bays.pose(bay.variant, age, part)` relative to `(bays.bayX(i), 0, -7)`. Skip foundation and removed parts.
Restore saved bay records onto a fresh array with the same id and seed. The room referee never decodes clips.
See `scenarios.ts` for example cuts. Loads and motion are game rules for fictional structures.
Run `zsh modes/demo-day/buildings/check.sh` from the game root to verify the bake, clips, budgets and traces.
To regenerate the JSON run `zsh heavy.sh zsh checks/run.sh demo-bake --buildings`.
