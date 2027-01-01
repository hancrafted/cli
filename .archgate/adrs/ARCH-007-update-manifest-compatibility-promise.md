---
type: adr
id: ARCH-007
title: 'The Update Manifest Compatibility Promise'
domain: architecture
rules: true
files: ['packages/init/src/update/**/*.ts', 'packages/init/fixtures/inits/*.json']
paths: ['packages/init/src/update/manifest*', 'packages/init/src/update/frozen-inits*', 'packages/init/fixtures/inits/**']
description: 'Every binary reads and updates, with no conflict of its own making, every manifest a released binary wrote; a manifest shape change raises HANCRAFTED_VERSION.'
---

# The Update Manifest Compatibility Promise

Status: accepted.

## Context

An adopter commits `.hancrafted/manifest.json` (ARCH-006) and runs whatever binary is newest on the machine. A binary that misreads an older manifest replaces a user's edit or refuses a file it wrote itself. A binary that reads a newer manifest it does not understand can drop records it never knew. Neither failure shows at the moment of the change: it shows in an adopter's repo, later.

Options:

1. **Parse-only fixtures written by hand.** Cheap, but they prove the parser accepts a shape, not that update decides correctly on a real repo, and nothing ties them to what an init wrote.
2. **A digest of the parser's source pinned to the version.** A reformat or a rename trips it, so the pin is bumped by habit.
3. **Frozen real inits plus a shape signature computed by running the code, pinned to the version.** Chosen: the fixtures prove no conflict on a real tree, for the parts that drifted; the signature catches any change to what is written, digested or refused.

## Decision

### 1. The promise (📜 Rule: `manifest-shape-pinned`)

1. Every binary MUST read, and `update --check` with no conflict of its own making, every manifest a released binary wrote. Before the first release the promise covers the first init that wrote a manifest and the current one.
2. `packages/init/fixtures/inits/` MUST hold a frozen real init per promised shape: the tree init wrote, less `.git`, `node_modules`, `package-lock.json` and installed skill folders. Each pinned version MUST have one whose manifest that version wrote.
3. `manifestShape` digests what is written and refused: the bytes `serializeManifest` writes for every record form, the key of every kind, the canonical text of every kind and its digest, CRLF included, and twelve probe manifests the parser refuses or reads. `MANIFEST_SHAPES` pins each digest to the first version that writes it.
4. A shape change MUST raise `HANCRAFTED_VERSION` and append a pin for that version.

### 2. Refusing what it cannot read

1. A manifest whose `writer` is newer than the binary MUST be refused with exit 2, naming both versions, before `harness.config.json` or any other file is read.
2. An unknown field, key kind, policy or schema MUST be refused, never misread.
3. A change schema 1 cannot express MUST raise the schema number; the newer binary reads every older schema, and an older one refuses the newer.
4. A field MUST NOT be removed or renamed within a schema.

## Do's and Don'ts

### Do's

1. **DO** freeze a real init with `npm run freeze:init-fixture -- <commit|current> <name>` for every pinned version. (Decision 1, 📜 Rule: `manifest-shape-pinned`)
2. **DO** raise `HANCRAFTED_VERSION` and append `{ version, signature }` to `MANIFEST_SHAPES` when `manifest-shape.test.ts` fails. (Decision 1)
3. **DO** read the manifest before any other file of the repo. (Decision 2)

### Don'ts

1. **DON'T** edit a pin's signature in place to make the test pass. A probe widened while every output stays byte-identical re-pins the latest pin, and only before its version is released. (Decision 1)
2. **DON'T** regenerate a frozen init to make a compatibility failure go away; fix the reader. (Decision 1)
3. **DON'T** remove or rename a manifest field inside a schema. (Decision 2)

## Consequences

**Positive:**

1. **No conflict on a real tree:** a frozen init fails when update would refuse a file its own older binary wrote, for the parts that drifted since; a change that keeps the same conflict-free outcome passes there and is caught by the signature.
2. **No silent shape change:** a change to what is written, keyed, canonicalised or refused fails the unit lane until the version moves.

**Negative:**

1. **Fixture weight:** each frozen init is a few hundred kilobytes of JSON.
2. **Pin upkeep:** a deliberate shape change costs a version bump and a new frozen init.

**Risks:**

1. **A pin edited in place hides a shape change inside one version.** The test sees only the last pin. **Mitigation:** review reads every change to `MANIFEST_SHAPES`; a released version's pin never changes.
2. **Frozen inits lack skill folders.** **Mitigation:** the `update-previous-binary` build step runs real previous binaries with real folders.
3. **The rule cannot tell a released version from an unreleased one.** **Mitigation:** release review checks that the released version has a pin and a frozen init.

## Compliance and Enforcement

**Not built yet:** a CLI that supports no release before the current one. The Story `no-old-releases` builds it and deletes this ADR. Its number is not used again. Until then, this whole ADR holds. `harness.config.json` becomes `hancrafted.config.yaml` with the Story `one-config`.

1. **Rule** `manifest-shape-pinned` (archgate, error): every version in `MANIFEST_SHAPES` has a frozen init whose manifest `writer` is that version, and a frozen init exists whose manifest has no block comment style.
2. **Tests:** `manifest-shape.test.ts` (signature, version order, no pin above `HANCRAFTED_VERSION`), `frozen-inits.test.ts` (no conflict, no process run), `manifest-compat.test.ts`.
3. **Build plan:** `update-previous-binary` updates projects made before the manifest and by the first manifest-writing init.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md)
- [ARCH-011 Update on Older Repos](./ARCH-011-update-on-older-repos.md)
- [ARCH-012 Update Apply Order](./ARCH-012-update-apply-order.md)
- [Semantic Versioning](https://semver.org/)
