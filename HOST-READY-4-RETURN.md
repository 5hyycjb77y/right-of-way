# HOST-READY 4

Private SQLite checkpoints persist the clock state, membership, grants, votes and pending controls at frame boundaries. Wake verifies the last one-second snapshot and replays its suffix before scheduling another frame. The public tape never includes the checkpoint. A replacement with no sockets waits for the first new room event to wake, then absent seats are assisted. Incompatible or missing checkpoints seal the prefix as interrupted.

Set WRANGLER to the installed Wrangler executable and run zsh heavy.sh zsh checks/run.sh net-workerd --cold. This now replaces a real local workerd at tick 300. Both fast GP drivers returned at tick 307 and completed 1,800 ticks with zero idles and matching replay twice. --cold-read retains the old finished-tape comparison. net, net-away and net-rolling passed, including a separate simulated wake at tick 66. No production restart, Rolling process replacement or storage-cost measurement.
