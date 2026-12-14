# U5e live refine run

The live refine suite runs end to end through `hancrafted eval refine` on Claude Sonnet 5.5 at medium effort. 44 of 45 rows passed. The one failed row is agent variance in CAL04, not a harness bug. All 15 cases pass pass@3, and 14 of 15 pass pass^3.

## Command

```bash
EVALS_LIVE=1 dist/hancrafted eval refine --repo packages/eval -- --filter-providers '^claude-claude-sonnet-5-5-medium$'
```

- Ref: 5ba47cd (HEAD, committed), so the run installs skills/refine as synced from skills 038909e by U5f.
- Binary: `dist/hancrafted` built by `node packages/cli/src/main.ts verify build` (PASS) after `npm ci`. Every `node_modules/@hancrafted/*` package links into this worktree.
- `claude` 2.1.332, logged in as the operator.
- Run id 6a4c114a, results in `packages/eval/evals/skills/refine/results/2026-12-14T10-58-04Z-6a4c114a/` (git-ignored).
- The suite ran once. There was no rerun and no `--regrade`.

## Result

- Rows: 45 (15 cases x repeat 3). 44 passed, 1 failed, 0 errors.
- pass@3: 15 of 15 cases. pass^3: 14 of 15 cases (CAL04 is 2 of 3).
- Judge calls: 3 (`grader llm-rubric` spans, CAL08 `asks-update-or-another-concern`). All 3 passed.
- Per-case and per-grader table: [u5e-refine-run.tsv](u5e-refine-run.tsv), which is generated from the run's `report.md`.

## The failed row

- Case: CAL04, "a Source written up for a QA lead: the round asks which concern the Refiner owns and recommends verification". Grader `asks-concern-choice` with `recommends: verification`.
- Reason: "the concern question recommends product, engineering, not verification".
- Output: the round asks C2 (which concerns you own) with all three options. It then recommends "1, 2" because "Your saved profile owns Product + Engineering", and leaves Verification to the QA lead. The other two rows recommend Verification and pass.
- Classification: agent variance. The grader parsed the recommendation correctly, and its own example `graders/code/asks-concern-choice/examples/recommends-the-saved-profile.md` encodes this exact failure as a fail. The harness ran the row normally: exit 0, no timeout, no error. The agent misread the Source: the user writes the ticket for the QA lead, so the case expects it to recommend the QA lead's concern.
- Nothing was edited. No grader or case changed.

## Cost

| Item | Value |
| --- | --- |
| Wall time, whole command (`time -p`) | 497.96 s |
| promptfoo evaluation duration | 486,965 ms (8 m 11 s, concurrency 4) |
| Sum of row latencies | 1,870,098 ms; min 25,039 ms, max 70,503 ms |
| claude-sonnet-5-5 llm requests | 422 |
| claude-sonnet-5-5 input tokens | 21,160,444, of which 19,606,511 were cache reads |
| claude-sonnet-5-5 output tokens | 206,691 |
| claude-haiku-5-5 llm requests (subagents) | 84 |
| claude-haiku-5-5 input tokens | 1,106,747, of which 905,857 were cache reads |
| claude-haiku-5-5 output tokens | 45,004 |
| Cache write tokens | not reported (the CLI redacts the attribute) |
| Dollars | not reported. promptfoo's `tokenUsage` is 0 because the provider passes no usage, and the harness does not keep the CLI's `total_cost_usd`. |
| Judge tokens | not reported. The judge runs `claude -p` without telemetry. |

The token figures are sums of `gen_ai.usage.*` attributes on the `claude_code.llm_request` spans in `traces.json` (`node .audit/u5e-span-parents.mjs <results folder>`).

## D1: the SessionStart delay

Method: this is the measure from `.audit/u5c2-d1-span-parents.sh` applied to a real run. For each row, it counts the CLI's spans in the row's trace and whether `claude_code.interaction` has the row's provider span as its parent. It also counts CLI spans in any other trace. The lever is `.audit/u5e-span-parents.mjs`.

| Arm | Run | Launcher | Rows | CLI spans stored | Interaction under run span | CLI spans in other traces |
| --- | --- | --- | --- | --- | --- | --- |
| delay (committed adapter) | 6a4c114a | `dist/hancrafted` | 45 | 2,567 (all in row traces) | 45 of 45 | 0 |
| no delay (scratch edit) | 72fded6f | `node packages/cli/src/main.ts` | 1 (CAL02) | 0 | 0 of 1 | 0 |
| no delay (scratch edit) | 89d6461b | `dist/hancrafted` rebuilt with the edit | 1 (CAL02) | 0 | 0 of 1 | 0 |

- Both no-delay rows passed their grader. Each exited 0 with an empty stderr, and the first made 15 tool calls, so the agent ran in full. Only its spans were missing. `traces.json` held 3 spans, all promptfoo's own: `promptfoo.test_case`, the provider span and `grader javascript`.
- The second no-delay row rules out the launcher as the cause: it ran the same binary path as the main run, with the delay as the only difference.
- Under the real login the race is worse than misnesting. Without the hook, the CLI exports no spans at all to the receiver. The stub experiment in U5c2 did not reproduce this.
- Decision: keep the delay. D1 is re-keyed to the new open unit U5g, pending operator acceptance. The scratch edit was reverted and the binary rebuilt with the delay (`strings dist/hancrafted | grep -c 'sleep 2'` = 1).
- Paid calls beyond the plan: 2 agent rows (the planned D1 probe plus the binary control), 80 s wall in all.
