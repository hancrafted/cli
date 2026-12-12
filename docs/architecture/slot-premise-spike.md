# Slot premise spike (U-1): stopped, inconclusive

Premise under test: "concurrent test failures come from CPU contention, so admission control fixes them."

Status: **stopped by the operator after one concurrent round**, because it was taking too long. The decision taken instead: keep the `slots` design as sketched, behind a seam that can be switched off or deleted (sketch §2, "Slot pool isolation"). Fewer than 3 runs per condition, so every number below is inconclusive per the benchmark checklist.

Setup: fresh clones of origin/main in a scratch directory, 16-core arm64 Mac. Raw runs: `.audit/spike-slots-runs.tsv`.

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
