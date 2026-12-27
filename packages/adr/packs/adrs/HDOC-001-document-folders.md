---
type: adr
id: HDOC-001
title: 'Document Folders'
domain: harness-doc
rules: true
files: ['**/docs/**', 'markdown-harness.config.yaml', 'harness.config.json']
paths: ['**/docs/index.md', '**/docs/product/**/*.md', '**/docs/decision-records/**/*.md', '**/docs/reports/**/*.md', 'markdown-harness.config.yaml']
description: 'The path of a document says what kind it is: product, decision-records or reports, in the root docs/ or in the docs/ of its domain. A folder starts with its first document and is named in the markdown config.'
---

# Document Folders

## Context

An agent sees the path of a document before its text. When documents that describe today's product sit beside old measurements and rejected designs, the path does not say which text to trust. The agent then reads all of them, or trusts the wrong one.

The markdown config names each folder and has no recursion. A document in a folder that the config does not name passes every check and appears in no index. Nobody notices, because nothing fails.

Options:

1. **Folders by topic.** Related texts sit together, but a topic folder mixes facts, choices and measurements.
2. **One folder, with the kind in the frontmatter.** An agent has to open a document to learn its kind.
3. **Folders by kind, inside the domain that owns the subject.** The path answers whose document it is and how far to trust it. Chosen.

## Decision

### 1. Places and kinds

1. A document about one domain MUST be in `packages/<domain>/docs/`. A document about several domains MUST be in the root `docs/`. A domain is a capability that users know by name. A technical package has no documents of its own.
2. In both places, the folder MUST name the kind of document:
   - `product/`: what it does, for whom, why and how to use it.
   - `decision-records/`: why it was decided.
   - `reports/`: what was measured or tried, with a date.
3. The root `docs/` MAY also hold `vision/`, which agents always read, and `agents/`, which tools and skills read by a fixed path.
4. A text that answers questions of two kinds MUST be cut into one document for each kind.
5. `docsFolders` in `harness.config.json` MUST list the docs folders, each with a trailing slash; `*` stands for one folder name. The rules of this ADR read the list, and read only `docs/` without it.

### 2. First document (📜 Rule: `doc-folder-first-document`)

1. A kind folder MUST appear together with its first document. An `index.md` alone is not a document.

### 3. No folder without governance (📜 Rule: `doc-folder-configured`)

1. Once the root `markdown-harness.config.yaml` names a `docs/` folder or any folder below it, it MUST name each folder there that holds a document of a kind, in the `folders:` of a `frontmatter:` rule and under `indexes:`.
2. `indexes:` MUST also name every folder above it, up to `docs/`, because each of them leads to the next one. A `frontmatter:` rule MUST cover the `index.md` of each.
3. A `docs/` folder that the config does not name at all is not adopted yet and passes, so that a project can move one domain at a time.
4. An entry of `docsFolders` MUST cover each docs folder that the config names: a path with `docs/` or a kind folder in it. Without that entry, the rules of this ADR do not read the folder.

## Do's and Don'ts

### Do's

1. **DO** choose the folder by the question that the document answers. (Decision 1)
2. **DO** create a kind folder in the change that adds its first document. (Decision 2, 📜 Rule: `doc-folder-first-document`)
3. **DO** add a new folder to `frontmatter:` and `indexes:` in the same change, and to `docsFolders` when no entry covers it. (Decision 3, 📜 Rule: `doc-folder-configured`)
4. **DO** run `hancrafted markdown index` after you add, move or describe a document. (Decision 3)

### Don'ts

1. **DON'T** put a measurement in `product/` or today's behaviour in `reports/`. (Decision 1)
2. **DON'T** prepare empty kind folders for later. (Decision 2)
3. **DON'T** create a docs folder for a technical package. (Decision 1)

## Consequences

**Positive:**

1. **Trust from the path:** an agent knows whether a text describes today before it opens it.
2. **Short lists:** a domain's index lists only the documents of that domain.
3. **No silent gap:** in an adopted `docs/`, a folder that the config misses fails the gate.

**Negative:**

1. **Three entries for each folder:** the index rule, the rule of its kind and `indexes:`.
2. **More files:** one text about one subject can become two documents.

**Risks:**

1. **A new domain is never adopted.** Its documents pass every check, and the agent guide has no line for it. **Mitigation:** the config says in its header how to add a domain, and review asks for it.
2. **A document lands outside the known folders.** It passes every check and appears in no index. **Mitigation:** the agent guide tells writers to query the path first, and the query answers that no rule governs it.

## Compliance and Enforcement

1. **Rules** (archgate, error): `doc-folder-first-document`, `doc-folder-configured`.
2. **Markdown check:** a folder under `indexes:` whose `index.md` is missing or stale.
3. **Review:** the kind of a document fits its text.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-002 Document Types and Fields](./HDOC-002-document-types-and-fields.md)
- [HDOC-003 Decision Records](./HDOC-003-decision-records.md)
- [Diátaxis](https://diataxis.fr/) — the case for one kind of question in each document.
