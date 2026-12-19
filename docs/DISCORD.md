# Right of Way in a voice channel

**Design** — Each live Activity instance is one yard. Discord can create a new instance in the same channel later. Never use a guild ID, channel ID, URL parameter alone or an invite link as proof of membership. See [Discord multiplayer](https://docs.discord.com/developers/activities/development-guides/multiplayer-experience) and the [Embedded App SDK reference](https://docs.discord.com/developers/developer-tools/embedded-app-sdk).

## Before a private launch

The following settings were **sampled** in the setup return. Check them again with the maintainer before an authorized launch.

- [ ] Open the existing Right of Way application. Confirm Activities and the primary Entry Point are enabled. Web, iOS and Android should be on, phones landscape and tablets unlocked. Leave Proxy Authentication Beta off. Check that the participant limit allows spectators. The placeholder in the blank field is no evidence of a saved limit.
- [ ] Keep the single URL mapping `/` → the live game hostname (the host of `ROW_PUBLIC_ORIGIN`). The target is a hostname. Serve the Worker, assets, API and WebSocket from that same mapping. The root must serve the hosted index, including hashed runtime assets.
- [ ] Check the OAuth2 redirect `https://127.0.0.1`. Leave User Install and Guild Install with the Discord Provided Link and `applications.commands`. Runtime authorization requests only `identify`. Check that privileged bot intents are off. No bot installation or expanded scopes are needed for this flow.
- [ ] Confirm the **plain** Worker variable `DISCORD_CLIENT_ID` matches the application's public Client ID. The template deliberately leaves it empty. The route returns 404 while it is unset. Verify the presence of `DISCORD_CLIENT_SECRET` and `DISCORD_BOT_TOKEN` in Worker secret bindings without revealing values. The maintainer reported both set. A previous solo launch could not validate them.
- [ ] Retain the production room signer, `API_RATE`, budget gate, SQL rooms, assets and Worker-first handling for `/api/*` and `/room/*`. Never enable local test signing on a deployed Worker. Inspect the effective configuration, since the older minimal local config lacks these bindings.
- [ ] Use a small private test server. Developer Mode exposes the developer shelf for owners. Other testers should accept an App Tester invitation and enable Application Test Mode with the application ID. Leave ownership and public discovery alone. See [Discord’s testing guidance](https://support-dev.discord.com/hc/en-us/articles/21204493235991-How-Can-Users-Discover-and-Play-My-Activity).

## Local rehearsal

**Ran** — The local checks use synthetic users, local SQLite, the real game Worker and the vendored SDK. The browser parent supplies RPC replies and the bridge supplies fake Discord HTTP responses. No Discord sign-in, keys, remote game server or portal access is involved.

Run from the game checkout with the existing engine, pinned Node 22.23.5, Chrome and Playwright available. Set `ROW_PLAYWRIGHT` to the installed Playwright package directory if Node cannot resolve it. Use the local mastered audio folders for the recorded build. The suite separately builds silent fixtures.

```sh
zsh heavy.sh zsh checks/run.sh discord
zsh heavy.sh zsh build.sh --web
ROW_FAST_REMATCH=1 zsh heavy.sh node checks/discord-frame.mjs
zsh checks/all.sh
```

**Design** — The SDK accepts the local RPC parent on `http://localhost:3333`. The game runs on a different site at `127.0.0.1` and an ephemeral port. The local transport maps that origin to a synthetic, exact Activity origin only inside the harness. It forwards the offered WebSocket protocols to the real admission handler. Chrome runs with storage denied, script sources limited to self, a nonce, blob and unsafe-eval, and connections limited to self. Worker smoke probes execute the hashed bundles in dedicated workers and check that each installs a message handler. They do not simulate every worker job. Evidence goes to `checks/out/discord/`. Keep the network sample local and sanitized.

**Design** — The first Dash runs in real time. `ROW_FAST_REMATCH=1` compresses only the test scheduler for the second Dash and the separate rival-quay rehearsal. Both Dash tapes must finish with 720 hashes. The rival test reconstructs a room from SQLite and socket attachments, checks both name announcements and verifies a tape before opening the sharing dialog. The mobile profile simulates touch input, platform and insets.

## First authorized client run

Use the [ten-minute test card](../FIRST-NIGHT-CARD.md) for the two-device pass. Long-press the garage title or the small round line for a second to see the yard check. A successful WebSocket open implies an upgrade. The panel reports protocol negotiation separately. It never needs a network trace or credential.

The mode, next round and human party size appear in the lobby. Discord requires `rpc.activities.write` for custom rich presence. This build stays on `identify`. After a verified demolition replay, **Share this play** opens the native link dialog with the generated caption. Nothing uploads and the link launches the Activity without a private tape or room credential. See the [Discord SDK command reference](https://docs.discord.com/developers/developer-tools/embedded-app-sdk).

**Design** — Start in General in the private test yard. At 469 × 353, check the rig, both arrows, machine name, description, mode choices and Play. Drive solo first. Expect no ticket exchange or allocation. Invite a tester via Invite. Joining an idle garage should open the shared yard automatically. A racer gets a join prompt so a friend arriving cannot silently end their lap. Host also opens it for one driver.

Check that participants can be listed and updates arrive before OAuth in the real client. The first room request should authorize `identify`, check the caller against Discord’s active instance, then return a private game ticket. Wrong or ended instances must fail closed. If Discord rate-limits the request, wait for the displayed cooldown and obtain a fresh code. Confirm distinct display names, the same machines and host, Dock Dash, a finish, Run it back, and the 15-second host transfer. A ninth driver watches until a seat opens. Test the phone safe areas and background/return during a race. See [Discord mobile guidance](https://docs.discord.com/developers/activities/development-guides/mobile).

**Design** — For the first 30 requests, keep only sanitized resource categories or static filenames, HTTP statuses and outcomes. Never save raw HAR files, session URLs, identifiers, bodies, protocol headers, cookies, console dumps or screenshots containing credentials or real participant names. Record whether a check passed, failed or was unavailable.

| Open claim | Evidence to collect in a real client |
| --- | --- |
| Unverified servers need fewer than 25 members | Discord documents this limit. Record launch success in an eligible server and any explicit refusal in an already-authorized larger server. A missing shelf alone is inconclusive. |
| The proxy forwards the ticket subprotocol | Confirm a 101 upgrade, negotiated `row.v1` and an authenticated lobby. A 401 after ticket issuance calls for investigation. Keep the offered subprotocol values private. |
| The proxy allows blob workers and unsafe-eval | Inspect the applied CSP directives and any violation types. Check the real yard, workers, voices and radio. A policy allowing evaluation does not establish that gameplay requires it. |
| All users appear to share one source IP | Use only approved aggregate diagnostics, such as the number of distinct proxy addresses across two testers. Never collect raw addresses. Verify that one player’s rate limit does not block another. |
| Android picture-in-picture breaks a second ready call | Background, enter PiP and return. Expect one handshake, the same frame, and authoritative catch-up. This checks the mitigation. A successful return cannot prove a hypothetical second call would fail. |

**Design** — Private identity stays out of game storage. The server uses a keyed opaque room reference and per-room member key. Display names exist in memory for human lobby views. When a lobby loses its labels after hibernation, each connected client can re-announce only its own verified name, using an in-memory proof bound to its seat identity and that room generation. Active proxy addresses are counted using per-room keyed values held in memory. Only the count reaches human players. Tapes and agent messages retain numeric members and seat labels. Review [Discord networking](https://docs.discord.com/developers/activities/development-guides/networking) before changing the proxy surface.
