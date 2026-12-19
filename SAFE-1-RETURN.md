# SAFE-1 · Right of Way

**Astra · `line/safe-1` · base `358e972b394e4e7ded7951a87f33667acc0d3d30`**

These changes bound room creation and lifetime. They do not set a monetary spending ceiling. Requests still reach the edge. Cloudflare’s [rate limiter](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) uses location-specific counters that can lag. The singleton BudgetGate makes the global room decision. I did not use the vendor cost estimates in the supplied report as verified prices.

## Five slices

1. New paced and toybox plans carry eight Rolling orders per crew per wave or a GP flag 3,600 ticks after the first finish. Cab toy use counts as an accepted order. The log carries the count through restores. The referee draws an unsigned 32-bit seed per start. Plans without the new fields keep the old behavior.
2. One alarm covers two minutes empty, five minutes without accepted inputs, the format’s tick limit plus five minutes, the eight-second opening and three-second resume expiry. A playing match keeps its frame clock. Static app pings receive a hibernation auto-response. On expiry the room closes sockets with `1000 room_expired`, releases the slot and deletes its alarm and data. A finished tape remains available until expiry.
3. The Worker checks HMAC-SHA256 tickets before room lookup. Host, seat and spectator tickets last 30 minutes. A fresh seat invite can be minted in the lobby. Only the host starts play. The browser moves fragment credentials into session storage and sends a WebSocket subprotocol or Authorization header. A tape download also needs its room credential.
4. A seated person can sponsor an agent. Its pass reserves one seat and allows 30 minutes to connect. Reuse replaces that agent’s socket. The sponsor or host can revoke the seat. I chose three passes per sponsor per minute, 32 application messages per second and 4,608 bytes per message. Static auto-pongs are handled by the platform. See [the public agent guide](docs/AGENTS.md).
5. The resting card offers one-tap solo play with the current game choices. It covers 429, Cloudflare 1103, 1013 and room expiry. Browser handshakes can mask HTTP failures as 1006, so a failed initial handshake also gets the card. Existing drivers retain their reconnect path.

## Measurements

| Check | Duet’s report | SAFE-1 local result |
| --- | --- | --- |
| Rolling log, paced seeds 6950 and 6951 | 32,799–32,801 rows | 81 and 80 rows |
| End-state hash, same seeds | 118–137 ms | 0.258 and 0.254 ms |
| GP with an unfinished crew | 36,000 ticks before the fix, 15,757–16,055 in Duet’s model | 15,840, 15,914, 15,931 and 15,540 ticks on seeds 6000–6003 |
| GP SQLite rows per room-minute | 2,580 on merged base, measured locally | 60 |
| Rolling SQLite rows per room-minute | 2,580 on merged base, measured locally | 60 |

I used bounded, offline rule regressions in `checks/room-rules.ts` in place of rerunning the three exploit hunts. These are different workloads and machines. Each Rolling wave requests ten orders across five frames, checks snapshot restoration at the boundary, and records exactly eight. The toybox run had 105 total log rows and averaged 0.296 ms per hash. The GP fixture uses a braking driver, with Toys On for the last seed. Seven crews finished and the remaining driver ranked eighth each time. The offline check samples 100 final-state hashes.

The SQL meter counts workerd cursor rows written over 1,200 active frames with two drivers and both report streams. It excludes creation and teardown. Twenty frames and a private recovery point share a row. Attachments preserve sub-second inputs and report votes across a wake. A separate wake seven frames into a chunk preserved all 3,621 hashes in both formats. A full process replacement at tick 300 brought both drivers back at tick 307 and finished with a matching 1,800-tick replay. A process loss without surviving sockets can roll back to the last durable chunk. Extra transfers, repairs and joins still write outside the normal cadence.

## Verification

- `checks/all.sh` passed 52 result lines and all 27 pins on a fresh candidate export. The new room-rules and browser fallback checks are wired into that gate. The two Worker-only follow-ups made the alarm capability check type-safe and ensured storage deletion even if the budget release fails. The local safety suite passed on those final Worker sources.
- Local workerd refused missing, expired and wrong-key credentials with 401 before any room namespace resolution. The daily cap, live cap, IP limit, missing deployment secret, fresh invite and slot release passed. After expiry there was no alarm, no stored keys and none of the room tables. A connected socket received `1000 room_expired`.
- Both agent transports, the reserved crew, cross-room refusal, refusal to create or mint, replacement, removal, revocation, sponsor limits and both message quotas passed. Workerd took about ten seconds to complete the old socket’s close handshake in the replacement and removal tests. The roster had already switched to the replacement.
- Two signed workerd sprints, Toys On and Off, each matched all 1,800 tick hashes across two drivers, the tape and a cold replay. Each spectator restored tick 60, caught up to 78 and matched the suffix. Toy snapshots were compared separately at every tick against the replay and directly against the Worker’s join snapshot. Seeds were 1652996819 and 282018768 in the final run.
- Chrome 159 created a hosted-style local room, renewed an invite, added and removed an agent and finished a signed Dash. The four fallback cases used simulated responses or close events. Play solo launched the selected telehandler, Steady bots and Toys Off with zero room API calls.

## Integration

Use `server/wrangler.template.jsonc` for the private configuration. Installed Wrangler 4.144.0 generated types for workerd 1.20260926.1 and compatibility date 2026-09-26. The template sets CPU to 1,000 ms, API rate to 12 per IP per minute, and defaults to 500 rooms per UTC day and 40 live. Preserve the existing MatchRoom migration and add the SQLite BudgetGate migration. Check the rate-limit namespace against the deployment account. Keep `ROOM_LOCAL` out of deployed bindings and provide `ROOM_SECRET` through the environment. The local runner sets the development flag. No account, route or production secret is in the template.

The page pin changed for the plan rules, invitation UI, agent controls and solo fallback. The clearance table and simulation pins are unchanged. No VOICE-1 paths, last-wave scoring, deployment, dashboard settings or real secrets were touched.

## Reproduction

Use clean sibling game exports under a directory beside the release `moves-answer` checkout at `2b4b21b94df56fccb876ae29353712f6add1e1a6`. Set `BASE_GAME` to the absolute base export path and `MF` to an existing Miniflare package supporting `convertV4MiniflareOptions`. Generate the base tables with `zsh heavy.sh zsh build.sh --room-grid` in that export. In the candidate export run these commands.

```sh
zsh checks/all.sh
zsh heavy.sh zsh checks/run.sh room-safety
zsh heavy.sh node checks/room-online.mjs
WRANGLER="$MF/../wrangler/bin/wrangler.js" zsh heavy.sh node checks/net-cold.mjs
```

Only the lab Worker exposes clock controls. The alarm check verifies the actual two-minute deadline and advances the test deadline to expiry. All socket tests use loopback.
