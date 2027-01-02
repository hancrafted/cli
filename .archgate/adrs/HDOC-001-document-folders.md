---
type: adr
id: HDOC-001
title: 'Document Folders'
domain: harness-doc
rules: true
files: ['**/docs/**', 'markdown-harness.config.yaml', 'hancrafted.config.yaml']
paths: ['**/docs/index.md', '**/docs/product/**/*.md', '**/docs/decision-records/**/*.md', '**/docs/reports/**/*.md', '**/docs/references/**/*.md', 'markdown-harness.config.yaml', 'hancrafted.config.yaml']
description: 'The path of a document says what kind it is: product, decision-records, reports or references, in the root docs/ or in the docs/ of its domain. A folder starts with its first document, and a rule in the config governs it.'
---

# Document Folders

## Context

An agent sees the path of a document before its text. When documents that describe today's product sit beside old measurements and rejected designs, the path does not say which text to trust. The agent then reads all of them, or trusts the wrong one.

A document in a folder that no rule governs passes every check and appears in no index. Nobody notices, unless the gap itself fails.

Options:

1. **Folders by topic.** Related texts sit together, but a topic folder mixes facts, choices and measurements.
2. **One folder, with the kind in the frontmatter.** An agent has to open a document to learn its kind.
3. **Folders by kind, inside the domain that owns the subject.** The path answers whose document it is and how far to trust it. Chosen.

## Decision

### 1. Places and kinds

1. A document about one domain MUST be in `packages/<domain>/docs/`. A document about several domains MUST be in the root `docs/`. A domain is a capability that users know by name. A technical package has no documents of its own. A tooling folder MAY have a `docs/` with the documents about itself.
2. In both places, the folder MUST name the kind of document:
   - `product/`: what it does, for whom, why and how to use it.
   - `decision-records/`: why it was decided.
   - `reports/`: what was measured or tried, with a date.
   - `references/`: texts from outside. The body stays unchanged, below the fields that HDOC-002 document-types-and-fields demands.
3. The root `docs/` MAY also hold `vision/`, which agents always read, and `agents/`, which tools and skills read by a fixed path. A folder with another name MUST fail.
4. A text that answers questions of two kinds MUST be cut into one document for each kind.
5. `project.documentFolders` in the root `hancrafted.config.yaml` names the docs folders, each with a trailing slash; `*` stands for one folder name. Without this key, `hancrafted markdown check` requires no document folders.

### 2. First document (📜 Rule: `doc-folder-first-document`)

1. A kind folder MUST appear together with its first document. An `index.md` alone is not a document.

### 3. No folder without governance (📜 Rule: `doc-folder-configured`)

1. For each folder with documents under `project.documentFolders`, use the config resolved for that folder. The `folders` of a `markdown.frontmatter` rule MUST cover the folder. For a kind folder and each folder below it, `markdown.indexes` MUST cover it too. `vision/` and `agents/` need no entry there. One pattern MAY govern many folders.
2. For a kind folder and each folder below it, `markdown.indexes` MUST also cover every folder above it, up to `docs/`, because each of them leads to the next one. A rule in `markdown.frontmatter` MUST cover the `index.md` of each.
3. A folder with documents that no rule selects MUST fail.
4. An entry of `project.documentFolders` MUST cover each docs folder that the config names: a path with `docs/` or a kind folder in it. Otherwise the check MUST fail and name the folder and the key. Without the key, nothing is demanded.

## Do's and Don'ts

### Do's

1. **DO** choose the folder by the question that the document answers. (Decision 1)
2. **DO** create a kind folder in the change that adds its first document. (Decision 2, 📜 Rule: `doc-folder-first-document`)
3. **DO** check that a pattern in `markdown.frontmatter`, in `markdown.indexes` and in `project.documentFolders` covers a new folder, and add an entry in the same change where none does. (Decision 3, 📜 Rule: `doc-folder-configured`)
4. **DO** run `hancrafted markdown index` after you add, move or describe a document. (Decision 3)

### Don'ts

1. **DON'T** put a measurement in `product/` or today's behaviour in `reports/`. (Decision 1)
2. **DON'T** prepare empty kind folders for later. (Decision 2)
3. **DON'T** create a docs folder for a technical package. (Decision 1)
4. **DON'T** edit the body of a text in `references/`. (Decision 1)

## Consequences

**Positive:**

1. **Trust from the path:** an agent knows whether a text describes today before it opens it.
2. **Short lists:** a domain's index lists only the documents of that domain.
3. **No silent gap:** in a docs folder that `project.documentFolders` names, a folder that no rule selects fails the gate.

**Negative:**

1. **Three patterns to keep:** the index rule, the rule of each kind and `markdown.indexes`.
2. **More files:** one text about one subject can become two documents.

**Risks:**

1. **Neither `project.documentFolders` nor another key of the config names a new domain.** Its documents pass every check, and the agent guide has no line for it. **Mitigation:** a pattern such as `packages/*/docs/` covers a new domain, and review asks for its line in the agent guide.
2. **A document lands outside the known folders.** It passes every check and appears in no index. **Mitigation:** the agent guide tells writers to query the path first, and the query answers that no rule governs it.

## Compliance and Enforcement

**Not built yet:** §2 and §3 inside `hancrafted markdown check`, the folder `references/`, and the keys of `markdown` in `hancrafted.config.yaml`. The Story `document-folders` builds the check and the folder, `one-config` the keys, `path-patterns` the patterns and `nested-config` the config of a single folder. Until then, the archgate rules `doc-folder-first-document` and `doc-folder-configured` check the folders that `project.documentFolders` in `hancrafted.config.yaml` lists, or only `docs/` without that key. `markdown-harness.config.yaml` names each folder by its path, in `frontmatter:` and `indexes:`, and a `docs/` folder that it does not name at all passes.

1. **Markdown check** (`hancrafted markdown check`): the first document (§2) and the folders without governance (§3), for each folder that `project.documentFolders` names.
2. **Markdown check:** a stale index fails. A missing index fails at an exact path. A pattern skips a folder without its index file.
3. **Review:** the kind of a document fits its text.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-002 Document Types and Fields](./HDOC-002-document-types-and-fields.md)
- [HDOC-003 Decision Records](./HDOC-003-decision-records.md)
- [HADR-004 ADR Rules Files](./HADR-004-adr-rules-files.md) — why this check is no archgate rule.
- [Diátaxis](https://diataxis.fr/) — the case for one kind of question in each document.
