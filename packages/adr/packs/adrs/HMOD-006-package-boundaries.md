---
type: adr
id: HMOD-006
title: 'Package Boundaries'
domain: harness-module
rules: false
files: ['**/src/**', '.fallowrc.json', 'harness.config.json', 'hancrafted.config.yaml']
paths: ['**/src/**']
description: 'Packages import each other only through entry points, never through private internals or tests/, the allowed directions come from project.zones in hancrafted.config.yaml, and only a Package with mayUseNode: true reaches Node builtins.'
---

# Package Boundaries

## Context

A Package, a folder that the options of the hancrafted plugin in `.oxlintrc.json` name (HMOD-001), has private subfolders, but nothing in the language stops a deep import. Once one Package imports another's internals, both must change together, and the small public surface is gone. Which Package may import which is a project decision, so the directions live in `hancrafted.config.yaml`; this ADR fixes the rules that hold in every project.

## Decision

### 1. Entry points only

1. Code outside a Package MUST import it only through its root entry points. This also holds for tools and test support.
2. A Package's `tests/` folder MUST NOT be imported by any other file.
3. A colocated test MAY import its same-folder, same-name subject, its Package's entry points, and Node builtins for in-test fixtures.

### 2. Directions from config

1. The allowed import directions between Packages MUST come from `project.zones` in `hancrafted.config.yaml`: one zone per Package, whose `mayImport` lists the zones it may import. A Package with an empty `mayImport` imports only itself.
2. Cycles between Packages MUST NOT exist (HDEP-003).

### 3. The platform gate

1. Only a Package whose entry in `project.zones` carries `mayUseNode: true` MAY import a Node builtin; every other Package reaches the platform through a gate's entry points.

## Do's and Don'ts

### Do's

1. **DO** import another Package through its root entry point. (Decision 1)
2. **DO** add a direction to `project.zones` in the change that needs it, and let review judge it. (Decision 2)
3. **DO** reach the filesystem through a Package with `mayUseNode: true`. (Decision 3)

### Don'ts

1. **DON'T** import `../other-package/lib/...`. (Decision 1)
2. **DON'T** import from another Package's `tests/`. (Decision 1)
3. **DON'T** import a Node builtin outside a Package with `mayUseNode: true`. (Decision 3)

## Consequences

**Positive:**

1. **Independent Packages:** internals change without touching other Packages.
2. **One platform seam:** effects on the host enter through one place.

**Negative:**

1. **Gate upkeep:** a new platform need adds an entry point to the gate.

**Risks:**

1. **A computed `import()` or `globalThis.process` escapes the graph.** **Mitigation:** review; HMOD-004 bans host globals in `.pure` files.

## Compliance and Enforcement

**Not built yet:** the key `project.zones`, and the check of tools and test support (§1.1). The Story `one-config` builds the first and the Story `adapters-agree` the second. Until then, the zones are `zoneGlobs` in `harness.config.json`, with `allow` for `mayImport` and `gate` for `mayUseNode`, and the Package folders are `packageGlob` in the same file.

1. **Graph tool** (HDEP-003): one zone per Package from `project.zones`, entry points as public files, `tests` folders unreachable, and a builtin ban outside zones with `mayUseNode: true`.
2. **Review:** new directions in `project.zones`.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HMOD-001 Source Layout](./HMOD-001-source-layout.md)
- [HDEP-003 Dependency Graph Base](./HDEP-003-dependency-graph-base.md)
