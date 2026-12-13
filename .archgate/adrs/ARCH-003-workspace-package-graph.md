---
type: adr
id: ARCH-003
title: 'Workspace Package Graph'
domain: architecture
rules: true
files: ['package.json', 'packages/*/package.json', 'harness.config.json']
paths: ['package.json', 'packages/*/package.json', 'harness.config.json', '.fallowrc.json']
description: 'The workspace packages and the only dependency edges allowed between them, carried by zoneGlobs, enforced on imports by fallow zones and on manifests by a rule.'
---

# Workspace Package Graph

## Context

A workspace package is the unit of dependency. One wrong edge undoes the layering: a domain that depends on `host` can reach Node, and a domain that depends on another domain couples two commands that ship apart. Each such edge looks small in review.

Imports and manifests drift on their own. fallow zones see imports but not `package.json`, so a manifest can declare an edge no file uses yet, and the next change imports through it without anyone noticing. The edge list therefore lives in one place, `zoneGlobs` in `harness.config.json`, and two checks read it.

## Decision

### 1. The edge list

1. `kernel` MUST depend on no workspace package, and no package MUST depend on `cli`.
2. `host`, `slots`, `markdown`, `adr`, `verify` and `eval` MUST depend only on `kernel`.
3. `init` MUST depend only on `kernel` and on the `contract.ts` files of `adr` and `verify`.
4. `cli` MAY depend on every other package; it is the only package that names `host` and a domain together.
5. A test MAY import its own package and the testing export of `host`. A package that does so MUST declare `host` in `devDependencies` and MUST carry a `<package>:test` zone that allows `host` for its `*.test.ts` files; no other zone of that package MAY allow `host`.

### 2. One list, two checks (📜 Rule: `workspace-edges`)

1. `zoneGlobs` MUST carry the edge list as allow lists. A zone named `<package>` or `<package>:<module>` belongs to that package.
2. Every workspace package listed in the root `package.json`, glob entries expanded, MUST be in the §1 list and have a zone; a manifest that cannot be read MUST fail.
3. A dependency of one workspace package on another MUST be an edge both §1 and its zones allow, and `zoneGlobs` MUST allow no edge §1 forbids. The one exception is §1 item 5: a `<package>:test` zone MAY allow `host`, and its `devDependencies` MAY name `host`. The rule carries its own copy of the §1 list.
4. The fallow zones in `.fallowrc.json` MUST allow the same edges on imports.

## Do's and Don'ts

### Do's

1. **DO** add a new package's zone to `zoneGlobs` in the change that creates the package. (Decision 2)
2. **DO** run another command as a process when a domain needs it, never as an import. (Decision 1)
3. **DO** change this ADR before adding an edge to `zoneGlobs`. (Decision 2, 📜 Rule: `workspace-edges`)

### Don'ts

1. **DON'T** add `host` or another domain to a domain's `dependencies`. (Decision 1)
2. **DON'T** import from `cli`. (Decision 1)
3. **DON'T** widen an allow list in `.fallowrc.json` alone. (Decision 2)

## Consequences

**Positive:**

1. **One source:** the graph sits in `zoneGlobs`, and both checks read it.
2. **Manifests stay honest:** an unused edge in `package.json` fails before code uses it.

**Negative:**

1. **Two files to edit:** until init's fallow template generates `.fallowrc.json`, a zone change touches both files.

**Risks:**

1. **`.fallowrc.json` and `zoneGlobs` drift apart.** **Mitigation:** review checks both together until the template generates `.fallowrc.json` and `verify static` drift-checks it.

## Compliance and Enforcement

1. **Rule** `workspace-edges` (archgate, error): every workspace `package.json` against `zoneGlobs`.
2. **fallow** zones, `unlisted-dependencies` and `circular-dependencies`: imports.
3. **Review:** any change to an allow list.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [HDEP-003 Dependency Graph Base](./HDEP-003-dependency-graph-base.md)
- [HMOD-006 Package Boundaries](./HMOD-006-package-boundaries.md)
- [Architecture sketch §1](../../docs/architecture/sketch.md)
