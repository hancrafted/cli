---
type: adr
id: HTEST-003
title: 'Test Lanes'
domain: harness-test
rules: false
files: ['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'vitest*.config.*']
paths: ['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'vitest*.config.*']
description: 'Tests run in lanes chosen by file suffix: a fast lane with a budget per test, 3 s by default, measured inside a CPU lease, a .slow lane for changed code and in full nightly or for each pull request, a .build lane after a build, an .acceptance lane for the cases that define what users rely on, and a .live lane that only an explicit opt-in runs.'
---

# Test Lanes

## Context

Agents run tests at every step, often several agents on one machine. A suite with slow tests in it times out under load and pushes agents to skip it. Lanes keep the inner loop fast and still run every test before code reaches the default branch.

## Decision

### 1. Lanes by suffix

1. `*.test.ts` is the fast lane: it runs in every plan that runs tests, and each test MUST finish within the budget on CI.
2. `*.slow.test.ts` holds a test that does seconds of real work or reads the live repository; it runs at push for code changed since the merge-base with the default branch, and in full nightly. The full slow lane MAY run in CI for each pull request instead of nightly.
3. `*.build.test.ts` checks built output; it runs after `build`.
4. `*.acceptance.test.ts` runs the Acceptance cases of a package: each case gives an input and a command, and states the exact output. The lane is optional. It has its own config, `vitest.acceptance.config.ts`, and its own step in `verify`, and the configs of the fast and slow lanes MUST exclude it. The budget per test does not apply to it.
5. `*.live.test.ts` holds a test that calls a real paid agent or API; it runs only in its own config, never in a `verify` plan, and that config MUST refuse to start unless an explicit opt-in variable is set.

### 2. The budget

1. The fast-lane budget is `verify.testBudgetMilliseconds` in `hancrafted.config.yaml`, 3 s by default. It MUST be checked and name each fast test over it.
2. The budget MUST be measured inside a lease: `verify` runs a test step under a CPU lease, caps the test workers at the lease's CPUs, multiplies the budget by the lease's timeout scale, and exports that scale as `HANCRAFTED_TIMEOUT_SCALE` for the project's test timeout to multiply. Load from other runs on the machine then stretches the budget instead of failing a test. A CI plan has no other runs beside it, so its scale MUST be 1.
3. A breach MUST fail the CI plans and MAY warn in the plans a developer runs, since a wall-clock budget cannot tell a slow test from a busy machine.
4. A test over budget MUST move to `*.slow.test.ts` or get faster.
5. A missing report, and a test that ran and has no duration, MUST fail in a CI plan. A local plan warns.

## Do's and Don'ts

### Do's

1. **DO** put a slow test in `<name>.slow.test.ts` beside its fast sibling. (Decision 1)
2. **DO** put a test that needs a build in `<name>.build.test.ts`. (Decision 1)
3. **DO** put a test that spends paid runs in `<name>.live.test.ts` and guard its config behind an opt-in variable. (Decision 1)
4. **DO** put Acceptance cases in `<package>.acceptance.test.ts`, away from the tests of the inside. (Decision 1)
5. **DO** move or speed up a test the budget names. (Decision 2)

### Don'ts

1. **DON'T** raise a test timeout to fit a slow test into the fast lane. (Decision 2)
2. **DON'T** invent a lane suffix beside `.slow`, `.build`, `.acceptance` and `.live`. (Decision 1)

## Consequences

**Positive:**

1. **Fast loop:** the fast lane stays within seconds.
2. **Full coverage:** every test still runs before release.

**Negative:**

1. **Late failures:** a slow test fails at push, in CI or nightly, not at commit.

**Risks:**

1. **A slow test misses the change it guards.** **Mitigation:** the nightly run, or CI for each pull request, executes the full slow lane.

## Compliance and Enforcement

**Not built yet:** the failure for a missing report or a missing duration (§2.5), and the key `verify.testBudgetMilliseconds`. The Story `verify-proves` builds the first and the Story `one-config` the second. Until then, a missing measurement can pass, and the budget is `testBudgetMilliseconds` in `harness.config.json`.

1. **`verify` subcommand:** selects the lanes per plan, runs the test steps under leases and checks the budget.
2. **CI,** nightly or for each pull request: full slow lane and budget report.
3. **Review:** suffix choice.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HTEST-001 Test Determinism](./HTEST-001-test-determinism.md)
- [HTEST-002 Test Shape](./HTEST-002-test-shape.md)
- [Vitest configuration](https://vitest.dev/config/)
