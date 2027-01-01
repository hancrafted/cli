---
type: adr
id: EVL-003
title: 'Fixture Claims'
domain: harness-eval
rules: true
files: ['**/evals/skills/*/cases/**', '**/evals/skills/*/fixtures/**', '**/evals/harness/smoke/**']
paths: ['**/evals/skills/*/cases/**', '**/evals/skills/*/fixtures/**', '**/evals/harness/smoke/**']
description: 'Each case names its intended fixture independently of the run config. Claims cover every fixture file and run offline.'
---

# Fixture Claims

## Context

For a case that compares two starting states, both fixture folders exist. Swapping their names can leave a path check green. A proof round cannot detect the swap because it supplies the output without starting the run.

A list of files catches deletions but says nothing about content. A test that discovers only one kind of folder misses other starting states. A separate claim records which case needs each state and what makes that state true.

## Decision

### 1. Case selection (📜 Rule: `case-fixture`)

1. A fixture MUST be a direct folder under `fixtures/` named `<subject>-<state>`. The names `fresh`, `stale`, `salt` and `recorded` MUST NOT serve as fixture names.
2. When fixtures exist, `fixtures/fixtures.json` MUST index every fixture by folder name. Each record MUST list at least one case ID and one claim. Several cases MAY share a fixture.
3. Each `vars.fixture` MUST name an existing fixture in the same eval. Its record MUST list the case ID exactly once. Each listed case MUST select that fixture. Unknown IDs and duplicate assignments MUST fail.
4. Unassigned cases MUST omit `vars.fixture`. The index itself is not a fixture.
5. The rules find a suite as EVL-001 skill-eval-layout §1.5 says.

### 2. File coverage (📜 Rule: `fixture-coverage`)

1. Every fixture file, including files under hidden folders, MUST be an explicit input to a claim in `fixtures/fixtures.json`. Paths MUST stay within the named fixture. A folder name or a wildcard alone does not cover a file.
2. A claim MUST state an expected observation. `content` names the text or value to check. `absence` names a path that must not exist. `comparison` names both fixtures and the expected difference. `derived` names a supported check, its inputs and its expected result. A `derived` check MUST be declared by the suite that uses it. The pack MUST NOT name a check of one skill.
3. An absence claim MUST NOT count as coverage of a present file. A missing input, unknown claim kind or fixture with no claims MUST fail.
4. The same offline test that runs proof rounds MUST evaluate every claim, regardless of the fixture's internal layout. It MUST run the skill's own checks for derived facts without invoking an agent.

## Do's and Don'ts

### Do's

1. **DO** name a starting state `note-present`. (Decision 1, 📜 Rule: `case-fixture`)
2. **DO** list both IDs when two cases start with the same note. (Decision 1)
3. **DO** name the line of the note that matters to the case. (Decision 2, 📜 Rule: `fixture-coverage`)
4. **DO** check the field that distinguishes an expired profile from a valid one. (Decision 2)
5. **DO** check both sides of a comparison. (Decision 2)
6. **DO** declare a `derived` check in the suite that uses it. (Decision 2)

### Don'ts

1. **DON'T** derive the expected fixture from `vars.fixture` at test time. (Decision 1)
2. **DON'T** resolve a fixture through a sibling skill. (Decision 1)
3. **DON'T** treat an index entry alone as proof of content. (Decision 2)
4. **DON'T** skip hidden files or profiles without sessions. (Decision 2)
5. **DON'T** count an unrelated phase check as a check of every file in the folder. (Decision 2)

## Consequences

**Positive:**

1. **Selection:** swapping two existing fixtures fails offline.
2. **Coverage:** an added file needs a claim.
3. **Comparison:** the expected difference is explicit.
4. **Reuse:** cases can share a state without copying files.
5. **Diagnosis:** a failure identifies the fixture and the observation.

**Negative:**

1. Moving a case can require an index edit.
2. A large fixture needs more claims.
3. A new derived check needs a declaration in its suite.

**Risks:**

1. **A weak claim survives a meaningful edit.** **Mitigation:** change the distinguishing fact and check that the claim fails.
2. **The case and index share the same mistake.** **Mitigation:** review the claimed state against `metadata.why`.

## Compliance and Enforcement

**Not built yet:** the declaration of a `derived` check by its suite (§2.2). The Story `eval-evidence` builds it. Until then, the supported checks are a fixed list in the pack and in the offline runner. The Story `one-config` builds the search for suites (§1.5). Until then, the rules read only `evals/skills/` and `evals/harness/smoke/`.

1. **Archgate:** `case-fixture` and `fixture-coverage` report selection and coverage errors. They do not execute skill code.
2. **Offline test:** evaluate the claims against the files. Review the expected observations independently of the inputs.

**Exceptions:** a separate ADR requires human approval.

## References

- [EVL-001 Skill Eval Layout](./EVL-001-skill-eval-layout.md)
- [EVL-002 Case Identity and Scoring](./EVL-002-case-identity-and-scoring.md)
- [Promptfoo test variables](https://www.promptfoo.dev/docs/configuration/test-cases/)
- [Arize Phoenix experiments](https://arize.com/docs/phoenix/datasets-and-experiments/how-to-experiments/running-experiments) shows how a code evaluator compares actual output with a separate expected value.
