---
type: adr
id: ARCH-001
title: 'One Binary, One Command Contract'
domain: architecture
rules: false
files: ['packages/*/src/index.ts', 'packages/markdown/src/packages/cli/index.ts', 'packages/cli/**']
paths: ['packages/*/src/index.ts', 'packages/markdown/src/packages/cli/index.ts', 'packages/cli/**']
description: 'One compiled binary, every command behind the kernel Command contract, packages/cli as the only composition root, and named outcomes that only cli turns into exit codes.'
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

1. Every command package MUST export one factory that returns the kernel `Command`, from `src/index.ts`.
2. A command MUST reach the process only through the `Io` it receives and MUST return the name of an outcome. It MUST NOT return or set a number. The outcomes are `succeeded`, `helpShown`, `answeredNo`, `invalidCall`, `environmentFailed`, `interrupted` and `terminated`.
3. A command package MUST NOT parse the first argv token; `cli` routes on it and hands over the rest.

### 3. One composition root

1. `packages/cli` MUST be the only package that imports a command factory or a `host` adapter.
2. The `cli` entry files MUST stay thin: build the ports, call `execute`, set the exit code.

### 4. Exit codes

1. Only `cli` MUST turn an outcome into a number, with the map `exitCodes` of `hancrafted.config.yaml`.
2. The defaults are:

   | outcome | exit code |
   | --- | --- |
   | `succeeded` | 0 |
   | `helpShown` | 0 |
   | `answeredNo` | 1 |
   | `invalidCall` | 2 |
   | `environmentFailed` | 3 |
   | `interrupted` | 130 |
   | `terminated` | 143 |

3. Every exit code MUST be an integer from 0 to 255. `succeeded` MUST be 0. Only `helpShown` MAY also be 0.
4. An error that nobody caught MUST be `environmentFailed`.
5. An error message MUST go to stderr and name what the reader can do.

## Do's and Don'ts

### Do's

1. **DO** add a command as a new package plus one line in the command table in `cli`. (Decision 3)
2. **DO** write through `io.out` and `io.err`. (Decision 2)
3. **DO** keep each command's argv grammar in a pure parser inside its own package. (Decision 2)
4. **DO** end a command with the name of its outcome. (Decision 2)
5. **DO** say in an error message what the reader can do next. (Decision 4)

### Don'ts

1. **DON'T** add a `bin` entry to a workspace `package.json`. (Decision 1)
2. **DON'T** touch `process.exitCode`, `process.argv` or `console` inside a command package. (Decision 2)
3. **DON'T** import one command's factory from another command. (Decision 3)
4. **DON'T** write the number of an exit code in a command package. (Decision 2, Decision 4)

## Consequences

**Positive:**

1. **One install:** a user downloads one file and every command works.
2. **One seam:** tests drive a command through `Command.run` with fake `Io`.
3. **One meaning for each exit code:** a caller tells a "no" from a wrong call and from a broken machine, whatever command it ran.

**Negative:**

1. **Larger binary:** every command ships even when a user runs one.

**Risks:**

1. **The entry grows logic.** **Mitigation:** oxlint bans the `process` global outside `host` and `cli/src/main.ts`, so logic in the entry has nothing to reach.

## Compliance and Enforcement

**Not built yet:** the factory of `markdown` in `src/index.ts`. The Story `package-structure` builds it. Until then, the factory is in `packages/markdown/src/packages/cli/index.ts`, and the `.` export of its `package.json` names that file.

**Not built yet:** the file access of `markdown` through a kernel port. The Story `adapters-agree` builds it. Until then, `packages/markdown/src/packages/foundation/lib/platform/` reads the file system with Node directly. It resolves each path against the given `cwd` and never changes the folder of the process.

**Not built yet:** the named outcomes inside `markdown`. The Story `markdown-answers` builds them. Until then, `markdown` works with the numbers 0, 1 and 2, and its command turns them into outcomes.

**Not built yet:** the key `exitCodes` of the config. The Story `one-config` builds it. Until then, the defaults in `packages/cli/src/lib/exit-codes.pure.ts` always apply.

1. **tsc:** each factory returns `Command`, and a command returns the closed type `Outcome` of `kernel`, so a number does not compile.
2. **oxlint** `no-restricted-globals`, `no-restricted-properties` and `no-restricted-imports`: `process`, `globalThis.process`, `console` and every Node builtin outside `host` and the entry; **fallow** `calls.forbidden`: `process.*` in the impure markdown zones.
3. **fallow** zones: only `cli` imports command packages and `host` (ARCH-003).
4. **Review:** a new command lands as a package plus one table line.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [ARCH-019 One Config](./ARCH-019-one-config.md) — the config that holds `exitCodes`.
- [Architecture sketch §1 and §2](../../docs/reports/architecture-sketch.md)
