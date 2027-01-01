---
type: adr
id: HDOC-002
title: 'Document Types and Fields'
domain: harness-doc
rules: false
files: ['**/docs/**', 'GLOSSARY*.md', 'packages/*/GLOSSARY.md', 'tooling/*/GLOSSARY.md', 'skills/*/GLOSSARY.md', 'markdown-harness.config.yaml', 'hancrafted.config.yaml']
paths: ['**/docs/index.md', '**/docs/product/**/*.md', '**/docs/decision-records/**/*.md', '**/docs/reports/**/*.md', '**/docs/references/**/*.md', 'GLOSSARY*.md', 'packages/*/GLOSSARY.md', 'tooling/*/GLOSSARY.md', 'skills/*/GLOSSARY.md', 'markdown-harness.config.yaml', 'hancrafted.config.yaml']
description: 'The document types and the frontmatter that each one requires: title, description and type everywhere, a date on a report, a status on a decision record.'
---

# Document Types and Fields

## Context

An index can only repeat what a document says about itself. Without a description, an agent sees a file name and has to open the file to learn whether it helps. An index that people write by hand has better text at first, and drifts from the documents later.

Options:

1. **Descriptions in the index only.** They drift, because the person who edits a document does not see them.
2. **Free frontmatter.** Each writer picks other keys, so no index can rely on one.
3. **A few required fields in the document, copied into the index.** One source, checked before each commit. Chosen.

## Decision

### 1. Fields of every document

1. Every document in a knowledge folder, glossaries and their map included, MUST have a `title`, a `description` and a `type`, and so MUST every `index.md`.
2. `description` MUST let an agent decide whether to open the document. It names the question that the document answers, or when to read it.

### 2. Types

1. `type` MUST be one of these values, in the folder that belongs to it:

   | Type | Folder | Further fields |
   | --- | --- | --- |
   | `index` | the `index.md` of a folder | none |
   | `product` | `product/` | none |
   | `product-decision`, `technical-decision` | `decision-records/` | `status` |
   | `report` | `reports/` | `date` |
   | `reference` | `references/` | none |
   | `glossary` | the root, a domain's folder or a tooling folder, as `GLOSSARY.md` or `GLOSSARY-MAP.md`, or a skill's folder, as `GLOSSARY.md` | none |
   | `vision` | `docs/vision/` | `verified` and `stale_after`, both optional |

2. `date` MUST be the day of the last measurement or trial, as `YYYY-MM-DD`.
3. HDOC-003 names the values of `status`.

### 3. Where the fields are enforced

1. The `markdown.frontmatter` rules resolved for each document MUST state these fields. Each rule and each field that a writer fills in MUST carry an `intent` that says what to write there.
2. An `index.md` MUST carry its title and description by hand, and MUST leave its list to `hancrafted markdown index`.

## Do's and Don'ts

### Do's

1. **DO** run `hancrafted markdown query <path>` before you write a document. It answers for a path that does not exist yet. (Decision 3)
2. **DO** write the description for a reader who has not opened the document. (Decision 1)
3. **DO** set `date` to the day of the measurement, not the day of the text. (Decision 2)

### Don'ts

1. **DON'T** repeat the title as the description. (Decision 1)
2. **DON'T** add a type for a single document. (Decision 2)
3. **DON'T** edit the list between the markers of an `index.md`. (Decision 3)

## Consequences

**Positive:**

1. **One source:** the index and the document cannot disagree.
2. **Fields before the file:** a query answers what a new document needs.

**Negative:**

1. **Two places name the types:** this ADR for the reason, `hancrafted.config.yaml` for the check.

**Risks:**

1. **A description says nothing.** The check sees only that it exists. **Mitigation:** review reads the index, where weak descriptions stand side by side.

## Compliance and Enforcement

**Not built yet:** the type `reference` and the rules in `markdown.frontmatter`. The Story `document-folders` builds the first and the Story `one-config` the second. The Story `nested-config` resolves the config for each document. Until then, the `frontmatter:` rules of the root `markdown-harness.config.yaml` state the fields, and no folder has the type `reference`.

1. **Markdown check** with the config resolved for each document: fields, types, the date format and stale lists. This ADR has no rules file, because a rule here would repeat that check.
2. **HDOC-001** fails a folder that the config leaves out.
3. **Review:** the quality of titles and descriptions.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-001 Document Folders](./HDOC-001-document-folders.md)
- [HDOC-003 Decision Records](./HDOC-003-decision-records.md)
- [HDOC-004 Glossaries](./HDOC-004-glossaries.md)
- [Open Knowledge Format](https://github.com/GoogleCloudPlatform/open-knowledge-format) — the source of `type`, `title` and `description`. It allows no frontmatter in an index below the root; section 3 departs from it on purpose, so that a folder describes itself.
