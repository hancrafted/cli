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
> **Result.** With 16 gates per repository at the same time, 128 of 128 gates passed with the pool on. With the pool off, 17 of 64 passed, and none of the 32 CLI gates did. The failing tests have time limits that do not grow with the load.
>
> With 10 or fewer gates per repository, the pool is not needed to pass: once the tests with fixed time limits were corrected, 106 of 107 gates passed without it. There, the pool buys a responsive machine and mostly costs time: at 10 gates per repository, about 12% with the `agents` profile and 23% with `shared`.
>
> The tests also found a defect in the pool itself, which failed 3 gates. It is fixed. See [The lock defect](#the-lock-defect).

## Contents

- [Why it exists](#why-it-exists)
- [Recommended settings](#recommended-settings)
- [Use it](#use-it)
- [How it works](#how-it-works)
- [Long pushes to GitHub](#long-pushes-to-github)
- [Measurements](#measurements)
- [Proof and signals](#proof-and-signals)
- [Known limits](#known-limits)
- [Further reading](#further-reading)

## Why it exists

Several agents often work at once, each in its own worktree or repository, and each one runs the full gate. Without coordination, every gate starts one test worker for each core but one. Sixteen gates on a 16-core machine then start up to 240 test workers.

The tests become slow, and some reach a time limit. The gate reports a failure although the code is correct.

With the pool on, you can expect the following:

- **No failures from overload.** A gate waits for CPU instead of running into a time limit.
- **A responsive machine.** Other programs still get CPU time.
- **Longer rounds.** A gate can wait for a slot, and some cores stay free on purpose.

## Recommended settings

A **slot profile** is a named set of numbers that tells the pool how much of the machine to use. Choose the profile by who uses the machine:

| Who uses the machine | Setting | Why |
| --- | --- | --- |
| You work on it while agents run gates | `slots: "on"`, profile `shared` | Leaves a quarter of the cores outside the pool. With 3 gates per repository, about 7 of 16 cores stayed idle. |
| Only agents use it | `slots: "on"`, profile `agents` | Uses all cores but one. With 3 gates per repository, it was as fast as no pool. |
| One gate at a time | `slots: "off"` | Nothing competes for the CPU, and a single gate is about 5% faster. |
| CI | nothing to set | The pool turns itself off when `CI` is set. |

`shared` is the default. `slots` is a setting of each repository. The profile is your own setting and applies to all your repositories, because they share one pool.

The number of slots follows from the number of cores. Only the 16-core row was measured. The other rows are calculated.

| Cores | `shared`: slots, of which kept free for pushes | `agents`: slots, of which kept free for pushes |
| ---: | ---: | ---: |
| 8 | 6, 1 | 7, 1 |
| 10 | 7, 1 | 9, 1 |
| 12 | 9, 1 | 11, 1 |
| **16** | **12, 2** | **15, 2** |
| 24 | 18, 2 | 23, 2 |

## Use it

### Turn it on and choose a profile

Turn the pool on for a repository in its `harness.config.json`:

```json
{
	"slots": "on"
}
```

Choose the profile for all your repositories. You can do this in any folder:

```bash
hancrafted slot init
```

The command asks for a profile and writes it to `~/.config/hancrafted/config.json`. Without this file, the profile is `shared`. Run the command again to change your choice.

In a script, name the profile:

```bash
hancrafted slot init --profile=agents
```

Add `--check` to see the change without writing it. The command changes only `slotProfile` and keeps your other settings. It writes the file again as formatted JSON. It does not turn the pool on.

To override the files for one command, use the environment:

```bash
HANCRAFTED_SLOTS=on HANCRAFTED_SLOT_PROFILE=shared hancrafted verify all
```

The first rule that applies decides whether the pool is on:

1. On Windows, the pool is off.
2. `HANCRAFTED_SLOTS=on` or `HANCRAFTED_SLOTS=off` decides.
3. When `CI` is set, the pool is off.
4. `slots` in `harness.config.json` decides.
5. Otherwise, the pool is off.

> [!NOTE]
> Rule 3 means that a green CI run says nothing about the pool.

### Change a profile or add one

Nothing in a profile is fixed. `slotProfiles` in `~/.config/hancrafted/config.json` changes a built-in profile or adds a new one. A new profile takes every field that you leave out from `shared`.

```json
{
	"slotProfile": "quiet",
	"slotProfiles": {
		"quiet": { "cpuPercent": 50 }
	}
}
```

| Field | `shared` | `agents` | Effect |
| --- | ---: | ---: | --- |
| `cpuPercent` | 75 | 100 | Share of the cores that become slots. At least one core always stays outside the pool. |
| `pushReserve` | 2 | 2 | Slots kept free for `verify push`. The pool never keeps more than a sixth of its slots free. |
| `toolMaximum` | 2 | 2 | Most slots that a tool step, such as lint, asks for. |
| `testMinimum` | 3 | 3 | Fewest slots that a test step starts with. |
| `testMaximum` | 4 | 4 | Most slots that a test step asks for. |

A wrong value or a broken file never fails a gate. The pool ignores it, and `hancrafted slot` names it.

### See who holds slots

Run the status command in a checkout where the pool is on:

```bash
hancrafted slot
```

`hancrafted verify --status` prints the same. Where `slots` is off, both say that the pool is off, even if gates of other repositories hold slots.

An idle pool on a 16-core machine prints:

```text
slot pool: 0 of 12 cpu slots held, 2 kept free for pushes
holding: nothing
waiting: nobody
slot profile: shared: cpuPercent 75, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4
slot settings: /Users/you/.config/hancrafted/config.json (not found, using defaults)
```

When gates run, each holder and each waiter gets one line with its CPU slots, its step and its worktree.

### Settings

| Setting | Where | Default | Effect |
| --- | --- | --- | --- |
| `slots` | `harness.config.json` | `"off"` | Turns the pool on or off for the repository. |
| `slotProfile` | `~/.config/hancrafted/config.json` | `"shared"` | Chooses the profile for all your repositories. |
| `slotProfiles` | `~/.config/hancrafted/config.json` | not set | Changes or adds profiles. |
| `HANCRAFTED_SLOTS` | environment | not set | `on` or `off`. Overrides the file and `CI`. |
| `HANCRAFTED_SLOT_PROFILE` | environment | not set | Overrides `slotProfile`. |
| `HANCRAFTED_CPU_SLOTS` | environment | from the profile | Sets the number of slots. Use the same value in every process that shares the pool. |
| `XDG_CONFIG_HOME` | environment | `~/.config` | Moves your settings file to `$XDG_CONFIG_HOME/hancrafted/config.json`. |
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

A file-based lock allows one process at a time to change these files. The [architecture sketch](../../architecture/sketch.md) explains the lock and the reasons for each rule.

## Long pushes to GitHub

The pool does not solve one problem that long gates cause. Git opens the SSH connection before it runs the pre-push hook. If the hook runs for a long time, the connection is idle, and GitHub closes it. The push then fails although the checks passed.

The table shows how long an idle SSH connection to GitHub survived on 25 December 2026, with one connection for each time:

| Idle time | Default SSH settings | With keep-alive messages |
| --- | --- | --- |
| 300 s | survived | not tested |
| 420 s, 600 s, 720 s | closed | not tested |
| 900 s, 1800 s | closed | survived |

A single gate is well below the limit. A push that waits next to many other gates can pass it: with 10 pushes per repository, a CLI push took about 20 minutes.

Use one of these two ways to avoid the failure:

- Run `hancrafted verify push` before `git push`. The run leaves a pass stamp, so the push skips the checks for the same commit.
- Keep the connection open:

  ```bash
  git config --global core.sshCommand "ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=10"
  ```

If a push already failed this way, push again. The stamp also applies then.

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

The [first measurement](../../architecture/slot-pool-measurement.md) found no failure that the pool prevented with up to 8 gates of one repository. The second campaign agrees: the pool prevents failures only under heavier load.

## Known limits

- **A slot is a count, not a limit.** A tool step with 2 slots can still use more cores.
- **Environment overrides can disagree.** If one process runs with `HANCRAFTED_SLOT_PROFILE=agents`, it can fill the cores that `shared` leaves free. Repositories cannot disagree, because the profile is one setting for each user.
- **Repositories with the pool off do not wait.** Their gates use any core, and the pool only sees the CPU load.
- **Different versions share one pool.** An older `hancrafted` can still give a test step up to all free slots. Update all repositories on a machine together.
- **Sleep can release live leases.** After more than 60 s of sleep, the pool can treat running steps as dead. It then runs up to about twice its capacity until the old steps end.
- **The unit tests finish on one file.** The markdown `conformance.test.ts` takes about one minute and starts late, so it is the last file to finish.

## Further reading

- [Architecture sketch](../../architecture/sketch.md): the design of the pool and the reason for each rule
- [First pool measurement](../../architecture/slot-pool-measurement.md): up to 8 parallel gates of one repository
- [Pull request 30](https://github.com/hancrafted/cli/pull/30): turned the pool on in this repository
- [Skills pull request 262](https://github.com/hancrafted/skills/pull/262): turned the pool on in the skills repository

> [!NOTE]
> The raw logs and test scripts are not in the repository. The tables in this report are the only permanent record of the tests.
