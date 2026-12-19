# HOST-READY 5

Retained the existing 4,608 UTF-8 byte, 48 messages per second, 24 socket and 256 lifetime admission limits. Added a 16-spectator ceiling to reserve driver capacity, explicit unknown message refusal and pending resume cleanup on parse/size failures. Limits are per room, with no global quota service.

net-guards passed 512 generated unknown-type cases, malformed input, UTF-8 and length boundaries, independent socket rates and capacity refusals. The test now runs in all.sh. net and browser TypeScript passed. No external traffic or load test. Opus should rebuild the combined offline HTML pin after integrating the separate CINE branch.
