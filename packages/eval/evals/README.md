# Evals

Headless evals of skills, starting with refine. Design: [decision record 0003](../docs/decision-records/0003-evals-live-in-root-evals.md). Tracing in Phoenix: [tracing/README.md](tracing/README.md).

## Run it

```bash
EVALS_LIVE=1 npm run evals -- --suite calibration --cli claude --cli copilot
EVALS_LIVE=1 npm run evals -- --suite calibration --ref a639531^1 --ref a639531
npm run evals -- view
```

The first runs a suite on the chosen CLIs. The second is the before/after: each CLI gets one column per ref, so every check sits side by side. The third opens the promptfoo viewer on the saved results.

| Flag              | Meaning                                                              |
| ----------------- | -------------------------------------------------------------------- |
| `--suite <name>`  | A suite by folder name (`calibration`) or id (`refine/calibration`). |
| `--case <id>`     | A case id, or `<suite>:<id>` when two suites share one. Repeatable.  |
| `--cli <name>`    | `claude` or `copilot`. Repeatable; default both.                     |
| `--ref <git ref>` | The skill is installed from this ref. Repeatable; default `HEAD`.    |
| `--runs <n>`      | Runs per case, per CLI and ref. Default 3.                           |
| `--no-trace`      | Skip trace links. Without it, links appear when Phoenix is up.       |
| `--dry-run`       | Print how many runs the filters select and stop.                     |
| `--root <folder>` | Discover suites under this folder instead of `evals/`.               |

A filter that names nothing that exists is an error that lists what does. Real CLIs spend subscription runs, so the command refuses without `EVALS_LIVE=1`. Setting `EVALS_CLAUDE_BIN` or `EVALS_COPILOT_BIN` points a CLI at another binary (the contract tests use a fake) and lifts the guard for that CLI. Runs never use a cache: the command passes `--no-cache` to promptfoo and the agents have no cache.

Each row of the viewer is one case on one CLI and ref. It shows the three run ids with their Phoenix trace links, and for every check two assertions, `<check>:pass@3` (some run passed) and `<check>:pass^3` (every run passed). A check marked `informational` is reported but never fails the row.

## Layout

```text
evals/
  core/        runner-neutral: types, graders, judge, scoring, suite discovery, workspace, run-case
  agents/      one adapter per CLI: claude.ts, copilot.ts, over a shared cli-agent.ts
  runners/     promptfoo/: the adapter that turns the core into a promptfoo eval
  fixtures/    fake-cli/: a fake CLI and a demo suite for the contract tests
  tracing/     local Phoenix and the Arize hooks
  <skill>/<suite>/   suites (below)
```

`core/` and `agents/` import nothing from `runners/` (`core/runner-swap.test.ts` proves it), so another runner can replace promptfoo without touching cases, adapters or graders.

## Write a suite

A suite is a folder `evals/<skill>/<suite>/` whose `suite.ts` default-exports a `Suite`. The runner discovers it; nothing else registers it.

```ts
import path from 'node:path';
import { outputContains, outputLacks, judgeGrader, type Suite } from '../../core/index.ts';

const suite: Suite = {
  id: 'refine/calibration',
  skill: 'refine',
  cases: [
    {
      id: 'a',
      phase: 'calibration',
      source: 'idea: a tool that counts words',
      fixture: path.join(import.meta.dirname, 'fixtures/a'),
      checks: [
        { id: 'skips-answered', grader: outputLacks('Which language') },
        { id: 'asks-workflow', grader: outputContains('workflow') },
      ],
    },
  ],
};
export default suite;
```

- **`source`** is what follows `/<skill> ` in the one message; set `message` to send something else, such as `recalibrate`.
- **`fixture`** is a folder copied over the root of the temporary workspace: the fixture skill home (`docs/agents/skill-home/refine/...`), `local/` files, a stub Source.
- **`checks`** each hold a `Grader`: `(evidence) => { pass, reason }`, sync or async. The evidence has `output` (the final answer), `files` (every text file the run left in the workspace, by relative path), `toolCalls` (name and input; Claude only for now), `exitCode` and `stderr`.
- **Ready-made code graders** in `core/index.ts`: `outputContains`, `outputLacks`, `outputMatches`, `lastLineContains`, `fileMatches`, `toolCallMatches`. Suite-specific graders live in the suite folder.
- **LLM judge**: `judgeGrader(rubric, ask)` builds the prompt and reads a `PASS: ...` or `FAIL: ...` line; `ask` is any `(prompt) => Promise<string>`. A reply with no verdict line fails.
- **`informational: true`** on a check reports without failing.
- Every grader needs a known-bad test: a recorded output it must fail.

Each run gets a temporary workspace: `git init`, the skill installed from the ref (`git archive`), the fixture copied in, one headless message sent, the workspace snapshotted for the graders and removed, even when the run fails.

## Tests

`npm run verify` runs the grader, adapter and runner tests against a fake CLI (`fixtures/fake-cli/`): no real CLI, Docker or network. The live smoke, `agents/live-smoke.test.ts`, runs one tiny message per real CLI and only with `EVALS_LIVE=1`; it never runs in `verify`, `test:slow` or CI.

Permissions: Claude gets an allow-list (`--allowedTools`, `acceptEdits`), Copilot gets scoped `--allow-tool` rules and `--trust-folder` for the throwaway workspace. Neither gets allow-all or a bypass.
