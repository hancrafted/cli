---
type: adr
id: ARCH-024
title: 'Ejected Parts'
domain: architecture
rules: false
files: ['packages/eject/**']
paths: ['packages/eject/**']
description: 'hancrafted eject copies one part into a repository so that it runs there without the CLI, records the version and a hash for each file, and never overwrites an edited copy.'
---

# Ejected Parts

## Context

PV-06 consume-individually says that a project can use one feature without everything else, in some cases also without the CLI. Such a project needs the sources of the part, and it may change them.

A plain copy has no memory. Nobody can tell later which version it came from, or whether a file was edited, so an update either stops or destroys the work of the project.

Pattern: copy with a recorded origin. Price: an edited copy gets no automatic update.

## Decision

### 1. The command

1. `hancrafted eject <part> <folder>` MUST copy the sources of a part, add its npm packages and its script to `package.json`, and create a first config and an example suite when there are none.

### 2. Without hancrafted

1. The ejected part MUST run without hancrafted installed, and MUST bring an offline check of its graders.

### 3. Recorded origin

1. `ejected.json` beside the copy MUST hold the version and one hash for each file.

### 4. A second run

1. A second run MUST replace untouched files.
2. When one file was edited, it MUST write nothing and name the file.
3. `--check` MUST write nothing.

### 5. Parts as data

1. A domain MUST describe its part as data.
2. `eject` MUST NOT know a domain, and `cli` MUST connect them.

## Do's and Don'ts

### Do's

1. **DO** describe the files, the npm packages and the script of a part in the domain that owns it. (Decision 5)
2. **DO** compare each file with its hash in `ejected.json` before the first write. (Decision 4)

### Don'ts

1. **DON'T** import hancrafted in a file that is copied. (Decision 2)
2. **DON'T** replace the untouched files when another one was edited. (Decision 4)
3. **DON'T** write the name of a part into the code of `eject`. (Decision 5)

## Consequences

**Positive:**

1. **Use without the CLI:** a project runs the part with its own npm packages.
2. **No lost work:** an edited file is named and never replaced.

**Negative:**

1. **One edited file stops the update of the whole part.**
2. **Sources that ship** have to run outside this workspace too.

**Risks:**

1. **A copy depends on hancrafted without anybody noticing,** because it was tried only where hancrafted is installed. **Mitigation:** try the part in a folder without hancrafted (§2).

## Compliance and Enforcement

**Not built yet:** the command `hancrafted eject`, its package and every ejected part. The Story `eject` builds them. Until then, a project gets the grader kit for evals only through `hancrafted init` and `hancrafted update`, and needs the CLI to run a suite.

1. **Review:** a part runs without hancrafted, and `eject` names no domain.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md) — what `eject` may import.
- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md) — how `update` records what it wrote.
- [EVL-004 Grader Contracts](./EVL-004-grader-contracts.md)
- [Product Vision](../../docs/vision/product.md) — PV-06 consume-individually.
