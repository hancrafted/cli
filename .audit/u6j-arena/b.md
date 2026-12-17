# U6j EVL ADR Decisions

## EVL-001 · Skill Eval Layout

### 1. Eval parts (📜 Rule: `eval-parts`)

1. `evals/skills/` MUST hold only skill folders, each with `promptfooconfig.yaml` and optional `cases/`, `fixtures/`, `graders/`. Tracked or unignored extras MUST fail.
2. Skill-file tests live with the skill; cross-skill tests under `evals/harness/`; grader tests with their grader (EVL-004).
3. The smoke suite MUST live at `evals/harness/smoke/` under these rules.

### 2. Suite discovery (📜 Rule: `suite-files`)

1. Direct `cases/` entries MUST be suite folders holding `<suite>.json` and optional `proof/`.
2. Proof data MUST live under `cases/<suite>/proof/` so `cases/*/*.json` selects every suite and no proof.

**Rationale / rejected:** Closed folders prevent stray tests and reports copying into new skills and keep `cases/*/*.json` exact. Rejected: per-skill allowlists (drift); config-only discovery (misses deleted configs).

## EVL-002 · Case Identity and Scoring

### 1. Case identity (📜 Rule: `case-identity`)

1. `<suite>.json` MUST be a JSON array. `metadata.id` MUST match `^[A-Z]{2,4}[0-9]{2}$`, be unique per eval, and use one unshared suite code.
2. `description` MUST open with `<id> · ` (both spaces); `metadata.suite` MUST equal the suite folder.
3. `metadata.why` MUST be one single-line sentence (`<=200` chars, no newline or `[.!?]\s+\S`).

### 2. Independent scoring (📜 Rule: `case-scoring`)

1. Assertion `weight` MUST be `>0`.
2. Case files MUST NOT contain `"proof"`, `labeled-outputs`, `examples/` or `/proof/`.
3. Cases with file-based code graders MUST have a `proof.json` entry naming distinct existing `good` and `bad` rounds; orphan entries and unreferenced rounds MUST fail.
4. Archgate checks case files and proof shape statically; the offline harness test runs each code grader on both rounds (all pass `good`; one+ fails `bad`).

**Rationale / rejected:** Stable IDs survive reorders, positive weights block silent passes, and distinct rounds close identical-file proofs. Rejected: row-index identity (breaks on insert); inline expected outputs (couples input to proof).

## EVL-003 · Fixture Claims

### 1. Case selection (📜 Rule: `case-fixture`)

1. Fixtures MUST be direct `fixtures/` folders matching `^[a-z0-9]+(?:-[a-z0-9]+)+$` and outside `{fresh,stale,salt,recorded}`.
2. When `fixtures/` exists, `fixtures/fixtures.json` MUST index every fixture with one+ case IDs; cases MAY share fixtures.
3. `vars.fixture` MUST match the sole `fixtures.json` record claiming that ID. Unclaimed fixtures, unknown IDs, duplicates and omitted `vars.fixture` on claimed cases MUST fail.

### 2. File coverage (📜 Rule: `fixture-coverage`)

1. Every fixture file, including dotfiles and hidden folders, MUST appear by explicit relative path in a non-absence claim in `fixtures.json` (no folders or wildcards).
2. Claims MUST use `content`, `absence`, `comparison` or `derived` with an expected observation; `absence` never covers present files.
3. Archgate checks selection and coverage statically; the offline harness test evaluates all claims across all fixtures (including no-session ones), running skill checks for `derived` facts without agents.

**Rationale / rejected:** Bidirectional binding catches swaps offline; per-file claims close uncovered-file and no-session gaps. Rejected: deriving expected fixtures from `vars.fixture` (blind to swaps); folder checks (miss strays).

## EVL-004 · Grader Contracts

### 1. Grader folders (📜 Rule: `grader-folders`)

1. Local and shared (`evals/harness/graders/`) graders MUST live in `graders/<kind>/<name>/`; `<name>` MUST match `^[a-z0-9]+(?:-[a-z0-9]+)*$`, omit standalone `no`/`not`, and exclude `{fresh,stale,salt,recorded}`.
2. Folders MUST hold non-empty `examples/` and only their kind's files: `code` (`grade.ts`, `grade.test.ts`), `llm-judge` (`rubric.md`, `rubric.test.ts`, `rubric.live.test.ts`), `human` (`instructions.md`, `instructions.test.ts`). `graders/lib/` and shared contracts are exempt.

### 2. Code grader examples (📜 Rule: `grader-examples`)

1. `grade.test.ts` MUST nest `describe('<name>', ...)` in an HTEST-002 block, start titles with `passes when ` or `fails when ` (both present), and cite each `examples/` file as a quoted literal.

### 3. Case references (📜 Rule: `grader-references`)

1. `file://` assertions and `vars.rubric` (MUST start with `file://`) MUST resolve inside the eval or `evals/harness/graders/`.
2. `rubric.test.ts` MUST assert hand-written target terms in `rubric.md` (beyond "pass"/"fail"), both verdicts, `llm-rubric` (`{{rubric}}`) wiring and `examples/` parity; `rubric.live.test.ts` judges examples under HTEST-003.

**Rationale / rejected:** Per-grader folders own examples, positive names clarify pass semantics, and offline target checks catch drift before paid runs. Rejected: flat example folders (lose ownership); live-only checks (expensive, late).
