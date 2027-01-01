---
name: acceptance-lock
description: Checks which edits the Acceptance suite lock allows without approval. Use when changing how the lock compares test files, recognizes fixtures or handles .fails, or when reviewing a change to that policy.
---

# Acceptance lock

## Overview

Without approval, the lock may remove `.fails` from a test call but must protect the expected text and every fixture byte.
Otherwise a refactor can change the answer a test accepts without the Maintainer noticing.

## When to Use

- Check the comparison in `scripts/acceptance-lock.ts` when its rules or callers change.
- For a specific pull request's files, run the repository's `acceptance-lock` step instead.

## Check the exception for closing a gap

### 1. Compare the coverage with the change

Last checked against `fd3cd4349b8edcdb08527241efd96c4f019e0d0b`. Run from the repository root:

```sh
git diff fd3cd4349b8edcdb08527241efd96c4f019e0d0b -- scripts/acceptance-lock.ts scripts/check-acceptance-lock.ts docs/product/change-this-repository.md
```

`scripts/check-acceptance-gaps.ts` calls `refusalsOf` in `scripts/acceptance-lock.ts`. Follow `keeps`, `holdsTests`, `closesOnlyGaps` and `comparable`.
Check that `main` in `scripts/check-acceptance-lock.ts` still passes the same file shape.
The checker skips Git discovery, approvals, moves, multiple files, arbitrary TypeScript and test execution.

_Done when:_ You know whether the change affects the Acceptance suites policy in `docs/product/change-this-repository.md` or the inputs below.

### 2. Run the bounded check

Use Node.js 22.23.1 to run the TypeScript directly. No separate proof engine is needed for this finite input set.

```sh
node scripts/check-acceptance-gaps.ts
```

Each comparison fixes one text file, either a suite test or a shared project fixture, one call name (`it` or `test`) and one quote style (single, double or backtick).
Both base and head independently choose a plain call or `.fails` and one expected string from `it`, `it.fails`, `test`, `test.fails`, `a`, `b`.
The checker uses those choices to decide what should pass, without parsing the generated code.

_Done when:_ The run reports all 1,728 comparisons. Only zero mismatches and exit 0 pass.

### 3. Classify disagreements

Read the first example per path and reason. An unchanged file or a suite call that only loses `.fails` needs no refusal.
Every other pair needs one `changed` refusal for that path.
At the sync commit, changing `toBe('it.fails')` to `toBe('it')` leaves the call alone, but the lock returns `[]`.
Report that as a changed expectation, not a closed gap.

If the example violates the input assumptions, correct the generator and rerun.
If the example is valid, report the path, base, head and refusals. Keep the check failing.
For an approved policy change, update the expected decisions and bounds against the new policy first.

_Done when:_ Each disagreement has a policy explanation or a reproducible counterexample.

### 4. Confirm the check detects a break

In a scratch copy, remove `!FIXTURE.test(insideSuite(path))` and its preceding `&&` from `holdsTests`.
Rerun the same command. Require a new fixture mismatch when the test call loses `.fails` with unchanged expected text.
Discard the scratch copy and rerun on the original code.

_Done when:_ The extra fixture mismatch disappears and the original result returns.

## Verification

- [ ] Report the count, exit status, counterexamples and limits.
- [ ] Move the sync commit and diff command forward together only after checking the committed code, policy, bounds and scratch result at that revision.

### 5. Learn

After a correction or a failed step, run `/learnings` if available.
