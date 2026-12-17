# U6j eval layout and checks

Status: all six checks exited 0. The operator approved EVL-001 through EVL-004, including revised EVL-004 section 2. U6j remains unticked. Branch `u6j-copilot` only. No push.

## Changes

- `packages/adr/packs/packs.json`: optional `evl`, domain `harness-eval`. `adr sync` installed the ADRs, rules, tests and links. `init` and `update` use the existing pack planner.
- `packages/eval/evals/skills/`: only `refine` and `hancrafted-setup`. The setup tests moved to `packages/eval/skills/hancrafted-setup/tests/`.
- `packages/eval/evals/harness/smoke/`: the fake CLI suite. Private `fake-cli` configs take precedence. Run, regrade and export share the lookup.
- `packages/eval/evals/harness/proofs.test.ts`: one runner for 11 suites, 33 cases with 33 proof entries, 23 fixtures, 204 input files and 251 claims. Each `fixtures/fixtures.json` binds case IDs to intended folders. Claims include `explore-close-shown` intent and all three saved profiles.
- `packages/eval/evals/skills/refine/graders/llm-judge/`: four offline target checks. Live tests were not run.
- `harness.config.json`: smoke and skill test zones. Regenerated `.fallowrc.json`. Updated the U5b keep list and removal ledger.
- `packages/init/src/integrations/eval-template.pure.ts`: the seeded example includes proof rounds and grader examples. `packages/eval/evals/harness/grader-kit.json` adds the shared grader test and examples. The operator approved `node:fs`, `node:path` and `vitest` in `grade.test.ts` only. `packages/init/src/integrations/eval.test.ts` still requires all relative imports to resolve within the kit.
- `scripts/parity-init.allowlist.json`: the tree and report must now contain the six seed additions and three kit additions. The comparator still rejects missing and unexpected differences.

## Commits

- `d8a9454b` ships the optional EVL pack, layout changes, offline tests, generated assets and red proofs.
- `db46bbe7` records the binary update in `.hancrafted/manifest.json`. The update produced no effects or conflicts.
- `3875d065` uses the shared plant library for isolated replays. The first gate rejected the private helper. The replay reproduced the same TSV and the full gate passed.

## Red proofs

`bash .audit/u6j-planted-reds.sh` replays the original checks from `683c2003` and the current checks in isolated folders. `.audit/u6j-planted-reds.tsv` records each result. All 107 rows went from 0 to 1. The first 38 static pairs ran before deletion. The follow-up replay also paired seven dynamic checks.

| Former check | Replacement | Plant names |
| --- | --- | --- |
| Suite folder and filename | EVL-001 `suite-files` | loose, missing-suite, wrong-stem |
| ID, description, suite, reason, uniqueness | EVL-002 `case-identity` | id, description, suite, reason, sentence, length, multiline, duplicate, mixed, shared-code |
| Zero weight and leaked proof or example | EVL-002 `case-scoring` | zero, leak-proof, leak-labeled-outputs, leak-examplespath, leak-pathproofpath |
| Fixture path, state name and reserved names | EVL-003 `case-fixture` | missing-fixture, one-word, deny |
| Grader and rubric references | EVL-004 `grader-references` | grader, rubric |
| Grader kind, layout, shared files and tests | EVL-004 `grader-folders` | kind, loose-grader, entry, extra, no-live, human, judge-entry, negative, extension, shared |
| Test titles, nesting and example use | EVL-004 `grader-examples` | title, no-fail, parameterized, describe, unused |
| Discovery and proof replay | `proofs.test.ts` | good, bad, no-proof, smoke-proof |
| Phase, coverage, absence and comparisons | `proofs.test.ts` | session-phase, missing-spec, absence, twin, phase, coverage, holder |

Additional plants: extra-test, no-config, smoke-extra, swapped, hidden, scope, criterion, clean, concern, intent, expired, valid and local. Logs: `/private/tmp/u6j-copilot/plants/`.

## Checks

Logs under `/private/tmp/u6j-copilot/`.

| Check | Exit | Log |
| --- | --- | --- |
| `npm run gate` | 0 | `gate.log` |
| `npx vitest run -c vitest.slow.config.ts` | 0 | `slow.log` |
| `node packages/cli/src/main.ts verify build` | 0 | `verify-build.log` |
| `U5D_RUNS=2 sh .audit/u5b-fake-cli-baseline.sh cli dist/hancrafted` | 0 | `baseline.log` printed `SAME` twice. |
| `node packages/cli/src/main.ts update --check` | 0 | `update-check.log` |
| `node packages/cli/src/main.ts markdown check --each packages/eval/skills` | 0 | `markdown.log` |

## Open

Archgate reports a nonblocking EVL-004 Decision briefing length advisory, 2,342 characters against 2,000. The approved text stays intact. The Phoenix live test only changed its results path. Its existing network access remains confined to the opt-in lane. No live evals ran. The grader authoring skill remains deferred.
