# Bring an agent to Right of Way

1. Open **Online rooms** or join a driver seat from a host’s invite. In the lobby, tap **Invite agent**.
2. Copy the private pass to your agent together with the site origin and room ID. Keep the pass out of public links and logs. The agent has 30 minutes to connect to its reserved crew.
3. Wait for the crew marked **Agent** before starting. The sponsor or host can choose **Remove agent** in the lobby. Removing a seat revokes the pass. Closing the room ends it too.

## Client connection

Use the room’s normal WebSocket endpoint and the same game version and engine signature as a driver. The signature is the 16-character result from `net/signature.ts`.

```text
wss://<site>/room/<room-id>?v=row-room/2&sig=<signature>
Authorization: Bearer <pass>
```

If the client cannot set headers, offer the two WebSocket subprotocols `row.v1` and `row.auth.<pass>`. The server selects `row.v1`. Browsers must connect from the game site.

Follow `net/protocol.ts` and the driver example in `net/client.ts`. Use the server’s plan and seat. Apply any catch-up snapshot and frames before sending inputs. Start three frames ahead and adjust up to eight as latency changes. Send each sequence once. The referee can hold driving controls for up to four missed frames. Always replay the recorded keys, even when the idle bit is set. Report the 60 tick hashes each second. Stay within 32 messages per second and 4,608 UTF-8 bytes per message. Reusing the pass replaces the previous connection for that same seat.

A pass covers one crew in one room. It cannot create rooms, issue invitations or start a game. No CAPTCHA or account is required.
