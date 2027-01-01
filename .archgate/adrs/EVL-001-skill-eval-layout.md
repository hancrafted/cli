---
type: adr
id: EVL-001
title: 'Skill Eval Layout'
domain: harness-eval
rules: true
files: ['**/evals/skills/**', '**/evals/harness/smoke/**', 'harness.config.json', 'hancrafted.config.yaml']
paths: ['**/evals/skills/**', '**/evals/shared/**', '**/evals/harness/smoke/**']
description: 'A skill eval contains only the promptfoo config, cases, fixtures and graders. Each suite has one case file named for its folder, and what several suites use is in one shared folder.'
---

# Skill Eval Layout

## Context

For a skill author, copying a working eval is the shortest way to start another. A loose test comes along for the copy even when it checks the original skill. A loose case file has the opposite problem. The glob `cases/*/*.json` never runs it.

Keeping an allowlist per skill makes every new skill a config change. Looking only for promptfoo configs misses a suite whose config was deleted. A common folder layout lets a check find both mistakes before a run.

## Decision

### 1. Eval parts (📜 Rule: `eval-parts`)

1. `evals.suiteFolders` in `hancrafted.config.yaml` names the folders that hold suites, `evals/skills/` by default. Each of them MUST hold only skill folders. Each skill folder MUST contain `promptfooconfig.yaml`. Only `cases/`, `fixtures/` and `graders/` MAY accompany it.
2. Tests of a skill's own files MUST live with the skill. Tests that run across skills MUST live under `evals/harness/`. A grader's tests belong with its grader under EVL-004. Shared graders and fixtures are in the folder that `evals.sharedFolder` names, `evals/shared/` by default.
3. The smoke suite for the eval runner is part of the Acceptance suite of the package that holds the runner. It follows the same layout, case, fixture and grader rules as a skill eval. Installing the pack does not require an adopter to create a smoke suite.
4. Generated, ignored run results are not authored entries. A committed result MUST fail. A skill with a config alone needs no empty folders.
5. The rules MUST NOT read the config. They find a suite by its `promptfooconfig.yaml`, in any folder, and leave out the test data in `acceptance/`, except the smoke suite (§1.3). In `evals/skills/` they also find a skill folder without that file.

### 2. Suite discovery (📜 Rule: `suite-files`)

1. Each entry directly under `cases/` MUST be a suite folder. Each suite folder MUST contain `<suite>.json` and MAY contain `proof/`. No other direct entries are allowed.
2. Proof data MUST sit one level deeper, under `cases/<suite>/proof/`. It MUST NOT match the case glob.

## Do's and Don'ts

### Do's

1. **DO** put the config next to the folders it reads. (Decision 1, 📜 Rule: `eval-parts`)
2. **DO** keep a test of a skill's reference notes beside the skill. (Decision 1)
3. **DO** run the smoke suite with the Acceptance suite of the eval runner. (Decision 1)
4. **DO** put the cases of `echo` in `cases/echo/echo.json`. (Decision 2, 📜 Rule: `suite-files`)
5. **DO** store the proof index in `cases/echo/proof/proof.json`. (Decision 2)
6. **DO** put a grader or a fixture that several suites use in `evals.sharedFolder`. (Decision 1)

### Don'ts

1. **DON'T** put a test directly in a folder of `evals.suiteFolders`. (Decision 1)
2. **DON'T** commit a run report beside the config. (Decision 1)
3. **DON'T** create a dummy skill to host the smoke suite. (Decision 1)
4. **DON'T** put `echo.json` directly in `cases/`. (Decision 2)
5. **DON'T** leave `old.json` beside `echo.json` after a rename. (Decision 2)

## Consequences

**Positive:**

1. **Discovery:** the case glob finds every suite file.
2. **Isolation:** the case glob excludes proof rounds.
3. **Ownership:** a skill test moves with the skill it checks.
4. **Reuse:** a new skill needs no copy of the shared tests.
5. **Smoke coverage:** the runner has an example independent of any one skill's cases.

**Negative:**

1. Renaming a suite changes both the folder and its case file.
2. A reader looking for all tests of a skill must also look outside its eval.
3. A second case file needs a separate suite.

**Risks:**

1. **No suites found.** **Mitigation:** the offline runner checks that it discovered its expected skills and smoke cases independently of the case glob.
2. **A custom config selects fewer cases.** **Mitigation:** review the `tests` glob against the suite tree.

## Compliance and Enforcement

**Not built yet:** the keys `evals.suiteFolders` and `evals.sharedFolder`, the shared folder, and the smoke suite inside the Acceptance suite. The Story `one-config` builds the keys and the search of §1.5, and the Story `eval-evidence` the rest. Until then, the suites are in `evals/skills/`, the shared graders in `evals/harness/graders/` and the smoke suite in `evals/harness/smoke/`, and both rules read these fixed folders.

1. **Archgate:** `eval-parts` and `suite-files` report errors on the authored tree. Neither runs promptfoo.
2. **Review:** in a folder that a project chose itself, a suite without `promptfooconfig.yaml`, which no rule finds. Check the subject of each moved test. Run the smoke suite with a stand-in CLI.

**Exceptions:** a separate ADR requires human approval.

## References

- [EVL-002 Case Identity and Scoring](./EVL-002-case-identity-and-scoring.md)
- [EVL-004 Grader Contracts](./EVL-004-grader-contracts.md)
- [Promptfoo test cases](https://www.promptfoo.dev/docs/configuration/test-cases/)
- [Warp's SWE-bench runner](https://www.warp.dev/blog/swe-bench-verified) describes how the team checked which tasks its runner could execute.
