---
type: adr
id: ARCH-021
title: 'Path Patterns'
domain: architecture
rules: false
files: ['hancrafted.config.yaml', 'packages/config/**']
paths: ['**/hancrafted.config.yaml', 'packages/config/**']
description: 'One syntax for every path in the config, with * inside a name and ** for folders, matched by one matcher that always counts case and never enters a dot folder by a wildcard.'
---

# Path Patterns

## Context

When one key takes patterns and the next takes only literal paths, a person has to remember which is which, and a new package needs an entry in several lists. When two commands match the same pattern with different matchers, a file can be governed in one and invisible in the other.

The operating system adds a third difference. Node has a matcher of its own, but it ignores case in some patterns, so the same config gives another answer on another computer.

Pattern: one matcher for one syntax. Price: hancrafted does not use the matcher of Node and maintains its own.

## Decision

### 1. Syntax

1. Paths in the config MUST use `*` inside one name and `**` for any number of folders, in every key that can name more than one path.
2. Case MUST count.
3. A wildcard MUST NOT match a dot folder.
4. One matcher in `config` MUST serve every command.

### 2. Several matches in `indexes.folders`

1. When several entries of `indexes.folders` match a folder, the nearest config wins, then an exact path beats a pattern.
2. Two patterns with different settings for one folder MUST be refused.

### 3. Folders without an index file

1. A pattern MUST skip a folder without the index file.
2. At an exact path, `markdown index` creates the file and `markdown check` fails without it.

## Do's and Don'ts

### Do's

1. **DO** write the name of a dot folder when a pattern should reach into it. (Decision 1)
2. **DO** give one folder other settings with its exact path beside the pattern. (Decision 2)
3. **DO** name a folder by its exact path when its index must exist. (Decision 3)

### Don'ts

1. **DON'T** match a path with the matcher of Node or with an expression of your own. (Decision 1)
2. **DON'T** rely on the order of two patterns for the same folder. (Decision 2)

## Consequences

**Positive:**

1. **One syntax to learn,** and the same answer on every operating system.
2. **No entry for each package:** a pattern covers a package that is added later.

**Negative:**

1. **A matcher of our own** that needs its own tests.

**Risks:**

1. **A pattern matches nothing and the check passes.** **Mitigation:** use an exact path for a folder that must exist, because it fails without its index file.

## Compliance and Enforcement

**Not built yet:** the one matcher, and wildcards in every key. The Story `path-patterns` builds them. Until then, only some keys of `hancrafted.config.yaml` take patterns (`project.documentFiles`, `project.documentFolders`, `project.zones` and `verify.build.inputFiles`), and the folders and file names in `markdown-harness.config.yaml` are literal, as the decision record 0007-selector-is-two-literal-axes says. The Story replaces that record: a selector keeps the two axes `folders` and `fileNames`, and both accept wildcards. Without them, a new package needs an entry in several lists.

1. **Acceptance suite** of `markdown`, group `path-patterns`: the wanted answers as gap tests.
2. **Review:** no second matcher in another package.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-019 One Config](./ARCH-019-one-config.md)
- [ARCH-020 Nested Config](./ARCH-020-nested-config.md) — which config is the nearest.
- [HDOC-001 Document Folders](./HDOC-001-document-folders.md)
