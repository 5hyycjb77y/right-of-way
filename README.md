# Right of Way

A first-person, non-violent PvP yard game built on [MutinyBIM](https://github.com/permitzip/mutinybim), the open-source BIM engine. Crews race and scramble through a working yard of trucks, cranes and crash tenders. Every clearance, swept path and machine move goes to the MutinyBIM engine as referee. Each call is labelled: **certified** (the engine proved it), **sampled**, or **game rule**.

It's a test of `import mutiny` from a game developer's side: if a game can lean on the engine for every collision and fit question, so can anything else.

## What's in it

- **Grand Prix:** courses through the Works with work orders, limited survey lasers and foam walls, reloaded by driving over pads. A foam wall is refused if it would close the road for any machine.
- **Last Crew Rolling:** a driven royale. Walkers, wheelchair users and machine crews play under the same rules, with a shrinking boundary.
- **Signal desk:** twelve yard toys (cranes, a hopper reach, a pressure bell, a cam organ), each starting *Not proven* until the engine checks it.
- **Free drive and the yard fleet:** Station 9 response crews and six yard machines with working joints, in an inspector you can orbit.

Everything runs offline from a single HTML file.

## Build

You need zsh, Node 22, and the MutinyBIM engine checked out beside this repo at the exact commit the game is pinned to:

```
work/
  moves-answer/      MutinyBIM fork, branch claude/moves-answer, commit 2b4b21b9
  games/
    right-of-way/    this repo
```

```
git clone -b claude/moves-answer https://github.com/5hyycjb77y/mutinybim work/moves-answer
git -C work/moves-answer checkout 2b4b21b9
(cd work/moves-answer && npm ci)
git clone https://github.com/5hyycjb77y/right-of-way work/games/right-of-way
cd work/games/right-of-way
zsh build.sh            # writes Right-of-Way.html
```

Open `Right-of-Way.html` in Chrome with the `audio/` folder beside it.

## Check

```
zsh checks/all.sh
```

It builds the game, replays the Grand Prix, items, hero, royale, driven, toy and desk tapes, and compares the results with pinned hashes in `checks/expected.sha256`. It prints `ALL CHECKS: PASS` or names each failure. On a laptop it takes about two minutes. `heavy.sh` keeps it to two heavy jobs at a time.

## How it's made

Several AI agent seats built the game in parallel lines, and an integrator merged each line through the check gate (`INTEGRATE.md`). The line branches and `snap-*` tags it names live in the integrator's working copy; each commit here is a merged state of the game that passed `checks/all.sh`.

The Works map (`works/`) came from its own line and is vendored here unchanged apart from import paths.

## Licence

Apache-2.0, the same as MutinyBIM. See `LICENSE`, `NOTICE` and `CREDITS.md`. Machines are generic types; nothing here certifies real equipment.
