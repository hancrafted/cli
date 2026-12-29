---
title: First measurement of the slot pool
description: What up to 8 parallel gates of one repository showed with the pool on and off, and why the pool became off by default. The load tests that came later go up to 16 gates.
type: report
date: 2026-12-13
---

# Slot pool measurement (U2c)

Question: does the machine-wide slot pool (`@hancrafted/slots`, `HANCRAFTED_SLOTS=on|off`) earn its place? The operator's criterion, in order: (1) gate failures caused by CPU contention, meaning a step that fails when runs overlap but passes alone, above all in the slow lane and the hook plans; (2) wall time; (3) machine responsiveness. A longer wall time is acceptable if it brings contention failures to zero.

**Verdict: flip the default to off once verify stops lowering the project's test timeout. Do not delete the package yet.** With the timeout override removed, the pool prevented no contention failure at K=4 or K=8 (measured). Each run also took 14 to 25 % longer with the pool on. Its one real gain is responsiveness: the p95 latency of `node -e 0` stayed at 200 to 400 ms instead of 0.7 to 2.4 s (measured). Until the override is fixed, the pool reduces timeout failures from every run to about one run in ten, but the gate stays red either way because of the 3 s test budget (measured). Every label below is either measured, inferred or a guess.

## Setup

- Machine: 16-core arm64 Mac (`hw.ncpu` 16), pool capacity 15 (`cores - 1`).
- Workload: K APFS clones (`cp -c -R`) of a `git clone --local` of HEAD `4a22471` with `npm ci` already run. Each clone runs `node packages/cli/src/main.ts verify all`, or `verify push` in the hook rounds. `verify all` is the gate (`npm run gate`) and is CPU-bound: alone it uses 207 to 224 busy-core-seconds in about 26 s, and its vitest step takes 80 % of the wall time. `verify push` adds the slow lane (`pool-capacity.slow.test.ts`; this repo has no mutation script, so the mutation step is skipped).
- Conditions: alone (K=1, pool on), K concurrent with the pool off, and K concurrent with the pool on, where all K share one fresh `HANCRAFTED_STATE_DIRECTORY` per run. `CI`, `HANCRAFTED_LEASE` and `HANCRAFTED_CPU_SLOTS` were removed from the environment. The real `~/Library/Caches/hancrafted` was not touched.
- Two arms, so that the cause of the timeout failures could be isolated (see the next section):
  - **shipped**: the code exactly as at HEAD.
  - **shim**: identical, except that a `node_modules/.bin/vitest` wrapper in the clone drops the `--testTimeout=` argument that verify adds, so the project's own `testTimeout` (30 s fast, 120 s slow) applies. No source file changed. A check that the shim works: with `--testTimeout=1`, the markdown CLI suite passes 66 of 66 through the shim and fails 66 of 66 without it.
- Order: 5 rounds of the 10 `verify all` conditions (K=1, 4 and 8, off and on, both arms), rotated and reversed between rounds. Then 3 rounds of `verify push` per arm at K=4 and 8, and 3 rounds of `verify all` shipped at K=2 and 3 to find the K at which failures start. Each run starts after a 15 s settle window.
- Sampled every second: busy cores from `os.cpus()` deltas, running processes, vitest processes and `--maxWorkers` values from `ps`, and the sum of `holding.cpu` over the lease files and the ticket count. In a separate process, every 2 s: the latency of `node -e 0` and of `/usr/bin/true`.
- The raw data, harness and analysis scripts are kept outside the repository: `harness.mjs`, `harness2.mjs`, `probe.mjs`, `analyze.mjs`, `deep.mjs`, `classify.mjs`, `runs/round1..5`, `runs/push1..3`, `runs/pushshim1..3`.

## Cause of every timeout failure: verify lowers the project timeout

`packages/verify/src/budget/load.pure.ts` passes `--testTimeout=min(5000 × timeoutScale, 20000)` on the vitest command line. The command-line flag overrides `testTimeout: 30_000` in `vitest.config.ts` and `120_000` in `vitest.slow.config.ts`. With the pool off, `packages/cli/src/unbounded-pool.impure.ts` samples `timeoutScale` once, on the process's first `acquire`. That is the first phase-1 tool, while the machine is still idle, so the scale is 1 and the timeout stays at 5 s however loaded the machine becomes later. With the pool on, the scale is sampled at each grant. A test lease granted while the machine is busy gets a longer timeout; failures at 5766 ms and 5881 ms were observed. A lease granted during an idle moment still gets 5 s.

Every timeout failure below is that override firing. None comes from the repository's tests as configured. The U2d note "covered here by testTimeout 30s" holds for a bare `vitest run`, but not for the gate, because `npm run gate` is `verify all`.

## Primary metric: contention failures

A verify is red when its exit code is not 0. Each red verify falls into exactly one class: **timeout** (any `TestTimeoutError`), **other** (a test failed in another way), or **budget** (every test passed, but at least one ran past verify's fixed 3 s per-test budget, which is checked after all phases). Measured.

`verify all`:

| arm | K | pool | runs | verifies | red | timeout | other | budget only |
|---|---|---|---|---|---|---|---|---|
| shipped | 1 | on | 5 | 5 | 2 | 0 | 0 | 2 |
| shipped | 2 | off | 3 | 6 | 6 | 0 | 0 | 6 |
| shipped | 2 | on | 3 | 6 | 2 | 0 | 0 | 2 |
| shipped | 3 | off | 3 | 9 | 9 | **9** | 0 | 0 |
| shipped | 3 | on | 3 | 9 | 6 | 2 | 0 | 4 |
| shipped | 4 | off | 5 | 20 | 20 | **20** | 0 | 0 |
| shipped | 4 | on | 5 | 20 | 17 | 0 | 0 | 17 |
| shipped | 8 | off | 5 | 40 | 40 | **40** | 0 | 0 |
| shipped | 8 | on | 5 | 40 | 39 | 4 | 0 | 35 |
| shim | 1 | on | 5 | 5 | 0 | 0 | 0 | 0 |
| shim | 4 | off | 5 | 20 | 20 | 0 | 0 | 20 |
| shim | 4 | on | 5 | 20 | 15 | 0 | 1 | 14 |
| shim | 8 | off | 5 | 40 | 40 | 0 | 0 | 40 |
| shim | 8 | on | 5 | 40 | 39 | 0 | 2 | 37 |

`verify push` (hook plan, includes the slow lane):

| arm | K | pool | runs | verifies | red | timeout | other | budget only | slow lane run / red |
|---|---|---|---|---|---|---|---|---|---|
| shipped | 1 | on | 3 | 3 | 0 | 0 | 0 | 0 | 3 / 0 |
| shipped | 4 | off | 3 | 12 | 12 | **12** | 0 | 0 | 0 / 0 (stopped at phase 2) |
| shipped | 4 | on | 3 | 12 | 11 | 2 | 0 | 9 | 10 / 0 |
| shipped | 8 | off | 3 | 24 | 24 | **24** | 0 | 0 | 0 / 0 (stopped at phase 2) |
| shipped | 8 | on | 3 | 24 | 24 | 2 | 2 | 20 | 21 / **1** |
| shim | 4 | off | 3 | 12 | 12 | 0 | 0 | 12 | 12 / 0 |
| shim | 4 | on | 3 | 12 | 11 | 0 | 0 | 11 | 12 / 0 |
| shim | 8 | off | 3 | 24 | 24 | 0 | 0 | 24 | 24 / 0 |
| shim | 8 | on | 3 | 24 | 24 | 0 | 2 | 22 | 23 / **1** |

The failing tests, classified:

- **Timeout (override).** These are markdown subprocess suites: `cli.test.ts` "refuses invalid batch invocations" and "refuses --intents …", `check-paths.test.ts`, and dozens of `conformance.test.ts` cases. They are the same tests U2d named. None of them timed out in the shim arm: 0 of 197 shim verifies, 96 of them with the pool off at K=4 and 8.
- **Other, slow lane.** `pool-capacity.slow.test.ts` "never holds more cpu at once than the capacity …" failed on `expect(peaks.holders).toBeGreaterThanOrEqual(2)` (got 1). This happened twice, both times with the pool on at K=8: 2 of 66 slow-lane runs with the pool on, against 0 of 36 with it off. The test's inner pool admits by machine-wide idle (`floor(cores × idle)`), so load from outside the test can serialize its six inner runs. That makes the test contention-sensitive by design (inferred from the grant rule). Why only pool-on runs hit it is inferred, not measured: with the pool off, all K verifies move in step and reach the sleep-only slow lane together, while the pool staggers them so that one run's slow lane overlaps another run's CPU-bound test step.
- **Other, fast lane.** `host/src/ports.contract.test.ts` "node clock moves forward at least as far as it slept" got 19 ms for a 20 ms sleep. This happened 5 times, all with the pool on, and 0 times in the off runs. This is a determinism bug, a millisecond-rounding assertion on libuv's cached loop time; its link to the pool is unexplained (guess: chance plus the smaller worker count).
- **Budget.** The fixed 3 s per-test budget is crossed by the same markdown subprocess tests. "Refuses invalid batch invocations" sits at about 3 to 4.5 s even alone, so the budget turned 2 of the 5 shipped solo runs red. With the pool off, from K=2 up, the budget is crossed in every verify. With the pool on, it is crossed in 33 to 100 % of verifies, depending on K.

What this says about K. With the override in place, the pool-off gate starts timing out at **K=3**: 9 of 9 verifies at K=3, against 0 of 6 at K=2 (measured). Without the override, no timeout occurred at K=4 or K=8 in either condition. K=16 was not run.

## Secondary metrics: wall time and responsiveness

The median is taken over the runs; the range follows in brackets. Busy cores are the mean over each run's samples. The probe is the latency of `node -e 0`; its median while the machine was idle during the settle windows is 117 to 124 ms. Measured.

| arm | plan | K | pool | runs | makespan s | per-verify wall p50 / p90 / max s | busy cores | probe p50 ms | probe p95 ms |
|---|---|---|---|---|---|---|---|---|---|
| shipped | all | 1 | on | 5 | 26.5 [24.1–28.3] | 26.5 / 28.3 / 28.3 | 8.7 | 112 | 140 |
| shipped | all | 4 | off | 5 | 64.1 [56.9–72.5] | 63.9 / 72.2 / 72.5 | 14.6 | 346 | 759 |
| shipped | all | 4 | on | 5 | 80.1 [71.3–86.6] | 62.9 / 80.2 / 86.6 | 11.5 | 131 | 206 |
| shipped | all | 8 | off | 5 | 118.0 [116.4–125.7] | 117.8 / 125.5 / 125.7 | 15.4 | 956 | 2408 |
| shipped | all | 8 | on | 5 | 140.5 [128.9–158.0] | 119.2 / 140.5 / 158.0 | 13.9 | 164 | 322 |
| shim | all | 4 | off | 5 | 65.7 [64.4–69.3] | 65.7 / 69.2 / 69.2 | 14.2 | 308 | 878 |
| shim | all | 4 | on | 5 | 77.3 [66.3–82.1] | 58.7 / 77.3 / 82.1 | 11.7 | 138 | 198 |
| shim | all | 8 | off | 5 | 128.2 [118.0–136.2] | 127.9 / 136.0 / 136.2 | 15.5 | 730 | 1802 |
| shim | all | 8 | on | 5 | 146.4 [128.2–158.6] | 112.6 / 143.6 / 158.6 | 14.0 | 154 | 259 |
| shim | push | 4 | off | 3 | 77.9 [69.2–81.4] | 77.3 | 14.0 | 282 | 725 |
| shim | push | 4 | on | 3 | 89.5 [71.2–107.2] | 76.7 | 12.6 | 139 | 238 |
| shim | push | 8 | off | 3 | 134.4 [133.8–139.7] | 133.5 | 14.9 | 717 | 1726 |
| shim | push | 8 | on | 3 | 161.5 [151.4–162.7] | 142.9 | 13.7 | 167 | 359 |

- **Makespan.** With the pool on, median makespan is 14 to 25 % longer (12 to 27 s). The ranges overlap except in the shipped arm at K=8. Median per-verify wall time is about equal; the cost is in the tail. With the pool off, all K runs share the CPU and finish together. With the pool on, the first runs finish earlier and the last one up to 46 s after the median.
- **Responsiveness.** With the pool on, probe p95 stays within 1.6 to 3.0× of idle; with it off, it reaches 6 to 20× (2.4 s at K=8). `/usr/bin/true` stayed at 13 ms p95 and 49 ms at most over 3859 probes, so the delay comes from scheduling a CPU-heavy process, not from fork/exec.

## What limits each number

- **Limiter: CPU (measured).** With the pool off, busy cores average 14.2 to 15.5 of 16, and the run queue reaches 250 processes at K=8, where up to 130 vitest processes run at once (every vitest gets `--maxWorkers=15`). With the pool on, the lease sum peaks at exactly 15 and vitest processes stay at 15 to 19.
- **Why not double: the arithmetic (measured).** One verify costs about 215 busy-core-seconds, so 4 of them cost about 870, and the samples agree (873 to 910). At 16 cores the floor is about 55 s for K=4 and about 110 s for K=8. With the pool off, runs reach 83 to 93 % of that floor; with it on, 69 to 79 %.
- **Where the pool loses time (measured).** While tickets wait, busy cores average 14.5 to 15.3, so cores are not left idle while waiters queue. But the leased slots average only 10.9 to 11.9 of 15. Work the pool does not count fills the gap: busy cores exceed leased cpu by 3.6 to 4.4 on average, because a vitest main process and the threads of oxlint, tsgolint and fallow go beyond the 4 slots a tool is counted at. The grant's `floor(cores × idle)` ceiling then holds back admission. The pool therefore serializes on real CPU, not on slots, and the end of each run, when fewer verifies remain, runs below 16 cores. That is the 14 to 25 %.
- **Noise.** The 1-minute load average at the start of a run ranged from 7.6 to 130, because it trails earlier runs. A better gauge is busy cores in the last 3 s of the settle window: 0.5 to 2.7 in the `verify all` rounds and up to 6.7 in the push rounds. During the push rounds another session ran a gate (tsc, eslint, prettier) in another repository, so push-round wall times carry that noise. Conditions were interleaved so that both sides saw it.
- **Run counts.** 5 runs per condition for `verify all` and 3 for push and for K=2 and 3. The failure counts are far from chance at K≥3 (with the pool off, 105 of 105 shipped verifies at K≥3 timed out, against 0 of 96 in the shim arm). The 2 slow-lane and 5 clock failures are too few to call a difference between on and off.
- **Work happened (measured).** With the pool off, no `slots` directory was ever created, no lease was written, and `--maxWorkers=15` was seen. With the pool on, the lease sum peaked at 15, up to 45 tickets waited at once, and waiters existed in 49 to 73 % of samples at K=4 and 8. Every concurrent run completed both phases, except shipped pool-off push runs, which stop at phase 2 on the red test step and so never reach the slow lane. That is why the push table also has a shim arm. Budget failures do not shorten a run, because the budget is checked after the last phase. Timeout failures do: an abandoned test does less work. This is a second reason for the shim arm, which runs the same workload under both pools.
- **Not measured.** `verify commit` was not run. In a clean clone, its `vitest --changed` selects nothing; its other steps, apart from `lint-staged`, are a subset of `verify all`, so the `verify all` failures bound it from above (inferred). K=16 and `eval` were not run either.

## Pool health

- **Lease leaks: none (measured).** 0 leases and 0 tickets were left after each of 51 pool-on runs.
- **Starvation: none seen (measured).** Every pool-on verify finished, and the slowest finished up to 46 s after the median at K=8. FIFO admission with backfill shows up as tail latency, not as a stuck waiter.
- **Idle cores while waiters queue: no (measured).** Waiting samples average 14.5 to 15.3 busy cores. **Underfilled slots while waiters queue: yes**, and this is by design. Leased cpu averages about 11 of 15 because the pool undercounts tools that spawn their own threads (`TOOL_CPU_CEILING` 4 against what oxlint and tsgolint actually use), and the idle ceiling corrects for it.
- **The pool's own slow test is load-sensitive (measured, 2 of 66).** It needs ≥2 inner holders, but its inner pool admits by machine idle, so concurrent outside load can make it fail.

## Verdict and the conditions it rests on

1. **With the override as shipped (measured).** The pool buys a large reduction in timeout failures: from 100 % of verifies at K=3, 4 and 8 to 0 to 22 % (2 of 9 at K=3, 4 of 60 pool-on `all` verifies at K=4 and 8, and 4 of 36 push verifies). It does not bring them to zero. Neither condition gives a green gate under overlap, because the 3 s budget is crossed in most pool-on verifies and in every pool-off verify from K=2 up.
2. **With the override removed (measured, shim arm, K=4 and 8).** No timeout occurred in either condition. The slow lane passed 36 of 36 with the pool off and 64 of 66 with it on. The pool has **no correctness case** at these K and costs 14 to 25 % in makespan. What remains is responsiveness, which the operator ranks as secondary. Applying the operator's criterion: **flip the default to off.** Keep `packages/slots` behind the flag, since ARCH-005 keeps it deletable, until a K=16 shim run shows whether timeouts reappear at higher load (inferred: the 30 s timeout left about 4.5× headroom in U2d, and K=8 here is roughly 8× demand on 16 cores, so K=16 is the first place to look). Delete it if K=16 stays at zero.
3. **Whatever happens to the pool**, two verify defects keep an overlapped gate red, and neither belongs to the pool. The first is the `--testTimeout` override, sampled once per process with the pool off; the coordinator is fixing it separately. The second is the fixed 3 s test budget, which is crossed alone 2 times in 5 and almost always under overlap. It needs scaling by `timeoutScale`, a load-aware threshold, or a warning instead of a failure. The `pool-capacity.slow.test.ts` holder assertion and the `ports.contract.test.ts` 20 ms assertion are test-determinism bugs.
