---
type: adr
id: MD-001
title: 'Conformance Fixtures Are the Spec'
domain: markdown
rules: false
files: ['packages/markdown/fixtures/**', 'packages/markdown/src/**/conformance*.test.ts']
paths: ['packages/markdown/fixtures/**', 'packages/markdown/src/**/conformance*.test.ts']
description: 'The markdown conformance fixtures define what the markdown command answers; one data-driven test runs them, and changing an expected file is a contract change.'
---

# Conformance Fixtures Are the Spec

## Context

The markdown command promises exact answers: the same config and files give the same stdout, stderr and exit code. Users and agents parse that output. The fixtures under `packages/markdown/fixtures/conformance/` freeze those answers. Each folder that holds an `expected-*.json` file is a small repository root.

The previous runner code was larger than the product it checked. A single data-driven test reads every folder, so a new case is a folder and no code changes.

## Decision

### 1. Fixtures are the spec

1. A fixture folder's `expected-*.json` files MUST state what the command answers when run in that folder.
2. Changing an expected file MUST be treated as a change to the command's contract.

### 2. One data-driven runner

1. `packages/markdown/src/packages/cli/tests/conformance.test.ts` MUST run every fixture folder through `cli` as a child process and compare the answers.
2. Every `CONFIG_*` fault code the config contract declares MUST appear in a rejected-config fixture.

## Do's and Don'ts

### Do's

1. **DO** add a case as a new folder with its `expected-*.json` files. (Decision 2)
2. **DO** name the contract change in the commit that edits an expected file. (Decision 1)

### Don'ts

1. **DON'T** regenerate expected files to make a failing run pass. (Decision 1)
2. **DON'T** add per-case code to the runner. (Decision 2)

## Consequences

**Positive:**

1. **Cheap cases:** a case costs a folder, not code.

**Negative:**

1. **Slow suite:** every case spawns a process.

**Risks:**

1. **An expected file is edited to match a regression.** **Mitigation:** review treats any diff under `fixtures/conformance/` as a contract change (§1).

## Compliance and Enforcement

**Not built yet:** the conformance cases in the Acceptance suite of `markdown`, as ARCH-018 acceptance-suites asks. The Story `package-structure` moves them there and shortens this ADR to one sentence: every fault code that the config contract declares MUST appear in one refused case. Until then, this whole ADR holds.

1. **vitest:** `conformance.test.ts` runs in the gate.
2. **Review:** diffs to expected files.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-018 Acceptance Suites](./ARCH-018-acceptance-suites.md)
- [HTEST-002 Test Shape](./HTEST-002-test-shape.md)
- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
