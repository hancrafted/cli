---
type: adr
id: ARCH-004
title: 'Embedded Assets Through the Generated Manifest'
domain: architecture
rules: true
files: ['package.json', 'packages/**/*.ts', 'tooling/**/*.ts', 'scripts/**/*.ts']
paths: ['packages/host/**', 'packages/cli/src/main.ts', 'tooling/**/gen-embedded.ts', 'scripts/gen-embedded.ts']
description: 'Assets reach code through the kernel Assets port; the compiled binary embeds them through a generated table; no file outside host reads its own location, which the binary does not have.'
---

# Embedded Assets Through the Generated Manifest

## Context

A command ships files it did not write at run time: the ADR packs, and later the templates that init renders. Read from the source tree they work in development and fail in the compiled binary, which carries no tree. The failure shows only on a machine without the checkout, so no test run in the checkout sees it. A file that finds its assets with `import.meta.url` or `import.meta.dirname` is the usual cause.

Options:

1. **Read next to the binary.** One code path, but the install becomes a folder, and a moved binary loses its assets.
2. **Self-relative reads with a fallback.** Works in both places until a path changes, and the branch that fails is the one nobody runs.
3. **One port, two adapters and a generated table.** Domains call `Assets`; the binary embeds the files the table lists; a check keeps the table equal to the tree. Chosen.

## Decision

### 1. One port

1. Domain code MUST reach an asset only through the `Assets` port of `kernel`, by id.
2. An id MUST be the repo-relative path of a file under an asset root that `embedded-table.ts` in `tooling/` names. An id MUST NOT leave its asset root.
3. `host` MUST implement the port twice: `treeAssets` reads a source tree and `embeddedAssets` reads the table the binary carries.

### 2. One manifest

1. The table MUST be `packages/cli/src/embedded.generated.ts`, written by `gen-embedded.ts` in `tooling/` with one `import ... with { type: 'file' }` per asset, and MUST NOT be edited by hand.
2. The table MUST leave out the ADR files of a pack that `packs.json` marks `unreleased`. `npm run gen:embedded:check` MUST fail on any other file the roots hold and the table lacks, or the reverse, and MUST run in the verify plans `static`, `all` and `push`.
3. `binary-smoke.ts` in `tooling/` MUST run the compiled binary from an empty folder in the verify plans `all`, `push` and `build`.
4. `packages/cli/src/main.ts` MUST choose `embeddedAssets` when `process.versions.bun` is set and `treeAssets` otherwise, wrapped in `releasedAssets` unless the working folder is the source tree, and MUST import the table dynamically, since node cannot load a `type: 'file'` import.

### 3. No self-relative read (📜 Rule: `no-self-relative-reads`)

1. A file of a workspace package or of `tooling/` MUST NOT read `import.meta.url`, `import.meta.dirname` or `import.meta.filename`, except in `packages/host` and in test files.
2. A test file MAY read them to find its fixtures, since a test runs from the source tree.
3. Code that needs the source tree under node MUST take it from `sourceTreeRoot()` in `host`.

## Do's and Don'ts

### Do's

1. **DO** read an asset with `ports.assets.text(id)` and list a folder with `ports.assets.list(prefix)`. (Decision 1)
2. **DO** run `npm run gen:embedded` after adding, renaming or deleting a file under an asset root. (Decision 2)
3. **DO** add a new asset root to `embedded-table.ts` in `tooling/`. (Decision 2)
4. **DO** ask `host` for `sourceTreeRoot()` when node needs the checkout. (Decision 3)

### Don'ts

1. **DON'T** read an asset with `node:fs` or a path built from the location of the reading file. (Decision 1)
2. **DON'T** edit `embedded.generated.ts` by hand. (Decision 2)
3. **DON'T** add a fallback that reads the tree when the table lacks an entry. (Decision 2)
4. **DON'T** ask the port for an id that leads out of an asset root. (Decision 1)
5. **DON'T** read `import.meta.url`, `import.meta.dirname` or `import.meta.filename` outside `host` and tests. (Decision 3, 📜 Rule: `no-self-relative-reads`)

## Consequences

**Positive:**

1. **One behaviour in both runtimes:** the smoke test runs the shipped binary from an empty folder.
2. **Drift fails early:** a pack file added without regenerating turns the check red before any build.
3. **Testable domains:** memory ports seed assets as a plain table.

**Negative:**

1. **A generated file in the tree:** it changes whenever an asset is added or removed, so a diff shows the table too.
2. **The table is not type checked:** it carries `@ts-nocheck`, because the compiler resolves a `type: 'file'` import as a module and rejects a `.md` or `.d.ts` file.
3. **Whole files in the binary:** every asset adds its bytes to the binary.

**Risks:**

1. **The rule reads text.** A read through another name, such as `process.argv[1]`, passes it. **Mitigation:** the smoke test runs the binary from an empty folder, so any read of the tree fails there.
2. **A new asset root is missing from the generator.** The tree adapter then finds files that the binary lacks. **Mitigation:** the smoke test syncs the packs from an empty folder and compares every byte with the tree.

## Compliance and Enforcement

**Not built yet:** `embedded-table.ts`, `gen-embedded.ts` and `binary-smoke.ts` in `tooling/`. The Story `package-structure` moves them. Until then, they are in `scripts/`, and the rule covers both folders.

**Not built yet:** a source tree adapter that lists nothing for a prefix outside an asset root. The Story `adapters-agree` builds it. Until then, `treeAssets` refuses an id that leaves the source tree, but it reads and lists files anywhere inside that tree.

1. **Rule** `no-self-relative-reads` (archgate, error): every `.ts` file of a workspace package and of `tooling/`, except `packages/host`, test files and the pack assets.
2. **gen-embedded `--check`** (verify): the table equals the tree without the files of an unreleased pack.
3. **Binary smoke** (verify): the compiled binary runs from an empty folder.
4. **Review:** a new asset root, and any change to the table that is not generator output.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [Architecture sketch §2 and §4](../../docs/reports/architecture-sketch.md)
- [Bun single-file executables](https://bun.sh/docs/bundler/executables) — embedding files with `type: 'file'`.
