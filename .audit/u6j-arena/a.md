# EVL-001

## Decision

### 1. Eval parts (📜 Rule: `eval-parts`)

1. `evals/skills/` MUST contain only skill folders. Each folder and `evals/harness/smoke/` MUST contain `promptfooconfig.yaml`. Only `cases/`, `fixtures/` and `graders/` may accompany it. Exclude only ignored run results.
2. Tests MUST stay with their subject. Keep skill tests with the skill, grader tests with the grader and shared tests under `evals/harness/`. A dummy skill would misrepresent runner smoke tests as skill coverage.

### 2. Suite discovery (📜 Rule: `suite-files`)

1. `cases/` MUST contain only suite folders. Each MUST have exactly one direct JSON file, `<suite>.json`. Proof MUST stay under `proof/` inside the suite. `cases/*/*.json` skips loose cases and would load a sibling proof index as cases.

# EVL-002

## Decision

### 1. Case identity (📜 Rule: `case-identity`)

1. Suite files MUST contain JSON arrays. Within each eval, `metadata.id` MUST be stable, unique and match `^[A-Z]{2,4}[0-9]{2}$`. Each suite MUST use one exclusive letter code. Row numbers change on reorder.
2. `description` MUST start with `<ID> · `. `metadata.suite` MUST match the folder. `metadata.why` MUST give one nonblank line of at most 200 characters without a second sentence matching `[.!?]\s+\S`.

### 2. Independent scoring (📜 Rule: `case-scoring`)

1. Assertions MUST NOT use zero weight. Promptfoo forces a pass. Case files MUST exclude `"proof"`, `labeled-outputs`, `examples/` and `/proof/`.
2. Each case with file-based code graders MUST have both rounds indexed by ID in `proof/proof.json`. One shared offline test MUST reject missing or orphaned data and run every grader with assertion config and round metadata. All MUST accept good output. At least one MUST reject bad output because a counterexample can isolate one mistake.

# EVL-003

## Decision

### 1. Case selection (📜 Rule: `case-fixture`)

1. `fixtures/fixtures.json` MUST independently list every direct `<subject>-<state>` fixture folder and its case IDs. Reject `fresh`, `stale`, `salt` and `recorded`.
2. Each local `vars.fixture` selection MUST match exactly one assignment and vice versa. Reject unknown IDs. Unassigned cases MUST omit the variable. Existence checks miss swaps between valid folders.

### 2. File coverage (📜 Rule: `fixture-coverage`)

1. Claims MUST name every file explicitly within its fixture, including hidden paths. Require expected content, an absent path, a difference between named fixtures or a derived result with named inputs. Absence cannot cover existing files.
2. The shared offline test MUST reject missing inputs, unknown checks and fixtures without claims. It MUST evaluate every claim with the skill's own phase and coverage checks where applicable. Session-only discovery misses saved profiles.

# EVL-004

## Decision

### 1. Grader folders (📜 Rule: `grader-folders`)

1. Local and shared `graders/<kind>/<name>/` MUST contain nonempty `examples/`, the entry and its matching `.test.ts` only. Entries by kind are `code` (`grade.ts`), `human` (`instructions.md`) and `llm-judge` (`rubric.md`). Judges also require `rubric.live.test.ts`. Shared contracts, verdict constructors and `lib/` TypeScript helpers are exempt.
2. Names MUST use lowercase alphanumeric words separated by hyphens. Reject whole words `no` and `not` and the four reserved EVL-003 names.

### 2. Code grader examples (📜 Rule: `grader-examples`)

1. Under HTEST-002 blocks, code tests MUST nest `describe` named for the grader, quote each complete example filename and read every example. Test titles MUST start with `passes when ` or `fails when `. Require both.

### 3. Case references (📜 Rule: `grader-references`)

1. `file://` assertions and `vars.rubric` MUST resolve to files inside the eval or `evals/harness/graders/`. Rubrics require `file://`.
2. Offline tests MUST independently verify target text, both verdict conditions and `llm-rubric` use of `{{rubric}}`. Verdict keywords survive a changed target. Live tests MUST judge examples separately.
