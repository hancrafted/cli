---
type: adr
id: HTEST-001
title: 'Test Determinism'
domain: harness-test
rules: true
files: ['**/*.{test,spec}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'harness.config.json', '.oxlintrc.json']
paths: ['**/*.{test,spec}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']
description: 'A test is deterministic and proves real behaviour: no mocks, spies, snapshots, skipped or focused tests, ambient clocks or ambient randomness.'
---

# Test Determinism

## Context

Test-driven development is the main agentic coding loop, and agents that optimise for green reach for shortcuts that hollow a test out: a mock that returns what the assertion expects, a snapshot nobody reads, a `.skip`, a clock that makes the test pass on one machine only. A pass must stay proof, so these shortcuts are out.

## Decision

### 1. Deterministic inputs (📜 Rule: `test-determinism`)

1. Every instant, seed and input a test depends on MUST be passed in. A test MUST NOT read `Date.now()`, `new Date()` with no argument, `performance.now()` or `Math.random()`.
2. A test MUST NOT reach the network.

### 2. Real assertions

1. A test MUST run real code against an expected value written by hand.
2. Mock frameworks (`vi.mock`, `vi.spyOn`, `vi.stubGlobal`, `vi.stubEnv`, `jest.*`), snapshot matchers, and `.skip`, `.only` or `.todo` MUST NOT be committed. `it.fails` MAY stand only in an Acceptance test that states wanted behaviour, until the change that brings it.
3. When a collaborator must be replaced, the stand-in MUST be written by hand, in the test file or in a shared test helper it imports, where a reader sees what it does.

## Do's and Don'ts

### Do's

1. **DO** pass every instant, seed and input into the code under test. (Decision 1, 📜 Rule: `test-determinism`)
2. **DO** write the expected value out by hand, so a reviewer can disagree with it. (Decision 2)
3. **DO** hand-write a stand-in in the test file or a shared test helper when a collaborator must be replaced. (Decision 2)
4. **DO** assert the absence of a side effect against an observation taken before the action. (Decision 2)

### Don'ts

1. **DON'T** call `Date.now()`, `Math.random()` or `performance.now()` in a test. (Decision 1)
2. **DON'T** commit `.only`, `.skip` or `.todo`. (Decision 2)
3. **DON'T** use `toMatchSnapshot` or any matcher ending in `Snapshot`. (Decision 2)
4. **DON'T** call `vi.mock`, `vi.spyOn`, `vi.mocked`, `vi.stubGlobal` or `vi.stubEnv`. (Decision 2)
5. **DON'T** assert a value that the code under test computed. (Decision 2)
6. **DON'T** use `it.fails` outside an Acceptance test that states wanted behaviour. (Decision 2)

## Consequences

**Positive:**

1. **Dependable evidence:** green means correct and red means broken, on every machine.
2. **Visible stand-ins:** a reader sees every substitute in the test file or its shared helper.

**Negative:**

1. **More code:** hand-written stand-ins are longer than `vi.spyOn`.
2. **Design pressure:** code that reads the clock itself must take it as an argument.

**Risks:**

1. **A ban hides behind a helper import.** **Mitigation:** review reads shared test helpers; the rule checks every governed test file, helpers included.

## Compliance and Enforcement

**Not built yet:** the plugin for oxlint in a project that `hancrafted init` sets up. Approved Acceptance tests list the files that the packs install, so the Story `lint-plugin` waits for the approval of their change. Until then, the archgate rule `test-determinism` checks the files that `sourceGlobs` in `harness.config.json` names, less the `adrExemptions` globs for this ADR. It misses `it.fails`, so review checks it. The repository that maintains the packs runs both.

1. **Rule** `test-determinism` (plugin for oxlint, error): every governed test file, as the settings of the plugin in `.oxlintrc.json` name them.
2. **Review:** network access, tautological assertions, and stand-ins that grow framework behaviour.

**Exceptions:** an override in `.oxlintrc.json` with its reason and a link to the ticket that removes it, and with human approval; otherwise a separate ADR, also with human approval.

## References

- [HTEST-002 Test Shape](./HTEST-002-test-shape.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
- [Vitest API](https://vitest.dev/api/)
