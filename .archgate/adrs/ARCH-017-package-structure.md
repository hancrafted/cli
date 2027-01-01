---
type: adr
id: ARCH-017
title: 'Package Structure'
domain: architecture
rules: true
files: ['packages/**', 'tooling/**']
paths: ['packages/*/*', 'packages/*/src/*', 'packages/*/src/command/**', 'tooling/*/*', 'tooling/*/src/*']
description: 'The folders and files that every package and every folder in tooling/ may have, where entry points, commands, test support and test data stand, and the shrinking list of folders that break this today.'
---

# Package Structure

## Context

SA-07 uniform-packages asks that every package and every tooling folder is built the same way, so that an agent that knows one of them finds its way in all others. That tenet leaves it to an ADR to name the folders and to say when each one applies.

Without one answer, the same kind of file stands in another place in each package: test data in `fixtures/`, in `src/fixtures/` or beside the test, and test support in folders with different names. An agent then searches, or copies the nearest pattern.

Pattern: one uniform module layout. Price: a small package has the same folders as a large one, once it has something to put in them.

## Decision

### 1. Entries of a folder

1. Every package and every folder directly in `tooling/` MUST use only the entries of this table.

   | Entry                                                    | Condition                                               |
   | -------------------------------------------------------- | ------------------------------------------------------- |
   | `src/`                                                   | always                                                  |
   | `package.json`                                           | the folder is a workspace package                       |
   | `acceptance/`                                            | always, except for a package that holds only types      |
   | `docs/`, `GLOSSARY.md`                                   | a domain, or a tooling folder with documents of its own |
   | `assets/`, `skills/`, `packs/`                           | the binary carries these files                          |
   | `README.md`, `LICENSE`, dotfiles of git and of a scanner | where needed                                            |

### 2. Test data and evals

1. `fixtures/` MUST NOT stay: its cases move into `acceptance/`, and other test data stands beside its test in `src/`.
2. The folder `evals/` in the package of the evals command moves into `src/`, except the suites.

### 3. Entry points

1. The files directly in `src/` MUST be entry points: `index.ts`, and where needed `contract.ts` for other domains, `testing.ts` for tests of other packages, and `main.ts` for the binary.
2. A generated file MAY stand there.
3. In a tooling folder, each script is an entry point.

### 4. Commands

1. A package with a command MUST hold it in `src/command/`: one file for the arguments, one for the command, and one folder for each subcommand that has more than one file.

### 5. No inner package

1. A package MUST NOT contain another package.

### 6. Test support

1. Test support MUST be in `acceptance/support/` or in a file `<name>.testing.ts` beside its subject.

### 7. List of open folders (📜 Rule: `package-structure`)

1. A rule MUST list each folder that breaks §1 to §6, as far as file paths show it.
2. An exception MUST name what removes it.

## Do's and Don'ts

### Do's

1. **DO** start a new package with `package.json`, `src/index.ts` and `acceptance/`, and add another entry when it has something to hold. (Decision 1)
2. **DO** put test data beside the test that reads it. (Decision 2)
3. **DO** delete the entry of a folder from the list in the change that repairs the folder. (Decision 7, 📜 Rule: `package-structure`)

### Don'ts

1. **DON'T** put a private file directly into the `src/` of a package. (Decision 3)
2. **DON'T** collect test support in a folder `testing/`. (Decision 6)
3. **DON'T** add a new folder to the list to make the check pass. (Decision 7)

## Consequences

**Positive:**

1. **One map for all areas:** whoever knows one package finds code, documents and the Acceptance suite in any other.
2. **A list that only shrinks:** a new breach fails, and so does an entry that is no longer needed.

**Negative:**

1. **More folders than a small package needs.**
2. **The list changes with a rename:** whoever renames a listed folder renames its entry too.

**Risks:**

1. **A listed folder gets more wrong files unnoticed,** because the list names folders and not files. **Mitigation:** review reads what a change adds to a listed folder.

## Compliance and Enforcement

**Not built yet:** the structure in the folders that the rules file lists, `src/command/` in the package of the evals command and in `markdown`, and the file name `<name>.testing.ts`. The Story `package-structure` moves the folders and the commands, and the Story `lint-plugin` allows the file name. Until then, the listed folders stay as they are, and the rule of HMOD-002 file-classifiers-and-names still refuses that file name below a package root.

1. **Rule** `package-structure` (archgate, error): what file paths show of §1, §2, §3, §5 and §6, for every folder in `packages/` and `tooling/`. It checks the names of the entries, that `src/` and `acceptance/` are there, that a package has a `package.json`, the files directly in `src/`, and folders with the name `fixtures/` or `testing/`, except inside a case or a shared project. A folder for test support with another name is left to review. The rule finds an inner package by `src/packages/` or by a `package.json` below `src/`. It also fails for an entry in its list that breaks nothing any more.
2. **Review:** the conditions in the table that a path does not show, such as whether the binary carries a file. Also §4, because a path does not show whether a package has a command, and test support in a file with an ordinary name.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [ARCH-018 Acceptance Suites](./ARCH-018-acceptance-suites.md)
- [HDOC-001 Document Folders](./HDOC-001-document-folders.md) — what `docs/` holds.
- [HMOD-002 File Classifiers and Names](./HMOD-002-file-classifiers-and-names.md)
- [Software Architecture Vision](../../docs/vision/software-architecture.md) — SA-07 uniform-packages.
