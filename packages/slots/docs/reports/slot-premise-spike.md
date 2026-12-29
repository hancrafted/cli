---
title: Do parallel tests fail because of CPU contention?
description: 'The stopped trial before the pool was built, and the cause of each of its six test failures: tight timeouts and one test defect.'
type: report
date: 2026-12-13
---

# Slot premise spike (U-1): stopped, inconclusive

Premise under test: "concurrent test failures come from CPU contention, so admission control fixes them."

Status: **stopped by the operator after one concurrent round**, because it was taking too long. The decision taken instead: keep the `slots` design as sketched, behind a seam that can be switched off or deleted (sketch §2, "Slot pool isolation"). Fewer than 3 runs per condition, so every number below is inconclusive per the benchmark checklist.

Setup: fresh clones of origin/main in a scratch directory, 16-core arm64 Mac. Raw runs: `packages/slots/docs/reports/slot-premise-spike.runs.tsv`.

| round | condition | workload | exit | wall s | 1-min load at start | failures | rerun of failures |
|---|---|---|---|---|---|---|---|
| 0 | B (4 concurrent) | markdown-harness vitest + conformance | 1 | 107.5 | 4.90 | 5 | passed |
| 0 | B | skills `test:slow` | 1 | 74.3 | 4.90 | 1 | passed |
| 0 | B | typescript-ai-harness slow lane (clone 1) | 0 | 52.4 | 4.90 | 0 | |
| 0 | B | typescript-ai-harness slow lane (clone 2) | 0 | 52.8 | 4.90 | 0 | |
| 1 | A (alone) | typescript-ai-harness slow lane | 0 | 19.9 | 8.57 | 0 | |

What the one round suggests, not shows:
- All 6 concurrent failures passed on rerun, so they are load-sensitive flakes, the operator's reported pain, reproduced once.
- The typescript-ai-harness slow lane took 2.6× longer concurrent than alone (52.4 s vs 19.9 s) and did not fail: it already adapts workers to idle CPU.
- The failing tests are in markdown-harness (conformance and CLI subprocess tests) and the skills page-skeleton Playwright test. Their timeouts were not inspected, so "determinism bug vs CPU contention" is unclassified.
- No limiter was sampled (no `top`/`ps` during the round), so whether CPU was saturated is unknown.

Follow-up kept open in U2: classify the 6 failing tests (fixed timeouts or wall-clock assumptions are test fixes regardless of `slots`), and run the K-concurrent measurement with the pool on and off, which the isolation seam makes a one-flag comparison.

## U2d: the 6 failures classified

The scratch directory holds raw logs for rounds 1 to 3 (conditions A, B, CL, CN, CT) that the table above and `packages/slots/docs/reports/slot-premise-spike.runs.tsv` do not tabulate. In them, the same 5 markdown-harness tests failed in every concurrent run (B, CN) and in no serialized run (A, CL).

| test | class | cause | in this repo |
|---|---|---|---|
| markdown-harness `cli.test.ts` batch invocations | fixed timeout | 12 sequential spawns, 3.7 to 4.5 s alone, on vitest's 5 s default | `packages/markdown/src/packages/cli/tests/cli.test.ts`, under the 30 s project timeout in a bare `vitest run`; the gate overrode it to 5 s (see the correction) |
| markdown-harness `conformance-script.test.ts` (2 tests) | fixed timeout | a spawn chain of 6 or more processes, 2.6 to 4.1 s alone, on the 5 s default | deleted in U1c |
| markdown-harness `integrated-tier.test.ts` (2 folders) | fixed timeout | 6 or more sequential spawns per folder, 2.4 to 3.9 s alone, on the 5 s default | `conformance.test.ts`, which spawns in parallel under the 30 s timeout in a bare `vitest run` (see the correction) |
| skills `page-skeleton.slow.test.ts` | determinism bug | the contrast check samples right after `emulateMedia`, inside a 120 ms background transition | not in this repo's gate |

No failure is CPU contention without a test defect behind it. Reproduced in this repo: 216 markdown CLI and conformance tests pass with 32 CPU hogs on 16 cores. With 48 hogs and the old 5 s timeout, the batch test fails; with the 30 s timeout it keeps about 4.5× headroom. Both runs were a bare `vitest run`, so the 30 s figure did not describe the gate.

Consequence for the pool: the premise "contention causes the failures" holds only through tight timeouts, which the project's 30 s timeout removes once verify stops overriding it (see the correction). The pool's remaining case is wall time and machine responsiveness under K concurrent agents, which U2c measures. The skills contrast race is a grader bug that a pool would only hide; it belongs upstream in skills.

### Correction (U2e)

The U2d conclusion that the 30 s project timeout already covered the gate was wrong. `npm run gate` is `verify all`, and `packages/verify/src/budget/load.pure.ts` passed `--testTimeout=min(5000 × scale, 20000)` to vitest. That flag overrides the project's `testTimeout` (30 s fast, 120 s slow), so the gate ran the same markdown subprocess tests at 5 s. U2c measured it: every timeout failure of the gate was that flag firing, the gate with the pool off timed out from K=3, and no timeout occurred in the arm that dropped the flag (0 of 197 verifies). U2e removed the flag. Verify now hands the lease's timeout scale to the project's own config as `HANCRAFTED_TIMEOUT_SCALE`, and this repository's two vitest configs multiply their timeouts by it.

What stands: the failures came from tight fixed timeouts, not from CPU contention alone. What changes: the tight timeout was verify's own, so the 30 s figure above describes a bare `vitest run` and not the gate.
