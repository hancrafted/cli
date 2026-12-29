---
type: adr
id: ARCH-001
title: 'One Binary, One Command Contract'
domain: architecture
rules: false
files: ['packages/*/src/index.ts', 'packages/markdown/src/packages/cli/index.ts', 'packages/cli/**']
paths: ['packages/*/src/index.ts', 'packages/markdown/src/packages/cli/index.ts', 'packages/cli/**']
description: 'One compiled binary, every command behind the kernel Command contract, and packages/cli as the only composition root.'
---

# One Binary, One Command Contract

## Context

The tools this repository absorbs shipped as separate npm packages, each with its own entry file, argv handling and runtime floor. Each entry composed its own adapters, so a fix to process handling landed in one tool and not the others.

One binary built with `bun build --compile` removes the runtime floor and the install step. It also needs one place where commands and adapters meet; otherwise every package grows its own entry again.

## Decision

### 1. One binary

1. The repository MUST ship one binary, compiled from `packages/cli/src/main.ts`.
2. Every user-facing command MUST be a subcommand of that binary.

### 2. One Command contract

1. Every command package MUST export one factory that returns the kernel `Command`, from `src/index.ts`. markdown keeps only Package folders under `src`, so its factory sits at the root of its `cli` Package, `src/packages/cli/index.ts`, and the `.` export of its `package.json` names that file.
2. A command MUST reach the process only through the `Io` it receives and MUST return its exit code instead of setting it.
3. A command package MUST NOT parse the first argv token; `cli` routes on it and hands over the rest.

### 3. One composition root

1. `packages/cli` MUST be the only package that imports a command factory or a `host` adapter.
2. The `cli` entry files MUST stay thin: build the ports, call `execute`, set the exit code.

## Do's and Don'ts

### Do's

1. **DO** add a command as a new package plus one line in the command table in `cli`. (Decision 3)
2. **DO** write through `io.out` and `io.err`. (Decision 2)
3. **DO** keep each command's argv grammar in a pure parser inside its own package. (Decision 2)

### Don'ts

1. **DON'T** add a `bin` entry to a workspace `package.json`. (Decision 1)
2. **DON'T** touch `process.exitCode`, `process.argv` or `console` inside a command package. (Decision 2)
3. **DON'T** import one command's factory from another command. (Decision 3)

## Consequences

**Positive:**

1. **One install:** a user downloads one file and every command works.
2. **One seam:** tests drive a command through `Command.run` with fake `Io`.

**Negative:**

1. **Larger binary:** every command ships even when a user runs one.

**Risks:**

1. **The entry grows logic.** **Mitigation:** oxlint bans the `process` global outside `host` and `cli/src/main.ts`, so logic in the entry has nothing to reach.

## Compliance and Enforcement

1. **tsc:** each factory returns `Command`.
2. **oxlint** `no-restricted-globals`, `no-restricted-properties` and `no-restricted-imports`: `process`, `globalThis.process`, `console` and every Node builtin outside `host` and the entry; **fallow** `calls.forbidden`: `process.*` in the impure markdown zones.
3. **fallow** zones: only `cli` imports command packages and `host` (ARCH-003).
4. **Review:** a new command lands as a package plus one table line.

**Exceptions:** raise a separate ADR; human approval required. One bounded exception stands: markdown's declared platform gate (`packages/markdown/src/packages/foundation/lib/platform/`) reads the file system with Node directly instead of through a kernel port. It resolves every path against the `cwd` its command receives and never changes the process directory. The exception ends with the unit that moves markdown onto the kernel `Fs` port (architecture sketch §2, the `markdown` row), which is not yet scheduled.

## References

- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [Architecture sketch §1 and §2](../../docs/reports/architecture-sketch.md)
