---
title: Slot pool load tests
description: What 1 to 16 parallel gates per repository measured with the pool on and off, how the profile values were chosen, the lock defect, and how far each result can be trusted.
type: report
date: 2026-12-25
---

# Slot pool load tests

> [!IMPORTANT]
> **Result.** With 16 gates per repository at the same time, 128 of 128 gates passed with the pool on. With the pool off, 17 of 64 passed, and none of the 32 CLI gates did. The failing tests have time limits that do not grow with the load.
>
> With 10 or fewer gates per repository, the pool is not needed to pass: once the tests with fixed time limits were corrected, 106 of 107 gates passed without it. There, the pool buys a responsive machine and mostly costs time: at 10 gates per repository, about 12% with the `agents` profile and 23% with `shared`.
>
> The tests also found a defect in the pool itself, which failed 3 gates. It is fixed. See [The lock defect](#the-lock-defect).

## Contents

- [Measurements](#measurements)
  - [Setup](#setup)
  - [Gates that passed](#gates-that-passed)
  - [Time](#time)
  - [Load and responsiveness](#load-and-responsiveness)
  - [How the profile values were chosen](#how-the-profile-values-were-chosen)
  - [The lock defect](#the-lock-defect)
  - [Crashes and order](#crashes-and-order)
  - [The first campaign](#the-first-campaign)
  - [Rounds that do not count](#rounds-that-do-not-count)
- [Proof and signals](#proof-and-signals)
  - [Proof](#proof)
  - [Strong signals](#strong-signals)
  - [Weak signals](#weak-signals)
  - [Not tested](#not-tested)
  - [Decision](#decision)
- [Further reading](#further-reading)

## Measurements

### Setup

| | |
| --- | --- |
| **Machine** | Apple M3 Max, 16 cores, 128 GB memory, macOS 27.2, on a 96 W charger |
| **Repositories** | This one at `651717b3` and `hancrafted/skills` at `90fc90d` |
| **Load** | 1 to 16 clones of each repository, all started together |
| **Plans** | `verify all` (the full gate), and `verify push` with the whole slow lane |
| **Comparison** | The same clones with `HANCRAFTED_SLOTS=off` |
| **Sampling** | Leases, tickets and system load every 200 ms. The start time of an empty Node.js process every second. |

There were two campaigns:

1. **First campaign.** The pool before profiles existed, with the tests as they were.
2. **Second campaign.** The clones got corrected limits in two tests, because these tests had failed for their own reasons. See [The first campaign](#the-first-campaign). A prototype of the profile rules ran first, then the real build. The prototype had 15 slots and the same step sizes as `agents`.

All results below come from the second campaign unless the text says otherwise. "10 + 10" means 10 gates in each of the two repositories at once.

### Gates that passed

| Load | Pool off | `agents` or its prototype | `shared` |
| --- | ---: | ---: | ---: |
| 1 CLI gate | 3 of 3 | 4 of 4 | 3 of 3 |
| 3 + 3 | 18 of 18 | 36 of 36 | 18 of 18 |
| 3 + 3, next to 8 busy programs | 6 of 6 | 6 of 6 | not tested |
| 10 + 10 | 59 of 60 | 78 of 80 before the lock fix, 40 of 40 after it | 40 of 40 |
| 10 + 10, push plan | 20 of 20 | 20 of 20 | not tested |
| **16 + 16** | **17 of 64** | **64 of 64**, 32 of 32 with the fixed build | **32 of 32** |

The one failure at 10 + 10 with the pool off was a race inside `mutex-processes.test.ts`, not a time limit. The same race failed one gate with the old pool on. It is fixed. The two failures with `agents` were [the lock defect](#the-lock-defect).

With the pool off at 16 + 16, every CLI gate failed in the setup of `update-command.test.ts`, which is now split into eight files. That setup has a fixed limit of 240 s. 15 of 32 skills gates failed in `setup-husky.test.ts`, at its fixed limit of 30 s. Neither limit grows with `HANCRAFTED_TIMEOUT_SCALE`. Higher limits might let these gates pass without the pool, as they did at 10 + 10. That was not tested.

### Time

The table shows the time until the last gate of a round ended.

| Load | Pool off | `agents` or its prototype | `shared` |
| --- | ---: | ---: | ---: |
| 1 CLI gate | 143–146 s | 150–153 s | 150–153 s |
| 3 + 3 | 269–284 s | 246–280 s | 346–347 s |
| 3 + 3, next to 8 busy programs | 337 s | 479 s | not tested |
| 10 + 10 | 865–875 s | 952–993 s | 1061–1084 s |
| 10 + 10, push plan | 1002 s | 1212 s | not tested |
| 16 + 16 | not comparable | 1650–1694 s | 1844 s |

At 16 + 16, the gates without the pool stopped after 942 s and 953 s because they failed. They did less work, so their time says nothing about speed.

`shared` is slower at 3 + 3 because only two test steps of 4 slots fit into its 10 usable slots. The third CLI gate waits.

### Load and responsiveness

| Load | Measurement | Pool off | `agents` or its prototype | `shared` |
| --- | --- | ---: | ---: | ---: |
| 3 + 3 | Busy cores, average | 13 | 13–14 | 9 |
| 3 + 3 | Node.js start, 95th percentile | 742–808 ms | 151–197 ms | 130–132 ms |
| 10 + 10 | Busy cores, average | 15 | 13–14 | 11 |
| 10 + 10 | Node.js start, 95th percentile | 2036–2174 ms | 178–191 ms | 156–159 ms |
| 10 + 10 | Peak system load | 324–364 | 36–42 | 19–31 |
| 16 + 16 | Node.js start, 95th percentile | 3709–3902 ms | 198–209 ms | 158 ms |
| 16 + 16 | Peak system load | 567–590 | 37–119 | 23 |

The pool never held more slots than its capacity in 141,399 samples of the second campaign. No lease or ticket was left after any round.

### How the profile values were chosen

- **Test step size.** The CLI test step alone took 282 s with 2 workers, 171 s with 3, 150 s with 4 and 143 s with 6. More than 4 workers gains little, because one test file sets the pace. A maximum of 6 once made a third gate wait, and that round took 339 s instead of 270 s.
- **Minimum of 3.** Before, a test step could start with 2 slots and keep them. In one round, a single CLI gate then took 245 s instead of 145 s.
- **No slots beyond the cores.** With 17 and 19 slots, a 10 + 10 round took 1001 s and 936 s. With 15 slots it took 952 s to 993 s. The gain is too small to give up the last free core.

### The lock defect

Three gates failed with the pool on: 2 of 40 `agents` gates at 10 + 10, and 1 of 20 in the round with 17 slots. In all three, the pool could not delete an old lock folder because another process was still writing into it. The error `ENOTEMPTY` failed the gate step that asked for slots.

The defect is older than the profiles. The first campaign did not hit it. After the fix, the pool leaves such a folder for a later cleanup.

The stress tests of the fix found a second, rarer error with the same cause. A rename failed with `ENOENT` when another process made the same folder again at the same moment. It appeared once in 70,893 lock entries. It is fixed too. No gate failed because of it. The gate rounds above ran with the first fix only.

A review of these two fixes found a third error, `EINVAL`, which macOS can give for the same collision. It appeared 4 times in about 83,000 repeats of the file operations alone, and never in a run of the whole lock. The pool now ignores every error when it gives back an outdated lock folder, because no process waits for that folder.

An independent review of that fix found three more places in the lock where the same collision could stop a gate: the final release after a stall of more than 10 s, the write of the owner file, and the move of an old folder to the trash. All three are fixed. After a failed operation, the pool checks whether the folder is outdated or gone, and goes on if it is. A direct test of the owner file race gave 9 `EINVAL` errors in about 443,000 repeats, and the folder was gone each time. A second review found that a folder that cannot be read counted as gone, which could hide a real disk error. Such an error now stops the step. The final lock then ran 97,945 entries on Node.js and Bun without an error, and never with two processes inside at once.

The table compares the original lock with the lock after the first two fixes. In each run, 8 processes took the lock without a pause for 80 s. All 12 runs shared the machine with 24 busy programs, and both versions ran at the same time.

| Version | Lock entries | `ENOTEMPTY` errors | `ENOENT` errors | Two processes inside at once |
| --- | ---: | ---: | ---: | ---: |
| Original lock | 31,664 | 27 | 0 | 0 |
| After two fixes | 31,894 | 0 | 0 | 0 |

With the first three fixes, 6 more runs under the same load gave 30,777 lock entries, no error, and never two processes inside at once.

A direct test of the `ENOENT` race repeated the colliding file operations for 40 s. It produced 1,713 errors before the second fix and none after it.

A test with 16 or 64 processes and no other load showed no error in either version, so it proves nothing.

### Crashes and order

| Test | Result |
| --- | --- |
| Kill a process that holds slots, 40 times | The slots were free again after 104 to 118 ms, 40 of 40 times. |
| Let a push, a commit and another plan wait together, 40 times | Push, then commit, then the other plan, 40 of 40 times. |
| Run the lock test 60 times next to 48 busy programs | 60 of 60 runs passed. |

### The first campaign

The first campaign gave 190 of 190 passed gates with the pool on and 16 of 130 with it off, at 5 + 5 and 10 + 10. That overstated what the pool does. Most of the failures came from tests with a fixed time limit:

- `mutex-processes.test.ts` in this repository stopped its worker processes after 4 s. All 44 failed CLI full gates failed only there.
- `harness-hooks.test.ts` in the skills repository stopped a hook after 5 s.

With corrected limits, the same load passes without the pool.

<details>
<summary>All 17 rounds of the first campaign</summary>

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

### Rounds that do not count

- The first stress round stopped because the CLI clones had no Git hooks installed. It was started again.
- The first CLI push run alone failed because the Mac went to sleep. The repeated run passed.
- In 14 short rounds of the second campaign, the CLI gates failed within seconds because the changed test file in the clones was not formatted. They were started again.

## Proof and signals

The levels mean the following:

- **Proof.** The raw logs show it directly. It holds for these commits, this machine and this load.
- **Strong signal.** Several measurements point the same way, but the step to the conclusion is an inference.
- **Weak signal.** There are few runs, or there is another possible cause.

### Proof

| Statement | Evidence |
| --- | --- |
| At 16 + 16, gates fail without the pool and pass with it. | 17 of 64 passed with the pool off, and 128 of 128 with it on, in 2 and 4 rounds. |
| At 10 + 10 and below, both repositories pass without the pool. | Corrected tests: 106 of 107 gates passed. The one failure was a test race that is now fixed. |
| The pool keeps its limit. | No sample above the capacity in both campaigns. |
| The pool cleans up after itself. | No lease or ticket was left after any round. |
| Slots of a crashed gate are free again at once. | 40 of 40 crashes, at most 118 ms. |
| A push overtakes other waiting gates. | 40 of 40 times. |
| The `ENOTEMPTY` and `ENOENT` lock errors are fixed. | Side by side under load: 27 errors in 31,664 lock entries before, none in 31,894 after. The direct test of `ENOENT`: 1,713 before, none after. |
| The machine starts programs faster with the pool on. | The 95th percentile of the Node.js start time was at most 0.22 s with the pool on and at least 0.74 s with it off, in every round of the second campaign with 3 + 3 gates or more. |
| GitHub closes an SSH connection that is idle for 7 minutes or more. | 5 of 5 connections closed. |

### Strong signals

| Statement | Evidence | What is missing for proof |
| --- | --- | --- |
| The `EINVAL` lock error is fixed in every place known to give it. | For each place, a test that injects the error fails without the fix and passes with it. | The error never appeared in a run of the whole lock, so there is no rate to compare. |
| No other rare error is left in the lock. | 97,945 lock entries with the final lock, 30,777 under load with the first three fixes, and 72 gates with the first fix gave no error. | Tests cannot rule out a rarer race. |
| The pool prevents the failures at 16 + 16 because it limits CPU load. | The slots setting was the only difference, and the failures are time limits at a system load above 560. | The cause of each single failure was not traced. |
| `agents` costs nothing at 3 + 3. | 6 rounds took 246–280 s, and 3 rounds without the pool took 269–284 s. | The order of the rounds was not random. |
| Keep-alive messages prevent the push failure. | Idle connections survived 15 and 30 minutes with them. | No real `git push` with a long hook was tested. |

### Weak signals

| Statement | Why it is weak |
| --- | --- |
| The failure rate with the pool on is close to zero. | Gates in one round are not independent, and the lock defect showed that rare failures can stay hidden for hundreds of gates. |
| Failures without the pool start between 10 and 16 gates per repository. | Nothing in between was tested, and the limit depends on the tests and the machine. |
| `agents` is slower next to other heavy programs. | One round for each setting. |
| The push plan takes about 20% longer with the pool on. | One round for each setting. |

### Not tested

- Linux, or a machine with fewer cores
- 16 + 16 without the pool, with time limits that grow with the load
- More than 16 gates per repository at once
- Live evals at this scale
- A Mac that sleeps while gates hold slots
- How an editor or a browser feels while gates run

### Decision

[Issue 14](https://github.com/hancrafted/cli/issues/14) asked for a measurement with 16 gates at once before deciding what happens to the pool. The result supports keeping it: on in repositories where many agents work, and off by default elsewhere, because a few gates at a time pass without it.

The [first measurement](../../../../docs/architecture/slot-pool-measurement.md) found no failure that the pool prevented with up to 8 gates of one repository. The second campaign agrees: the pool prevents failures only under heavier load.

## Further reading

- [Architecture sketch](../../../../docs/architecture/sketch.md): the design of the pool and the reason for each rule
- [First pool measurement](../../../../docs/architecture/slot-pool-measurement.md): up to 8 parallel gates of one repository
- [Pull request 30](https://github.com/hancrafted/cli/pull/30): turned the pool on in this repository
- [Skills pull request 262](https://github.com/hancrafted/skills/pull/262): turned the pool on in the skills repository

> [!NOTE]
> The raw logs and test scripts are not in the repository. The tables in this report are the only permanent record of the tests.
