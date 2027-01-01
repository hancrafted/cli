---
type: adr
id: ARCH-002
title: 'Ports in Kernel, Adapters in Host'
domain: architecture
rules: true
files: ['packages/kernel/**', 'packages/host/**']
paths: ['packages/kernel/**', 'packages/host/**']
description: 'kernel holds types only: the Command contract, port interfaces and branded primitives. host holds the Node adapters that implement them. An interface enters kernel when a second package needs it or when it needs a Node builtin.'
---

# Ports in Kernel, Adapters in Host

## Context

A domain that imports a Node builtin can only be tested against the real disk and the real process, and it breaks when the runtime changes. The imported packages had dozens of such files. Pushing every side effect through an interface lets a domain run against memory in tests and against Node in the binary, and the domain never needs to know which.

Interfaces only help if they live where every domain can import them without pulling in an implementation. That place holds no runtime code at all.

## Decision

### 1. kernel holds types (📜 Rule: `kernel-types-only`)

1. `kernel` MUST hold only type declarations: the `Command` contract, `Io`, port interfaces and branded primitives.
2. A `kernel` file MUST be a `.types.ts` file at any depth below `src`, or the `index.ts` that re-exports them. HMOD-002 puts the `.types.ts` files below the Package root, in `src/lib`.

### 2. host holds adapters

1. Every kernel port MUST be implemented in `host`.
2. `host` MUST be the only package that imports a Node builtin, except `node:path`.
3. A domain MUST receive its ports as arguments and MUST NOT import `host`.

### 3. What enters kernel, and what an adapter proves (📜 Rule: `kernel-interface-users`)

1. An interface that only one package uses MUST stay in that package. It moves to `kernel` when a second package needs it, or when it needs a Node builtin. A type that is part of another `kernel` type stays with it.
2. Every port with more than one adapter MUST have one shared set of tests that runs against each adapter. The memory adapter MUST give the same answer as the real one for every operation of the port.
3. A request to run a process MUST name its environment. It MUST NOT inherit the environment of the running process without saying so, because `GIT_DIR` and similar variables of a hook would point a command at the wrong repository.
4. A read of the file system port MUST answer with a value for a missing or unreadable file. A write MAY throw.

## Do's and Don'ts

### Do's

1. **DO** add a port as an interface in `kernel` and its adapter in `host` in the same change. (Decision 1, 2)
2. **DO** brand a primitive at the boundary that first sees it. (Decision 1)
3. **DO** narrow a shell's ports with `Pick<Ports, ...>`. (Decision 2)
4. **DO** keep an interface in its package until a second package needs it. (Decision 3, 📜 Rule: `kernel-interface-users`)
5. **DO** add a new adapter to the shared tests of its port. (Decision 3)
6. **DO** correct the memory adapter when it answers differently from the real one. (Decision 3)

### Don'ts

1. **DON'T** export a function, constant or class from `kernel`. (Decision 1, 📜 Rule: `kernel-types-only`)
2. **DON'T** import `node:fs`, `node:child_process` or `node:os` in a domain. (Decision 2)
3. **DON'T** add a port for a single caller that a pure function can serve. (Decision 2)
4. **DON'T** pass `process.env` on to a command without a decision about it. (Decision 3)

## Consequences

**Positive:**

1. **Testable domains:** a domain runs on fake ports with no disk or process.
2. **Stable contract:** `kernel` changes only when a contract changes.
3. **In-memory tests count:** a port in memory passes the same tests as the real one.

**Negative:**

1. **Indirection:** a reader follows an interface to find the adapter.
2. **A later move:** an interface changes its package, and its imports, when a second package needs it.

**Risks:**

1. **A runtime value slips into `kernel`.** **Mitigation:** the rule `kernel-types-only` fails a file that is not a `.types.ts` file or `index.ts` and a file that keeps a statement after its types are erased; the fallow `kernel` zone and HMOD-003 hold the same line.

## Compliance and Enforcement

**Not built yet:** `host` as the only package with Node builtins, and a memory adapter that agrees with the real one in every operation. The Story `adapters-agree` builds both. Until then, `packages/markdown/src/packages/foundation/lib/platform/` imports Node builtins as a declared gate, and the gap tests in `packages/host/acceptance/` name the operations that differ.

1. **Rule** `kernel-types-only` (archgate, error): every file of `packages/kernel/src`.
2. **Rule** `kernel-interface-users` (archgate, error): each exported interface and object type of `kernel`. It passes one that `host` imports, that two packages import, or that is part of another `kernel` type.
3. **Types:** `ProcessRequest` requires an environment.
4. **oxlint** `no-restricted-imports`: builtins outside `host`.
5. **fallow** zones: `kernel` allows nothing; domains do not allow `host` (ARCH-003).
6. **vitest:** the shared tests of the ports check that a read answers.
7. **Review:** a new port lands with its adapter, and each adapter runs the shared tests.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [HMOD-002 File Classifiers and Names](./HMOD-002-file-classifiers-and-names.md)
- [HMOD-003 The Types Classifier](./HMOD-003-types-classifier.md)
- [Architecture sketch §2 and §3](../../docs/reports/architecture-sketch.md)
