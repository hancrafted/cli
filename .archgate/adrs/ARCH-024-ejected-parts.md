---
type: adr
id: ARCH-024
title: 'Ejected Parts'
domain: architecture
rules: false
files: ['packages/eject/**']
paths: ['packages/eject/**']
description: 'hancrafted eject copies one part into a repository so that it runs there without the CLI, and touches nothing outside the one folder that it writes.'
---

# Ejected Parts

## Context

PV-06 consume-individually says that a project can use one feature without everything else, in some cases also without the CLI. Such a project needs the sources of the part, and it may change them.

The copy needs a way back: a project edits it and later wants the next version. Git already knows every edit, so the command needs no memory of its own beyond the version.

Pattern: copy into one folder, with its version. Price: somebody brings the edits back after a new copy.

## Decision

### 1. The command

1. `hancrafted eject <part> <folder>` MUST copy the code of a part, the shared packages that it needs and its own section of the config into one folder. It MUST change no other project file. The run record is not a project change (ARCH-023 run-records §7).
2. It MUST print the npm packages, the script and the lines for `.gitignore` that the project adds.
3. `--with-tests` also copies the unit tests and the Acceptance tests. Without it, no test is copied.

### 2. Without hancrafted

1. The ejected part MUST run without hancrafted installed, and MUST bring an offline check of its graders.

### 3. Recorded origin

1. The config in the folder MUST name the part and its version in `ejected`. To check for uncommitted edits before replacement, `eject` MUST compare the files with the hashes in Git, not just the index. It MUST NOT store a second set of hashes or a separate manifest.

### 4. A second run

1. A second run MUST replace the whole folder. The edits are in the git diff, and an agent brings them back.
2. It MUST write nothing when the folder has uncommitted changes, or when files are in it that `eject` did not create. Git tells which files those are: each one that is not tracked, and each one that was added after the commit that brought the version in `ejected`. In a folder whose config has no `ejected`, every file is one.
3. `--check` MUST write nothing and MUST say whether the copy is older than the release.

### 5. Parts as data

1. A domain MUST describe its part as data.
2. `eject` MUST NOT know a domain, and `cli` MUST connect them.

## Do's and Don'ts

### Do's

1. **DO** describe the files, the npm packages and the script of a part in the domain that owns it. (Decision 5)
2. **DO** ask git for uncommitted changes in the folder before the first write. (Decision 4)

### Don'ts

1. **DON'T** import hancrafted in a file that is copied. (Decision 2)
2. **DON'T** change a file outside the folder, such as `package.json`. (Decision 1)
3. **DON'T** write the name of a part into the code of `eject`. (Decision 5)

## Consequences

**Positive:**

1. **Use without the CLI:** a project runs the part with its own npm packages.
2. **No lost work:** every edit is committed before a new copy replaces it.

**Negative:**

1. **Edits come back by hand** or by an agent after each new copy.
2. **Sources that ship** have to run outside this workspace too.

**Risks:**

1. **A copy depends on hancrafted without anybody noticing,** because it was tried only where hancrafted is installed. **Mitigation:** try the part in a folder without hancrafted (§2).

## Compliance and Enforcement

**Not built yet:** the command `hancrafted eject`, its package and every ejected part. The Story `eject` builds them after the Epic. Until then, a project gets the grader kit for evals only through `hancrafted init` and `hancrafted update`, and needs the CLI to run a suite.

1. **Review:** a part runs without hancrafted, and `eject` names no domain.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md) — what `eject` may import.
- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md) — how `update` records what it wrote.
- [ARCH-023 Run Records](./ARCH-023-run-records.md)
- [EVL-004 Grader Contracts](./EVL-004-grader-contracts.md)
- [Product Vision](../../docs/vision/product.md) — PV-06 consume-individually.
