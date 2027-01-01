---
type: adr
id: HDOC-004
title: 'Glossaries'
domain: harness-doc
rules: false
files: ['GLOSSARY*.md', 'packages/*/GLOSSARY.md', 'tooling/*/GLOSSARY.md', 'skills/*/GLOSSARY.md']
paths: ['GLOSSARY*.md', 'packages/*/GLOSSARY.md', 'tooling/*/GLOSSARY.md', 'skills/*/GLOSSARY.md']
description: 'One glossary for the shared words and one for each domain, linked from one map, with only terms that the Maintainer accepted.'
---

# Glossaries

## Context

An agent that does not know the word for a thing invents one. The next agent invents another, and a search for one of them misses the other. A domain can also use a word in its own sense, so one list for the whole repository would mix the senses.

Options:

1. **One glossary for everything.** One place to look, but each agent loads the words of every domain.
2. **Definitions where a word is first used.** Close to the text, but nobody finds them and two of them can disagree.
3. **A glossary for each domain, one for the shared words, and a map to all of them.** Chosen.

## Decision

### 1. Where terms are defined

1. The root `GLOSSARY.md` holds the words that all domains share, and each domain has one `GLOSSARY.md` in its own folder, also when it has no entry yet. A tooling folder MAY have a glossary of its own, and the map MUST link it then.
2. The root `GLOSSARY-MAP.md` MUST link each of them. A skill that ships words of its own has a `GLOSSARY.md` in its folder, and the map MUST link it too.
3. An entry is the term, one or two sentences on what it is, and the words to avoid.
4. A glossary MUST hold only terms that the Maintainer accepted. IA-07 in the Information Architecture Vision says when a term is proposed and approved, and it overrules any skill that says otherwise.

## Do's and Don'ts

### Do's

1. **DO** give a new domain its `GLOSSARY.md` and its line in the map in the change that adds the domain. (Decision 1)
2. **DO** add the line in the map in the change that gives a tooling folder its glossary. (Decision 1)

### Don'ts

1. **DON'T** write a term into a glossary that the Maintainer has not accepted. (Decision 1)

## Consequences

**Positive:**

1. **Short lists:** an agent loads only the words of its own domain and the shared ones.
2. **No invented words:** a term in a glossary is one that a person chose.

**Negative:**

1. **A term can wait:** the work uses plain words until the term is accepted.

**Risks:**

1. **Two glossaries define the same word.** **Mitigation:** review compares a new term with the root glossary and the map.

## Compliance and Enforcement

**Not built yet:** a config resolved for each glossary. The Story `nested-config` builds it. Until then, the root config governs every glossary.

1. **Markdown check** with the config resolved for each glossary: the fields in HDOC-002 document-types-and-fields.
2. **A map check of the project,** where it has one: each domain has a glossary, and the map links it.
3. **Review:** the glossary and the map line of a new domain where no check looks at them, the shape of an entry, and that each new term was accepted.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-001 Document Folders](./HDOC-001-document-folders.md)
- [HDOC-002 Document Types and Fields](./HDOC-002-document-types-and-fields.md)
