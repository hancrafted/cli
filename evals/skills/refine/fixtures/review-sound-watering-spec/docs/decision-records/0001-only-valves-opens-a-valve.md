---
type: decision-record
status: accepted
---

# 0001 Only `valves` opens a valve

Every valve is opened and closed by `valves`. No other module moves a valve, because a valve that is opened elsewhere stays open after a fault and floods the bed.
