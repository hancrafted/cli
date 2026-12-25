# Slot pool

The slot pool is one CPU budget that every `hancrafted` process on a machine shares, across repositories and worktrees. A gate step waits for free CPU slots before it starts, so parallel gates queue instead of overloading the machine.

| | |
| --- | --- |
| **Status** | On in this repository and in `hancrafted/skills`. Off by default everywhere else. |
| **Used by** | `hancrafted verify` and `hancrafted eval` |
| **Platforms** | macOS and Linux. Always off on Windows. |
| **Tested on** | One 16-core Mac, 24 and 25 December 2026 |
| **Code** | [`packages/slots`](../../../packages/slots/src) |

> [!IMPORTANT]
> **Result of the stress test:** with 5 or 10 gates per repository at the same time, 190 of 190 gates passed with the pool on. With the pool off, 16 of 130 passed. The cost is time: a CLI gate that ran alone took 264 s with the pool on and 154 s with it off.
>
> The CLI half of the slots-off result is weaker than it looks. All 44 failed CLI full gates failed in one test file, which has a fixed 4 s limit. See [Strong and weak signals](#strong-and-weak-signals).

## Contents

- [Why it exists](#why-it-exists)
- [Use it](#use-it)
- [How it works](#how-it-works)
- [Stress test](#stress-test)
- [Strong and weak signals](#strong-and-weak-signals)
- [Known limits](#known-limits)
- [Further reading](#further-reading)

## Why it exists

Several agents often work at once, each in its own worktree or repository, and each one runs the full gate. Without coordination, every gate starts one test worker for each core but one. Ten gates on a 16-core machine then start up to 150 test workers.

The tests become slow, and some reach a time limit. The gate reports a failure although the code is correct.

With the pool on, you can expect the following:

- **Fewer false failures.** A gate waits for CPU instead of running into a time limit.
- **A responsive machine.** Other programs still get CPU time.
- **Longer gates.** A gate can wait for a slot, and a step keeps the number of slots it started with.

## Use it

### Turn it on or off

Set `slots` in `harness.config.json`:

```json
{
	"slots": "on"
}
```

To override the file for one command, set `HANCRAFTED_SLOTS`:

```bash
HANCRAFTED_SLOTS=off hancrafted verify all
```

The first rule that applies decides:

1. On Windows, the pool is off.
2. `HANCRAFTED_SLOTS=on` or `HANCRAFTED_SLOTS=off` decides.
3. When `CI` is set, the pool is off.
4. `slots` in `harness.config.json` decides.
5. Otherwise, the pool is off.

> [!NOTE]
> Rule 3 means that a green CI run says nothing about the pool.

### See who holds slots

Run the status command in a checkout where the pool is on:

```bash
hancrafted verify --status
```

An idle pool on a 16-core machine prints:

```text
slot pool: 0 of 15 cpu slots held
holding: nothing
waiting: nobody
```

When gates run, each holder and each waiter gets one line with its CPU slots, its step and its worktree.

### Settings

| Setting | Where | Default | Effect |
| --- | --- | --- | --- |
| `slots` | `harness.config.json` | `"off"` | Turns the pool on or off for the repository. |
| `HANCRAFTED_SLOTS` | environment | not set | `on` or `off`. Overrides the file and `CI`. |
| `HANCRAFTED_CPU_SLOTS` | environment | cores − 1 | Sets the number of slots. Use the same value in every process that shares the pool. |
| `HANCRAFTED_STATE_DIRECTORY` | environment | user cache folder | Moves the shared state. Processes with different folders do not share a pool. |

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
| **Slot** | The right to use about one CPU core. |
| **Capacity** | All slots of the machine: the number of cores minus one. |
| **Ticket** | A request that waits for slots. |
| **Lease** | The slots that a running step holds. |

### Rules

- **Size.** A tool step, such as lint, asks for 1 to 4 slots. A test step asks for 2 slots up to the full capacity. An eval agent call asks for 1.
- **Grant.** A step gets the smallest of three numbers: its maximum, the free slots, and the idle cores. The idle cores include load from programs outside `hancrafted`.
- **Minimum.** A step that cannot get its minimum waits. If nobody holds a slot, the first step in the queue gets its minimum even on a busy machine.
- **Order.** `verify push` goes before `verify commit`, and both go before everything else. Within a class, the oldest ticket goes first.
- **Push reserve.** Up to 2 slots stay free for `verify push`. On a 16-core machine, the other plans together therefore hold at most 13 of 15 slots.
- **Fixed size.** A lease never grows. Vitest gets the size as `--maxWorkers`.
- **Time limits.** Each test step gets `HANCRAFTED_TIMEOUT_SCALE`, a factor that grows with the load at the start of the step. The generated Vitest configurations multiply their limits by it. This also happens with the pool off.
- **Crashes.** The next process to use the pool frees the slots of a dead process. It also frees a lease that sent no heartbeat for 60 s.

### Shared state

The pool has no background service. It keeps one JSON file for each ticket and lease in `slots/` inside the state folder:

- macOS: `~/Library/Caches/hancrafted/slots`
- Linux: `$XDG_CACHE_HOME/hancrafted/slots`, or `~/.cache/hancrafted/slots`

A file-based lock allows one process at a time to change these files. The [architecture sketch](../../architecture/sketch.md) explains the lock and the reasons for each rule.

## Stress test

### Question

Do parallel gates in two repositories fail because of load, and does the pool prevent it?

### Setup

| | |
| --- | --- |
| **Machine** | Apple M3 Max, 16 cores, 128 GB memory, macOS 27.2 |
| **Capacity** | 15 slots |
| **Repositories** | This one at `651717b3` and `hancrafted/skills` at `90fc90d`, each with `slots` turned on |
| **Load** | 5 or 10 clones of each repository, all started together |
| **Plans** | `verify all` (the full gate), and `verify push` with the whole slow lane |
| **Comparison** | The same clones with `HANCRAFTED_SLOTS=off` |
| **Sampling** | Leases, tickets and system load every 200 ms. The start time of an empty Node.js process every second. |

Rounds `c1` to `c5` and `p1` to `p4` alternated between on and off, so that a slow drift of the machine would affect both sides. The other rounds ran in blocks. The order was not random.

### Gates that passed

| Plan | Repository | Slots on | Slots off |
| --- | --- | ---: | ---: |
| Full gate | CLI | **75 of 75** | 1 of 45 |
| Full gate | skills | **75 of 75** | 14 of 45 |
| Push with slow lane | CLI | **20 of 20** | 0 of 20 |
| Push with slow lane | skills | **20 of 20** | 1 of 20 |
| **Total** | | **190 of 190** | **16 of 130** |

All 10 slots-on rounds were clean. Each of the 7 slots-off rounds had failures. Both plans pass in both repositories when one gate runs alone with the pool off.

### Load and responsiveness

The table shows the range over the rounds with 10 gates per repository.

| Measurement | Plan | Slots on | Slots off |
| --- | --- | ---: | ---: |
| Peak system load | Full gate | 48–103 | 325–386 |
| Peak system load | Push | 172–180 | 359–384 |
| Node.js start time, 95th percentile | Full gate | 174–365 ms | 895–2222 ms |
| Node.js start time, 95th percentile | Push | 208–336 ms | 1044–1664 ms |
| Most slots held at once | Full gate | 13 of 15 | not used |
| Most slots held at once | Push | 15 of 15 | not used |

The pool never held more than 15 slots in 51,999 samples. No lease or ticket was left after any round.

### Time

| Situation | Slots on | Slots off |
| --- | ---: | ---: |
| One CLI full gate alone | 264 s | 154 s |
| One skills full gate alone | 14 s | 10 s |
| Round of 5 + 5 full gates | 431 s | 414 s |
| Rounds of 10 + 10 full gates | 830–1467 s | 750–857 s, and one of 2279 s |
| Rounds of 10 + 10 push plans | 1200–1668 s | 2352–2506 s |

> [!WARNING]
> Do not read the push row as a speed gain. With the pool off, a hanging test made those rounds long. All 20 CLI push gates also failed before they reached the slow lane, so they did less work.

<details>
<summary>All 17 rounds</summary>

"Load" is the peak one-minute load average. "Node p95" is the 95th percentile of the Node.js start time.

| Round | Plan | Slots | CLI passed | Skills passed | Duration | Load | Node p95 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `s5-on` | full | on | 5 of 5 | 5 of 5 | 431 s | 43 | 168 ms |
| `s10-on-a` | full | on | 10 of 10 | 10 of 10 | 849 s | 48 | 174 ms |
| `s10-on-b` | full | on | 10 of 10 | 10 of 10 | 830 s | 50 | 177 ms |
| `s5-off` | full | off | 1 of 5 | 5 of 5 | 414 s | 230 | 1310 ms |
| `s10-off-a` | full | off | 0 of 10 | 2 of 10 | 2279 s | 325 | 895 ms |
| `s10-off-b` | full | off | 0 of 10 | 0 of 10 | 750 s | 338 | 1904 ms |
| `c1-on` | full | on | 10 of 10 | 10 of 10 | 860 s | 66 | 184 ms |
| `c2-off` | full | off | 0 of 10 | 6 of 10 | 857 s | 345 | 2222 ms |
| `c3-on` | full | on | 10 of 10 | 10 of 10 | 900 s | 103 | 204 ms |
| `c4-off` | full | off | 0 of 10 | 1 of 10 | 857 s | 386 | 2150 ms |
| `c5-on` | full | on | 10 of 10 | 10 of 10 | 1089 s | 90 | 262 ms |
| `c6-on` | full | on | 10 of 10 | 10 of 10 | 1467 s | 60 | 365 ms |
| `c7-on` | full | on | 10 of 10 | 10 of 10 | 1205 s | 72 | 267 ms |
| `p1-on` | push | on | 10 of 10 | 10 of 10 | 1200 s | 180 | 208 ms |
| `p2-off` | push | off | 0 of 10 | 1 of 10 | 2352 s | 359 | 1044 ms |
| `p3-on` | push | on | 10 of 10 | 10 of 10 | 1668 s | 172 | 336 ms |
| `p4-off` | push | off | 0 of 10 | 0 of 10 | 2506 s | 384 | 1664 ms |

</details>

### What failed with the pool off

A gate can fail in more than one file, so the counts of one row can add up to more than its failed gates.

| Plan | Repository | Failed gates | Files with failures, and the gates each one affected |
| --- | --- | ---: | --- |
| Full gate | CLI | 44 | `mutex-processes.test.ts` 44 |
| Full gate | skills | 31 | `harness-hooks.test.ts` 25, `preflight.test.ts` 17, `commit-env.test.ts` 8, `commit-msg.test.ts` 2 |
| Push | CLI | 20 | `mutex-processes.test.ts` 20, `update-command.test.ts` 10, `ci-binary.test.ts` 3, `husky-blocks.test.ts` 2, `node-proc.test.ts` 1 |
| Push | skills | 19 | `harness-hooks.test.ts` 10, `refine-preflight.slow.test.ts` 9, `refs.slow.test.ts` 6, `merge.slow.test.ts` 1 |

Two of these files have a fixed limit inside the test that ignores `HANCRAFTED_TIMEOUT_SCALE`:

- `mutex-processes.test.ts` in this repository stops its worker processes after 4 s.
- `harness-hooks.test.ts` in the skills repository stops a hook after 5 s.

The slow lane of the skills repository also has a fixed limit of 60 s for each test.

### Rounds that do not count

- The first stress round stopped because the CLI clones had no Git hooks installed. The clones were fixed and the round was started again.
- The first CLI push run alone failed because the Mac went to sleep. The repeated run passed in 280 s.

## Strong and weak signals

The three levels mean the following:

- **Proof.** The raw logs show it directly. It holds for these commits, this machine and this load.
- **Strong signal.** Several independent measurements point the same way, but the step to the conclusion is an inference.
- **Weak signal.** There are few runs, there is another possible cause, or the evidence comes from one place.

### Proof

| Statement | Evidence |
| --- | --- |
| No gate failed with the pool on. | 190 of 190 gates passed in 10 rounds. |
| The same clones fail under the same load with the pool off. | 114 of 130 gates failed, with failures in all 7 rounds. |
| The pool kept its limit. | At most 15 of 15 slots were held in 51,999 samples. |
| Both repositories shared one pool. | In every slots-on round, a gate of one repository waited while the other one held slots. |
| The pool cleaned up after itself. | No lease or ticket was left after any of the 10 rounds. |

### Strong signals

| Statement | Evidence | What is missing for proof |
| --- | --- | --- |
| CPU load causes the slots-off failures. | The gates pass alone and fail together. The failures are mostly time limits and killed processes, and peak system load is 2 to 8 times higher at 10 gates per repository. | The cause of each single failure was not traced. |
| The pool prevents these failures. | The slots setting was the only planned difference. All 10 rounds with it on were clean, and none of the 7 with it off. | The order of the rounds was not random. |
| The problem is wider than one test. | In the skills repository, failures occurred in 7 test files. 17 of its 31 failed full gates include a test whose limit does scale with load. | Only two repositories were tested. |
| The machine stays more responsive. | The 95th percentile of the Node.js start time was at most 365 ms with the pool on and at least 895 ms with it off. | Nobody measured an editor or a browser. |

### Weak signals

| Statement | Why it is weak |
| --- | --- |
| CLI full gates in general fail without the pool. | All 44 failures are in `mutex-processes.test.ts`, which has a fixed 4 s limit. No other test failed in those gates. The steps after the tests did not run, so their result is unknown. The CLI push plan gives a little more: 11 of 20 gates also failed in another file. |
| The real failure rate with the pool on is close to zero. | If all 95 gates of a repository were independent, the rate would be below about 3% with 95% confidence. Gates in one round are not independent. Counted by round, 0 failures in 10 rounds only shows a rate below about 26% of rounds. |
| A single gate takes 40% to 70% longer with the pool on. | Each slots-on time comes from one run. |
| Later rounds were slower because of the pool. | The battery drained during rounds `c5-on` to `c7-on`, which may have slowed the CPU. |
| A crashed gate frees its slots fast. | One test: the slots were free again after 0.6 s. |
| A push overtakes gates that wait. | One test of the order. Unit tests also cover the rule. |
| The lock lets two processes in at once under load. | 5 of 124 failures of the lock test reported an overlap. The test had killed a worker in all 5, which can leave a false trace. There is no evidence of a lock error, but this test cannot rule one out. |

### Not tested

- Linux, or a machine with fewer cores
- More than 10 gates per repository at once
- Live evals at this scale
- Other heavy programs next to the gates
- A Mac that sleeps while gates hold slots

### Why an earlier measurement disagreed

The [first measurement](../../architecture/slot-pool-measurement.md) advised keeping the pool off. After it removed a time-limit defect in `verify`, it found no failure that the pool prevented with up to 8 gates of one repository.

This test used newer code, two repositories and up to 20 gates at once. The two results do not contradict each other, but they cannot be compared number by number.

## Known limits

- **A step keeps a small lease.** The CLI test step starts next to lint, type check and knip. In round `s10-on-a`, each of the 10 CLI test steps got 2 of 15 slots and kept that number to the end.
- **One test has little room.** `mutex-processes.test.ts` took up to 3.2 s with the pool on. Its worker limit is 4 s.
- **The same test can hang.** If a worker dies too early, the test waits until the Vitest limit, which was up to 2000 s under load.
- **Sleep can release live leases.** After more than 60 s of sleep, the pool can treat running steps as dead. It then runs up to about twice its capacity until the old steps end.

## Further reading

- [Architecture sketch](../../architecture/sketch.md): the design of the pool and the reason for each rule
- [First pool measurement](../../architecture/slot-pool-measurement.md): up to 8 parallel gates of one repository
- [Pull request 30](https://github.com/hancrafted/cli/pull/30): turned the pool on in this repository
- [Skills pull request 262](https://github.com/hancrafted/skills/pull/262): turned the pool on in the skills repository

> [!NOTE]
> The raw logs and test scripts are not in the repository. The tables in this report are the only permanent record of the stress test.
