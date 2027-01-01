---
type: adr
id: HMOD-001
title: 'Source Layout'
domain: harness-module
rules: true
files: ['**/src/**', 'harness.config.json', '.oxlintrc.json']
paths: ['**/src/**']
description: 'Every source file under a src/ folder sits in a flat Package that the options of the hancrafted plugin in .oxlintrc.json name; root files are entry points, subfolders are private, and no barrel re-exports a subtree.'
---

# Source Layout

## Context

An agent navigates a codebase by its folders. When every source file sits in a Package with a small public surface, the agent finds entry points by listing one folder, and private code stays private. Uniform positions also make every file addressable by a glob, so ADRs and the graph tool reach it.

Which folders are Packages is a project choice, so it lives in the options of the hancrafted plugin in `.oxlintrc.json`: one folder glob or a list of them, where `*` stands for one whole folder name. The default is `src/packages/*`.

Example shape for the default:

```text
src/packages/
  <package-name>/
    index.ts                 entry point
    lib/
      <subject>.pure.ts
      <subject>.test.ts
      <subject>.impure.ts
      <subject>.types.ts
    tests/
      <scenario>.test.ts
```

## Decision

### 1. Packages (📜 Rule: `hmod-source-layout`)

1. Every source file under a `src/` folder MUST sit in a Package: a folder that the options of the plugin name, with a kebab-case name wherever the glob has `*`.
2. A source file beside the Package folders MUST fail; the folder above them holds only Package folders and agent instructions (`AGENTS.md`, `CLAUDE.md`). A script that people or CI start is an entry point too.
3. Packages MUST NOT nest.

### 2. Public surface

1. A Package's root files are its entry points; every file in a subfolder is private.
2. A Package MAY expose several narrow entry points; a barrel that re-exports a whole subtree MUST NOT exist.
3. A Package's `tests/` folder is private and reaches the Package only through its entry points.

## Do's and Don'ts

### Do's

1. **DO** put each source file in a Package that the options of the plugin name. (Decision 1, 📜 Rule: `hmod-source-layout`)
2. **DO** expose several small entry points rather than one barrel. (Decision 2)
3. **DO** compose two Packages in a third Package that imports both entry points. (Decision 1)

### Don'ts

1. **DON'T** put a source file under `src/` outside a Package. (Decision 1)
2. **DON'T** nest a Package inside a Package. (Decision 1)
3. **DON'T** add a barrel that re-exports a whole subtree. (Decision 2)

## Consequences

**Positive:**

1. **Deep modules:** a small public surface over private internals.
2. **Glob-addressable files:** ADRs and the graph tool reach every file.

**Negative:**

1. **Flat Packages:** a subsystem needs a third Package to compose two others.

**Risks:**

1. **A barrel returns under a legal name.** **Mitigation:** review reads every new root file.

## Compliance and Enforcement

**Not built yet:** the plugin for oxlint in a project that `hancrafted init` sets up. Approved Acceptance tests list the files that the packs install, so the Story `lint-plugin` waits for the approval of their change. Until then, the archgate rule `hmod-source-layout` checks the files that `sourceGlobs` in `harness.config.json` names, less the `adrExemptions` globs for this ADR. The Package folders are `packageGlob` in the same file. The repository that maintains the packs runs both.

1. **Rule** `hmod-source-layout` (plugin for oxlint, error): governed files under a `src/` folder, with the Package folders from the options of the plugin.
2. **Graph tool:** the Package zones of HMOD-006 hold the import side.
3. **Review:** barrels (§2.2).

**Exceptions:** an override in `.oxlintrc.json` with its reason and a link to the ticket that removes it, reviewed like code; otherwise raise a separate ADR.

## References

- [HMOD-002 File Classifiers and Names](./HMOD-002-file-classifiers-and-names.md)
- [HMOD-006 Package Boundaries](./HMOD-006-package-boundaries.md)
