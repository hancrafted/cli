---
type: adr
id: HDOC-002
title: 'Document Types and Fields'
domain: harness-doc
rules: false
files: ['**/docs/**', 'GLOSSARY*.md', 'packages/*/GLOSSARY.md', 'markdown-harness.config.yaml']
paths: ['**/docs/index.md', '**/docs/product/**/*.md', '**/docs/decision-records/**/*.md', '**/docs/reports/**/*.md', 'GLOSSARY*.md', 'packages/*/GLOSSARY.md', 'markdown-harness.config.yaml']
description: 'The six document types and the frontmatter that each one requires: title, description and type everywhere, a date on a report, a status on a decision record.'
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
   | `glossary` | the root or a domain's folder, as `GLOSSARY.md` or `GLOSSARY-MAP.md` | none |

2. `date` MUST be the day of the last measurement or trial, as `YYYY-MM-DD`.
3. HDOC-003 names the values of `status`.

### 3. Glossaries

1. The root `GLOSSARY.md` holds the words that all domains share, and each domain has one `GLOSSARY.md` in its own folder, also when it has no entry yet.
2. The root `GLOSSARY-MAP.md` MUST link each of them.
3. An entry is the term, one or two sentences on what it is, and the words to avoid.
4. A glossary MUST hold only terms that the Maintainer accepted. IA-07 in the Information Architecture Vision says when a term is proposed and approved, and it overrules any skill that says otherwise.

### 4. Where the fields are enforced

1. The `frontmatter:` rules of the root `markdown-harness.config.yaml` MUST state these fields. Each rule and each field that a writer fills in MUST carry an `intent` that says what to write there.
2. An `index.md` MUST carry its title and description by hand, and MUST leave its list to `hancrafted markdown index`.

## Do's and Don'ts

### Do's

1. **DO** run `hancrafted markdown query <path>` before you write a document. It answers for a path that does not exist yet. (Decision 4)
2. **DO** write the description for a reader who has not opened the document. (Decision 1)
3. **DO** set `date` to the day of the measurement, not the day of the text. (Decision 2)
4. **DO** give a new domain its `GLOSSARY.md` and its line in the map in the change that adds the domain. (Decision 3)

### Don'ts

1. **DON'T** repeat the title as the description. (Decision 1)
2. **DON'T** add a type for a single document. (Decision 2)
3. **DON'T** edit the list between the markers of an `index.md`. (Decision 4)
4. **DON'T** write a term into a glossary that the Maintainer has not accepted. (Decision 3)

## Consequences

**Positive:**

1. **One source:** the index and the document cannot disagree.
2. **Fields before the file:** a query answers what a new document needs.

**Negative:**

1. **Two places name the types:** this ADR for the reason, the markdown config for the check.

**Risks:**

1. **A description says nothing.** The check sees only that it exists. **Mitigation:** review reads the index, where weak descriptions stand side by side.

## Compliance and Enforcement

1. **Markdown check** on the root config: fields, types, the date format and stale lists. This ADR has no rules file, because a rule here would repeat that check.
2. **HDOC-001** fails a folder that the config leaves out.
3. **Review:** the quality of titles and descriptions, and that each new glossary term was accepted.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-001 Document Folders](./HDOC-001-document-folders.md)
- [HDOC-003 Decision Records](./HDOC-003-decision-records.md)
- [Open Knowledge Format](https://github.com/GoogleCloudPlatform/open-knowledge-format) — the source of `type`, `title` and `description`. It allows no frontmatter in an index below the root; section 4 departs from it on purpose, so that a folder describes itself.
