---
title: Slot pool
description: What the slot pool is, why it exists, where it is on, and where it stops helping. Read it before you decide to use the pool or explain it.
type: product
---

# Slot pool

The slot pool is one CPU budget that every `hancrafted` process on a machine shares, across repositories and worktrees. A gate step waits for free CPU slots before it starts, so parallel gates queue instead of overloading the machine.

| | |
| --- | --- |
| **Status** | On by default. `slots.enabled: false` in the config of a repository turns it off. |
| **Used by** | `hancrafted verify` and `hancrafted evals` |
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

## Known limits

- **A slot is a count, not a limit.** A tool step with 2 slots can still use more cores.
- **Environment overrides can disagree.** If one process runs with `HANCRAFTED_SLOT_PROFILE=agents`, it can fill the cores that `shared` leaves free. Repositories cannot disagree, because the profile is one setting for each user.
- **Repositories with the pool off do not wait.** Their gates use any core, and the pool only sees the CPU load.
- **The pool needs a state folder that it can write.** Where the folder is read-only, such as in some sandboxes, the call runs as with the pool off. One line on stderr says so, with the folder and the reason. Set `HANCRAFTED_SLOTS=off` there to avoid the line.
- **Different versions share one pool.** An older `hancrafted` can still give a test step up to all free slots. Update all repositories on a machine together.
- **Sleep can release live leases.** After more than 60 s of sleep, the pool can treat running steps as dead. It then runs up to about twice its capacity until the old steps end.
- **The unit tests finish on one file.** The markdown `conformance.test.ts` takes about one minute and starts late, so it is the last file to finish.
