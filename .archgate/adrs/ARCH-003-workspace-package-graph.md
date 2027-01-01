---
type: adr
id: ARCH-003
title: 'Workspace Package Graph'
domain: architecture
rules: true
files: ['package.json', 'packages/*/package.json', 'hancrafted.config.yaml', 'harness.config.json']
paths: ['package.json', 'packages/*/package.json', 'hancrafted.config.yaml', 'harness.config.json', '.fallowrc.json']
description: 'The workspace packages and the only dependency edges allowed between them, carried by project.zones, enforced on imports by fallow zones and on manifests by a rule.'
---

# Workspace Package Graph

## Context

A workspace package is the unit of dependency. One wrong edge undoes the layering: a domain that depends on `host` can reach Node, and a domain that depends on another domain couples two commands that ship apart. Each such edge looks small in review.

Imports and manifests drift on their own. fallow zones see imports but not `package.json`, so a manifest can declare an edge no file uses yet, and the next change imports through it without anyone noticing. The edge list therefore lives in one place, `project.zones` in `hancrafted.config.yaml`, and two checks read it.

## Decision

### 1. The edge list

1. `kernel` MUST depend on no workspace package, and no package MUST depend on `cli`.
2. `host`, `config`, `slots`, `markdown`, `adr`, `verify`, `evals` and `eject` MUST depend only on `kernel`. A domain MUST NOT import `config`: `cli` hands it the resolved values. The package and the command `eval` are called `evals`, and the command has no alias.
3. `init` MUST depend only on `kernel` and on the `contract.ts` files of `adr` and `verify`.
4. `cli` MAY depend on every other package; it is the only package that names `host` and a domain together.
5. A test MAY import its own package and the testing export of `host`. A package that does so MUST declare `host` in `devDependencies` and MUST carry a `<package>:test` zone that allows `host` for its `*.test.ts` files; no other zone of that package MAY allow `host`. A test helper in `src/` MAY import only the testing export of `host`. ARCH-018 acceptance-suites says what a suite may import.
6. A tooling folder MAY import the entry points of a package. It MUST NOT read the private files of a package by path.
7. A package MUST NOT import `tooling/`, except from its folder `acceptance/`.

### 2. One list, two checks (📜 Rule: `workspace-edges`)

1. `project.zones` MUST carry the edge list in `mayImport`. A zone named `<package>` or `<package>:<module>` belongs to that package.
2. Every workspace package listed in the root `package.json`, glob entries expanded, MUST be in the §1 list and have a zone; a manifest that cannot be read MUST fail. Tooling folders MUST have a zone too.
3. A dependency of one workspace package on another MUST be an edge both §1 and its zones allow, and `project.zones` MUST allow no edge §1 forbids. The check MUST compare entry points, not only package names. The one exception is §1 item 5: a `<package>:test` zone MAY allow `host`, and its `devDependencies` MAY name `host`. The rule carries its own copy of the §1 list, and §1 stays the one independent list.
4. The fallow zones in `.fallowrc.json` MUST be generated from `project.zones` by `npm run gen:fallowrc`, so they allow the same edges on imports. The `gen-fallowrc` step of `verify` regenerates the file in memory and fails on any difference.

## Do's and Don'ts

### Do's

1. **DO** add the zone of a new package or tooling folder to `project.zones` in the change that creates it. (Decision 2)
2. **DO** run another command as a process when a domain needs it, never as an import. (Decision 1)
3. **DO** change this ADR before adding an edge to `project.zones`. (Decision 2, 📜 Rule: `workspace-edges`)

### Don'ts

1. **DON'T** add `host` or another domain to a domain's `dependencies`. (Decision 1)
2. **DON'T** import from `cli`. (Decision 1)
3. **DON'T** import `config` in a domain; take the resolved values as an argument. (Decision 1)
4. **DON'T** edit `.fallowrc.json` by hand; change `project.zones` and run `npm run gen:fallowrc`. (Decision 2)

## Consequences

**Positive:**

1. **One source:** the graph sits in `project.zones`, and both checks read it.
2. **Manifests stay honest:** an unused edge in `package.json` fails before code uses it.

**Negative:**

1. **A regenerate step:** a zone change in `project.zones` needs `npm run gen:fallowrc` before it passes.

**Risks:**

1. **A hand edit of `.fallowrc.json` slips in.** **Mitigation:** the `gen-fallowrc` step fails in the commit, static, all and push plans.

## Compliance and Enforcement

**Not built yet:** the package `config` and the key `project.zones`. The Story `one-config` builds them. Until then, `zoneGlobs` in `harness.config.json` holds the zones, with `allow` for `mayImport`, and the rule reads it there.

**Not built yet:** the command name `evals`. The package has its name, and the Story `evals-rename` still renames the command. Until then, the command is called `eval`.

**Not built yet:** the package `eject`. Ticket [131, eject](https://github.com/hancrafted/cli/issues/131) builds it after the Epic. Until then, there is no such package.

**Not built yet:** the zones of the tooling folders, the checks of §1.6 and §1.7, and the comparison of entry points. The Story `adapters-agree` builds them. Until then, the rule compares package names, and review checks the imports of a tooling folder.

**Deviation from SA-03 use-domain-driven-design:** that tenet names three kinds of shared packages, the contracts, the adapters and the entry point. `config` is a fourth one, because every domain needs its settings and none of them owns the file. The Maintainer approved it.

1. **Rule** `workspace-edges` (archgate, error): every workspace `package.json` against `project.zones`.
2. **fallow** zones, `unlisted-dependencies` and `circular-dependencies`: imports.
3. **`verify` step** `gen-fallowrc` (`scripts/gen-fallowrc.ts --check`): `.fallowrc.json` equals the zones generated from `project.zones`.
4. **Review:** any change to an allow list.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [ARCH-018 Acceptance Suites](./ARCH-018-acceptance-suites.md)
- [ARCH-019 One Config](./ARCH-019-one-config.md)
- [HDEP-003 Dependency Graph Base](./HDEP-003-dependency-graph-base.md)
- [HMOD-006 Package Boundaries](./HMOD-006-package-boundaries.md)
- [Architecture sketch §1](../../docs/reports/architecture-sketch.md)
