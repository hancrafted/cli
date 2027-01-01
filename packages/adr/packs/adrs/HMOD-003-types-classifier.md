---
type: adr
id: HMOD-003
title: 'The types Classifier'
domain: harness-module
rules: true
files: ['**/src/**', 'harness.config.json', '.oxlintrc.json']
paths: ['**/src/**']
description: 'Every exported type declaration lives in a .types file, and a .types file holds declarations only: no runtime value, no runtime import, no executable statement.'
---

# The types Classifier

## Context

A type declaration is an `interface`, a `type` alias or an `enum`. When every exported declaration lives in a `.types` file, a reader finds a Package's shapes by listing files. A `.types` file with no runtime import is never a link in the runtime graph. The violation happens in the other file, so the rule checks every Package file.

## Decision

### 1. Where exported types live (📜 Rule: `hmod-types-placement`)

1. Every exported type declaration MUST live in a `.types` file. This also covers a type that a file exports by default or in a list.
2. A private local type beside its only consumer MUST stay there.
3. An entry point MAY re-export a type with `export type { Shape } from './lib/shape.types'`.

### 2. What a types file holds

1. A `.types` file MUST hold type declarations only: no exported function, class or constant, and no executable statement.
2. A `.types` file MUST take only type-only imports.
3. A Package's own types MUST NOT live in an ambient `.d.ts` file.

## Do's and Don'ts

### Do's

1. **DO** move an exported `interface`, `type` or `enum` into a `.types` file. (Decision 1, 📜 Rule: `hmod-types-placement`)
2. **DO** keep a private type beside its only consumer. (Decision 1)
3. **DO** write `import type` inside a `.types` file. (Decision 2)

### Don'ts

1. **DON'T** export a type from an implementation file, also not by default or in a list. (Decision 1)
2. **DON'T** put a function, class or constant in a `.types` file. (Decision 2)
3. **DON'T** use `.d.ts` for a Package's own types. (Decision 2)

## Consequences

**Positive:**

1. **One address for shapes:** a Package's types are found by listing files.
2. **No runtime edges:** a `.types` file never pulls code into the graph.

**Negative:**

1. **Enums emit code:** an `enum` in a `.types` file is not erased at build.

**Risks:**

1. **An export in a list (`export type { Local }`) of a local type is easy to overlook.** **Mitigation:** the rule covers it, and review reads entry points.

## Compliance and Enforcement

**Not built yet:** the plugin for oxlint in a project that `hancrafted init` sets up. Approved Acceptance tests list the files that the packs install, so the Story `lint-plugin` waits for the approval of their change. Until then, the archgate rule `hmod-types-placement` checks the files that `sourceGlobs` in `harness.config.json` names, less the `adrExemptions` globs for this ADR. The Package folders are `packageGlob` in the same file. An export in a list, such as `export type { Local }`, passes the rule, and review checks it. The repository that maintains the packs runs both.

1. **Rule** `hmod-types-placement` (plugin for oxlint, error): governed non-test files inside the Package folders that the options of the hancrafted plugin in `.oxlintrc.json` name.
2. **Graph tool:** a `.types` file has no runtime import edge (HMOD-006 zones).
3. **Review:** executable statements and `.d.ts` files.

**Exceptions:** an override in `.oxlintrc.json` with its reason and a link to the ticket that removes it, reviewed like code; otherwise raise a separate ADR.

## References

- [HMOD-002 File Classifiers and Names](./HMOD-002-file-classifiers-and-names.md)
- [TypeScript type-only imports and exports](https://www.typescriptlang.org/docs/handbook/modules/reference.html#type-only-imports-and-exports)
