---
title: How the slot pool works
description: The terms slot, capacity, ticket and lease, the rules that decide which gate step starts, and where the pool keeps its shared state.
type: product
---

# How the slot pool works

```mermaid
flowchart LR
	A[Gate step] --> B[File a ticket]
	B --> C{Enough free slots<br/>and idle CPU?}
	C -- no --> D[Wait]
	D --> C
	C -- yes --> E[Hold a lease]
	E --> F[Run the step]
	F --> G[Release the slots]
```

## Terms

| Term | Meaning |
| --- | --- |
| **Slot** | The right to use about one CPU core. The pool counts slots. It does not limit what a step really uses. |
| **Capacity** | All slots of the machine. The profile sets it. |
| **Ticket** | A request that waits for slots. |
| **Lease** | The slots that a running step holds. |

## Rules

- **Size.** A tool step asks for 1 slot up to `maxToolSlots`. A test step asks for `minTestSlots` to `maxTestSlots`. An eval agent call asks for 1.
- **Start.** A step starts when its minimum fits into the free slots and into the idle cores. The idle cores include load from programs outside `hancrafted`. If nobody holds a slot, the first step in the queue starts even on a busy machine.
- **Minimum above the capacity.** A pool with fewer slots than a step needs at least gives it the slots that exist, and the run names both numbers: `! test asks for at least 3 slots and runs with 2, because the pool has no more for it`.
- **Grant.** A step that starts gets its maximum, or all slots that are free for it if there are fewer.
- **Tests first.** Within one phase of a gate, the test step asks for slots before the tool steps, because it takes the longest.
- **Order.** `verify push` goes before `verify commit`, and both go before everything else. Within a class, the oldest ticket goes first.
- **Push reserve.** Up to 2 slots stay free for `verify push`. Other plans never use them.
- **Fixed size.** A lease never grows. Vitest gets the size as `--maxWorkers`.
- **Time limits.** Each test step gets `HANCRAFTED_TIMEOUT_SCALE`, a factor that grows with the load at the start of the step. The generated Vitest configurations multiply their limits by it. This also happens with the pool off.
- **Crashes.** The next process to use the pool frees the slots of a dead process. It also frees a lease that sent no heartbeat for 60 s.

## Shared state

The pool has no background service. It keeps one JSON file for each ticket and lease in `slots/` inside the state folder:

- macOS: `~/Library/Caches/hancrafted/slots`
- Linux: `$XDG_CACHE_HOME/hancrafted/slots`, or `~/.cache/hancrafted/slots`

A file-based lock allows one process at a time to change these files. [ARCH-005](../../../../.archgate/adrs/ARCH-005-machine-wide-slot-pool.md) holds the rules, and [Why the slot pool works as it does](../decision-records/0001-why-the-slot-pool-works-as-it-does.md) the reasons that do not fit there.
