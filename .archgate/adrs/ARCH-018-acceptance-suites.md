---
type: adr
id: ARCH-018
title: 'Acceptance Suites'
domain: architecture
rules: false
files: ['packages/*/acceptance/**', 'tooling/*/acceptance/**', 'tooling/acceptance/**']
paths: ['packages/*/acceptance/**', 'tooling/*/acceptance/**', 'tooling/acceptance/**']
description: 'An Acceptance suite tests a package or a tool only from the outside, one folder for each case, and an approved case changes only with a linked approval.'
---

# Acceptance Suites

## Context

PV-01 engineer-for-proof asks for a proof that is written before the work and that uses only the public interface. An agent may then change the inside of a package without a question, because the suite says what has to stay the same.

That works only when a person can read a case and approve it, and when nobody can change an approved case unseen. A test that looks into `src/` breaks both: it turns red for a change that no user notices, and only a programmer can judge it.

Pattern: executable specification from the outside. Price: a changed answer needs an approval, also when the change is right.

## Decision

### 1. Only from the outside

1. An Acceptance suite MUST test a package or a tool only through what its user can reach: arguments, files, input and output, exit code.
2. Ports are tested through the public functions of `host`.

### 2. A case is a folder

1. A case MUST be a folder in `acceptance/cases/`, with `case.yaml` and, where needed, `input/`, `output/`, `stdin.txt`, `stdout.txt` and `stderr.txt`.
2. What a folder cannot show, such as a signal, MUST be a test in code.

### 3. Exact answers

1. A case MUST state the exact exit code, the exact files and the exact names in a message.
2. `{{any}}` MAY stand for wording that is free.

### 4. Approved cases

1. An approved case MUST NOT be changed or deleted without an entry in the approval list that links the approval.
2. The list stands beside the check that reads it. New cases need no entry.

### 5. Gap tests

1. A gap test MUST be marked with `it.fails` and MUST fail for the reason that its title names.
2. When the test itself crashes, runs into its time limit or cannot prepare its input, that MUST NOT count as an open gap: it fails the suite.
3. All gap tests of one block close together, so a group MUST belong to one Story.
4. The change that closes them MUST remove the mark and nothing else.

### 6. Unit tests

1. A unit test MAY be deleted only when it runs a whole command and an Acceptance case fails on the same planted fault.

### 7. Imports

1. A suite MUST import only `tooling/acceptance/`, its own `support/`, the entry points of its package, the types of `kernel` and the entry points of `host`.
2. The suite of `slots` MAY also use its own public adapters.

## Do's and Don'ts

### Do's

1. **DO** write the case first and mark it with `it.fails` when the behaviour does not exist yet. (Decision 5)
2. **DO** plant a fault and watch a case fail before you delete a unit test. (Decision 6)
3. **DO** ask for the approval before you change an approved case, and link it in the list. (Decision 4)

### Don'ts

1. **DON'T** import a file from `src/` into a suite. (Decision 7)
2. **DON'T** use `{{any}}` for an exit code, a file or a name in a message. (Decision 3)
3. **DON'T** copy a changed answer into an approved case to make it pass. (Decision 4)

## Consequences

**Positive:**

1. **Free inside:** a package can be rebuilt as long as its cases pass.
2. **Readable proof:** a person approves a case without reading test code.

**Negative:**

1. **A wait for each changed answer,** also for one that is clearly better.
2. **Slower than unit tests:** most cases start a process.

**Risks:**

1. **A suite is too loose,** so a fault passes every case. **Mitigation:** the author and an independent reviewer break the source on purpose and check that a case turns red.

## Compliance and Enforcement

**Not built yet:** one form for all cases and the reason of some gap tests. The Story `package-structure` moves the conformance cases of `markdown` out of `packages/markdown/fixtures/`. Until then, MD-001 conformance-fixtures governs them. The Story `evals-rename` gives the command `evals` its name. Until then, the gap tests of `evals` stop at the unknown command, and that counts as an open gap. The Story `one-config` may change the input of a gap case that still names an old config file.

1. **`verify` step** `acceptance-lock`: every change to an approved case against the approval list (§4).
2. **Vitest:** a setup file fails a gap test that crashes (§5), and a test in `tooling/acceptance/` fails for a case that no test file runs.
3. **oxlint** `no-restricted-imports` (error): no import from `src/` or `scripts/` in a suite (§7).
4. **Review:** the rest of §7, who wrote a linked approval, the group of a gap test, and the planted fault before a unit test goes.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-017 Package Structure](./ARCH-017-package-structure.md)
- [HTEST-002 Test Shape](./HTEST-002-test-shape.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
- [MD-001 Conformance Fixtures Are the Spec](./MD-001-conformance-fixtures.md)
- [Change this repository](../../docs/product/change-this-repository.md) — the files of a case, word by word.
