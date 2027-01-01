---
type: adr
id: EVL-002
title: 'Case Identity and Scoring'
domain: harness-eval
rules: true
files: ['**/evals/skills/*/cases/**', '**/evals/harness/smoke/cases/**']
paths: ['**/evals/skills/*/cases/**', '**/evals/harness/smoke/cases/**']
description: 'A case has a stable ID, a reason and at least one grader that can fail it. Its proof stays outside the input that promptfoo reads.'
---

# Case Identity and Scoring

## Context

For a reviewer comparing two runs, a row number changes when cases move. A description changes when the author clarifies the prompt. A stable ID lets the reviewer find the same case in the report and its proof.

A stable ID alone does not make a pass meaningful. Promptfoo treats a zero-weight assertion as passing. Putting a known answer in the case also lets the input depend on the evidence meant to test it.

## Decision

### 1. Case identity (📜 Rule: `case-identity`)

1. Each suite file MUST contain a JSON array of cases. Each `metadata.id` MUST match `^[A-Z]{2,4}[0-9]{2}$`. The letters identify the suite. The digits identify the case within it.
2. Within one eval, IDs MUST be unique. Each suite MUST use one code. No two suites may share a code.
3. `description` MUST start with the ID followed by ` · `, including both spaces. `metadata.suite` MUST equal the suite folder name.
4. `metadata.why` MUST give a nonblank reason on one line of at most 200 characters. A second sentence, detected by `[.!?]\s+\S`, MUST fail.
5. The rules find a suite as EVL-001 skill-eval-layout §1.5 says.

### 2. Independent scoring (📜 Rule: `case-scoring`)

1. An assertion MUST NOT set `weight` to zero.
2. A case file MUST NOT contain `"proof"`, `labeled-outputs`, `examples/` or `/proof/`. The proof index names the case, never the reverse.
3. A case MUST have at least one grader that can fail it. A row without a grader, a run without a result and a selection without a case MUST fail.

### 3. Proof rounds

1. Each case with a file-based code grader MUST have an entry keyed by ID in `proof/proof.json`. Its `good` and `bad` fields MUST name distinct files beside the index.
2. One shared offline test MUST reject missing rounds, entries without cases and rounds without entries. It MUST run every code grader on both rounds with the assertion's `config` and the round's `metadata`.
3. All code graders MUST pass the known-good round. At least one MUST fail the known-bad round.

## Do's and Don'ts

### Do's

1. **DO** start a description with `ECHO01 · ` for case `ECHO01`. (Decision 1, 📜 Rule: `case-identity`)
2. **DO** keep the ID when rewording the same case. (Decision 1)
3. **DO** explain which mistake the case catches. (Decision 1)
4. **DO** remove an unwanted assertion rather than give it zero weight. (Decision 2, 📜 Rule: `case-scoring`)
5. **DO** supply tool calls and changed files in a JSON round when the grader reads them. (Decision 3)
6. **DO** give each case a grader that can fail it. (Decision 2)

### Don'ts

1. **DON'T** reuse an ID for a different case. (Decision 1)
2. **DON'T** mix `AB01` and `CD02` in one suite. (Decision 1)
3. **DON'T** use the description as the proof key. (Decision 1)
4. **DON'T** put the expected output in `metadata.proof`. (Decision 2)
5. **DON'T** require every grader to fail a round that demonstrates one mistake. (Decision 3)
6. **DON'T** read a run without a result as a pass. (Decision 2)

## Consequences

**Positive:**

1. **Comparison:** case order no longer determines identity.
2. **Filtering:** suite metadata agrees with the path.
3. **Review:** the reason travels with the case.
4. **Scoring:** zero weight, a missing grader or an empty selection cannot hide a failure.
5. **Proof:** a known-bad round can isolate one mistake.

**Negative:**

1. Each suite code has room for 100 IDs.
2. The sentence check rejects some abbreviations.
3. Authors maintain rounds separately from cases.

**Risks:**

1. **A deleted ID returns with a new meaning.** **Mitigation:** review ID changes against earlier runs.
2. **The wrong grader rejects the bad round.** **Mitigation:** review the reason for the failure and test each grader on its own examples.

## Compliance and Enforcement

**Not built yet:** the failure of a row without a grader, of a run without a result and of a selection without a case (§2.3). The Story `eval-evidence` builds it. Until then, such a run can look green, and review checks that each case has a grader that can fail it. The Story `one-config` builds the search for suites (§1.5). Until then, the rules read only `evals/skills/` and `evals/harness/smoke/`.

1. **Archgate:** `case-identity` and `case-scoring` report errors before a run.
2. **Eval command:** a row without a grader, a run without a result and a selection without a case fail the run.
3. **Offline test:** execute the proof index and check both verdicts. Review the reason and the chosen counterexample together.

**Exceptions:** a separate ADR requires human approval.

## References

- [EVL-001 Skill Eval Layout](./EVL-001-skill-eval-layout.md)
- [EVL-004 Grader Contracts](./EVL-004-grader-contracts.md)
- [Promptfoo assertions](https://www.promptfoo.dev/docs/configuration/expected-outputs/)
- [Google ADK on agent evaluation](https://adk.dev/evaluate/) distinguishes the final answer from the actions that produced it.
- [IBM on managing test cases](https://www.ibm.com/docs/en/SSAVQO/agent_builder/Evaluation/record_manage_test_cases.html) describes paired cases where a tool call is expected or unwanted.
