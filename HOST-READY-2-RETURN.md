# HOST-READY 2

On 607f12c, the browser and WAN simulator share InputWindow. Five consecutive idle bundles add one 50 ms slot for that driver until reconnect. Global lead remains three. Late packets still expire.

checks/net-wan-2-build.mjs then wan 0 50 cross,wifi,home,lte produced 50/50 all-eight finishes in each profile. Cross had zero transfers, up from 0/50 finishes before the change. All 150 shorter-link frame tapes matched the baseline. Corrected stale game imports in the simulator.

Local workerd --away --slow-start --probe passed 1,800 ticks with zero idle frames, takeover at 301, handback at 538 and identical replay. No live service run.
