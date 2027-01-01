---
type: adr
id: EVL-004
title: 'Grader Contracts'
domain: harness-eval
rules: true
files: ['**/evals/skills/*/graders/**', '**/evals/skills/*/cases/**', '**/evals/shared/graders/**', '**/evals/harness/graders/**', '**/evals/harness/smoke/**']
paths: ['**/evals/skills/*/graders/**', '**/evals/skills/*/cases/**', '**/evals/shared/graders/**', '**/evals/harness/graders/**', '**/evals/harness/smoke/**']
description: 'A grader has one folder, a kind-specific entry, tests and examples. Cases resolve their graders and rubrics locally or in the shared folder. A grader without its input answers not graded.'
---

# Grader Contracts

## Context

For a grader author, a passing case does not show that the grader can reject a bad answer. Loose examples can go unread. A rubric can still say "pass" and "fail" after an edit removes the fact it was meant to judge.

Keeping all examples in one folder loses their owner. Relying on a live judge makes a wording mistake expensive to find. Keeping examples beside the entry lets the offline tests check the target before a live run.

## Decision

### 1. Grader folders (📜 Rule: `grader-folders`)

1. A local or shared grader MUST live in `graders/<kind>/<name>/`. A shared grader is in the folder that `evals.sharedFolder` in `hancrafted.config.yaml` names, `evals/shared/` by default. The name MUST match `^[a-z0-9]+(?:-[a-z0-9]+)*$`. It MUST NOT contain the standalone word `no` or `not`, or equal `fresh`, `stale`, `salt` or `recorded`.
2. Each folder MUST contain at least one file under `examples/` and exactly the other files listed for its kind.

   | Kind | Entry | Tests |
   | --- | --- | --- |
   | `code` | `grade.ts` | `grade.test.ts` |
   | `llm-judge` | `rubric.md` | `rubric.test.ts`, `rubric.live.test.ts` |
   | `human` | `instructions.md` | `instructions.test.ts` |

3. Shared TypeScript helpers under `graders/lib/` are not graders. The shared grader contract and verdict constructors are not grader entries. No other grader kind is allowed.
4. The rules find the graders of a suite as EVL-001 skill-eval-layout §1.5 finds the suite. They read shared graders only in the default folder.

### 2. Code grader examples (📜 Rule: `grader-examples`)

1. A code grader test MUST nest a `describe` named for the grader inside a test block from HTEST-002. Each case title, including a parameterized title, MUST start with `passes when ` or `fails when `. Both openings MUST occur.
2. `grade.test.ts` MUST run the grader on every example and compare the returned verdict with an expectation written independently of the grader. It MUST name each file as a complete quoted string, with or without `examples/` before the filename.
3. The suite MUST show a passing input, a failing input and an edge case that tests the boundary between them. A test MAY supply additional inputs and metadata directly.
4. Reading local examples does not require a separate test lane. The fast lane budget in HTEST-003 applies.

### 3. Case references (📜 Rule: `grader-references`)

1. Each `file://` assertion value and each `vars.rubric` MUST resolve to an existing file inside the same eval or `graders/` in `evals.sharedFolder`. A rubric reference MUST start with `file://`. The rule checks that the file exists. When it is neither in the same eval nor in the default shared folder, review checks that it is in `evals.sharedFolder`.

### 4. Rubric targets

1. `rubric.test.ts` MUST check the specific target in `rubric.md` against independently written text. The words "pass" and "fail" alone do not identify a target.
2. The offline test MUST check both verdict conditions, the `llm-rubric` assertion's use of `{{rubric}}` and the set of example files expected by the live test.
3. `rubric.live.test.ts` MUST judge those examples separately. A text check cannot establish whether a judge agrees with a human verdict.

### 5. Missing input

1. A grader MUST answer `not graded` when its input is missing. That answer MUST NOT count as passed.

## Do's and Don'ts

### Do's

1. **DO** name the grader for the passing action, such as `saw-note`. (Decision 1, 📜 Rule: `grader-folders`)
2. **DO** keep the entry and its examples together. (Decision 1)
3. **DO** name both passing and failing examples in the test. (Decision 2, 📜 Rule: `grader-examples`)
4. **DO** resolve file references from the eval folder. (Decision 3, 📜 Rule: `grader-references`)
5. **DO** check which story and question the rubric asks the judge to identify. (Decision 4)
6. **DO** pair a question that asks about a topic with prose that merely mentions it. (Decision 2)
7. **DO** answer `not graded` when the file that the grader reads is missing. (Decision 5)

### Don'ts

1. **DON'T** put a loose `grade.ts` under `graders/code/`. (Decision 1)
2. **DON'T** name a grader `does-not-ask`. (Decision 1)
3. **DON'T** construct an example filename from fragments. (Decision 2)
4. **DON'T** reference another skill's private grader. (Decision 3)
5. **DON'T** accept the words "pass" and "fail" as proof that the target survived an edit. (Decision 4)
6. **DON'T** compute the expected verdict with the same helper the grader uses. (Decision 2)
7. **DON'T** count `not graded` as passed. (Decision 5)

## Consequences

**Positive:**

1. **Ownership:** every example has one grader.
2. **Discovery:** the kind identifies the entry and tests.
3. **Coverage:** a missing negative example is visible.
4. **Portability:** a skill needs no sibling skill's graders.
5. **Feedback:** a changed rubric target fails without a model call.
6. **Honest answers:** a missing input never looks like a pass.

**Negative:**

1. Every grader needs a folder and examples.
2. Tests cannot construct example names dynamically.
3. An intentional target change requires a separate expectation edit.

**Risks:**

1. **A quoted filename is never read.** **Mitigation:** change the example and verify that the grader test fails.
2. **A rubric keeps the target but reverses the verdict.** **Mitigation:** retain the live examples and review the expected verdicts separately.

## Compliance and Enforcement

**Not built yet:** the key `evals.sharedFolder`, the shared folder and the answer `not graded` (§5). The Story `one-config` builds the key and the search of §1.4, and the Story `eval-evidence` the rest. Until then, the shared graders are in `evals/harness/graders/`, and review checks what a grader answers without its input.

1. **Archgate:** `grader-folders`, `grader-examples` and `grader-references` report structural errors. A quoted name proves a reference, not execution.
2. **Tests:** run the examples and target checks offline. Reserve judge calls for the opt-in live lane under HTEST-003.

**Exceptions:** a separate ADR requires human approval.

## References

- [HTEST-002 Test Shape](./HTEST-002-test-shape.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
- [Promptfoo model-graded assertions](https://www.promptfoo.dev/docs/configuration/expected-outputs/model-graded/)
- [Anthropic on agent evals](https://www.anthropic.com/research/demystifying-evals-for-ai-agents) describes structured rubrics and calibration against expert judgments.
- [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) recommends task-specific criteria and human checks of automated scoring.
