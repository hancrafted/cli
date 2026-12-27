---
title: Slot pool
description: What the slot pool is, why it exists, how it decides which gate step starts, and where it stops helping. Read it before you change or explain the pool.
type: product
---

# Slot pool

The slot pool is one CPU budget that every `hancrafted` process on a machine shares, across repositories and worktrees. A gate step waits for free CPU slots before it starts, so parallel gates queue instead of overloading the machine.

| | |
| --- | --- |
| **Status** | On in this repository and in `hancrafted/skills`. Off by default everywhere else. |
| **Used by** | `hancrafted verify` and `hancrafted eval` |
| **Platforms** | macOS and Linux. Always off on Windows. |
| **Tested on** | One 16-core Mac, 24 and 25 December 2026 |
| **Code** | [`packages/slots`](../../src) |

## Why it exists

Several agents often work at once, each in its own worktree or repository, and each one runs the full gate. Without coordination, every gate starts one test worker for each core but one. Sixteen gates on a 16-core machine then start up to 240 test workers.

The tests become slow, and some reach a time limit. The gate reports a failure although the code is correct.

With the pool on, you can expect the following:

- **No failures from overload.** A gate waits for CPU instead of running into a time limit.
- **A responsive machine.** Other programs still get CPU time.
- **Longer rounds.** A gate can wait for a slot, and some cores stay free on purpose.

## How it works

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

### Terms

| Term | Meaning |
| --- | --- |
| **Slot** | The right to use about one CPU core. The pool counts slots. It does not limit what a step really uses. |
| **Capacity** | All slots of the machine. The profile sets it. |
| **Ticket** | A request that waits for slots. |
| **Lease** | The slots that a running step holds. |

### Rules

- **Size.** A tool step asks for 1 slot up to `toolMaximum`. A test step asks for `testMinimum` to `testMaximum`. An eval agent call asks for 1.
- **Start.** A step starts when its minimum fits into the free slots and into the idle cores. The idle cores include load from programs outside `hancrafted`. If nobody holds a slot, the first step in the queue starts even on a busy machine.
- **Grant.** A step that starts gets its maximum, or all slots that are free for it if there are fewer.
- **Tests first.** Within one phase of a gate, the test step asks for slots before the tool steps, because it takes the longest.
- **Order.** `verify push` goes before `verify commit`, and both go before everything else. Within a class, the oldest ticket goes first.
- **Push reserve.** Up to 2 slots stay free for `verify push`. Other plans never use them.
- **Fixed size.** A lease never grows. Vitest gets the size as `--maxWorkers`.
- **Time limits.** Each test step gets `HANCRAFTED_TIMEOUT_SCALE`, a factor that grows with the load at the start of the step. The generated Vitest configurations multiply their limits by it. This also happens with the pool off.
- **Crashes.** The next process to use the pool frees the slots of a dead process. It also frees a lease that sent no heartbeat for 60 s.

### Shared state

The pool has no background service. It keeps one JSON file for each ticket and lease in `slots/` inside the state folder:

- macOS: `~/Library/Caches/hancrafted/slots`
- Linux: `$XDG_CACHE_HOME/hancrafted/slots`, or `~/.cache/hancrafted/slots`

A file-based lock allows one process at a time to change these files. The [architecture sketch](../../../../docs/architecture/sketch.md) explains the lock and the reasons for each rule.

## Known limits

- **A slot is a count, not a limit.** A tool step with 2 slots can still use more cores.
- **Environment overrides can disagree.** If one process runs with `HANCRAFTED_SLOT_PROFILE=agents`, it can fill the cores that `shared` leaves free. Repositories cannot disagree, because the profile is one setting for each user.
- **Repositories with the pool off do not wait.** Their gates use any core, and the pool only sees the CPU load.
- **Different versions share one pool.** An older `hancrafted` can still give a test step up to all free slots. Update all repositories on a machine together.
- **Sleep can release live leases.** After more than 60 s of sleep, the pool can treat running steps as dead. It then runs up to about twice its capacity until the old steps end.
- **The unit tests finish on one file.** The markdown `conformance.test.ts` takes about one minute and starts late, so it is the last file to finish.
