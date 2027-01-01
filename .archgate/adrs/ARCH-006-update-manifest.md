---
type: adr
id: ARCH-006
title: 'The Update Manifest'
domain: architecture
rules: true
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/**']
description: 'hancrafted update reads one committed record of hashes, .hancrafted/manifest.json: its fields, its key kinds, and what it may record.'
---

# The Update Manifest

Status: accepted.

## Context

`hancrafted update` brings a project that `init` made up to the current binary. The binary ships only its own templates, so it cannot tell an older template from a user edit by looking at a file. It needs a record of what the tool last wrote.

Options for the record:

1. **Render the older version at update time.** The binary embeds one template set, and a version cannot name one.
2. **A table of every shipped digest in the binary.** Templates depend on answers and facts, so the table is combinatorial.
3. **Git history as the only record.** After the first update, update's own output would read as an edit.
4. **A committed manifest of hashes.** Chosen.

What update does with a recorded digest is ARCH-008. This ADR fixes only the record.

## Decision

### 1. The record (📜 Rule: `manifest-schema-matches-adr`)

1. `.hancrafted/manifest.json` MUST be committed, owned by the tool, and hold hashes only, never content.
2. The schema number is `1`.
3. The top-level fields MUST be exactly: `schema`, `writer`, `parts`, `labels`. `writer` is the version of the binary that last wrote the file; `labels` is optional.
4. A part record's fields MUST be exactly: `policy`, `digest`, `comment`. `comment` (`html` or `hash`) is optional and only on a block.
5. The recorded policies MUST be exactly: `tool`, `seed`, `union`, `kept`. A `kept` record carries no digest.
6. The part key kinds MUST be exactly: `file`, `block`, `json`, `jsonItem`, `line`, `link`, `skill`. A key is `<kind>:<path><selector>` with `%`, `#` and `=` percent-escaped.
7. A digest is `sha256:` and 64 lowercase hex characters of the part's canonical text, with CRLF folded to LF.
8. The file MUST be byte-stable: keys sorted by code unit, two-space indent, one final newline, no timestamp.

### 2. What it records

1. A digest MUST be of text the tool wrote, or of current text equal to the shipped text. A conflict, a left seed and an offer keep the old record, so a user edit never reads as the tool's. A `tool` or `seed` part that was planned and then skipped MUST NOT be recorded. A union part is the exception: any update MUST record a present union part that has no record by the digest of its shipped text, as init does. That digest marks presence, not the text on disk, and ARCH-008 reads only whether a union record exists, so a later removal reads as kept removed.
2. `labels` is the digest of the shipped tracker labels once `gh` created them, and `{ "pending": <digest> }` until then.
3. Installed skill folders are not recorded; ARCH-010 judges them against `skills-lock.json`.
4. A part handed to `adr sync` (ARCH-008 §2.2) is not recorded.
5. A manifest with an unknown schema MUST be refused, with nothing written. The answer MUST name a fresh setup, and MUST ask to set aside only `.hancrafted/manifest.json`. The run records beside it stay.

## Do's and Don'ts

### Do's

1. **DO** change a list in §1 and the parser in `manifest.pure.ts` in one commit. (Decision 1, 📜 Rule: `manifest-schema-matches-adr`)
2. **DO** record a digest only for text the tool wrote or text equal to the shipped text, or a union part's presence marker. (Decision 2)
3. **DO** keep the manifest byte-stable, so a second run writes nothing. (Decision 1)

### Don'ts

1. **DON'T** put content, a timestamp or an absolute path in the manifest. (Decision 1)
2. **DON'T** record the digest of a refused conflict or of a seed the user changed. (Decision 2)
3. **DON'T** record a skill folder's tree. (Decision 2)
4. **DON'T** record a `tool` or `seed` part that was planned and then skipped. (Decision 2)

## Consequences

**Positive:**

1. **Small and reviewable:** the record is hashes, so a diff of it shows what changed hands, not content.
2. **A second run writes nothing:** byte-stable output means an unchanged repo gives an unchanged file.

**Negative:**

1. **One more committed file:** every adopter carries it.
2. **Labels need a second state:** a repo with no GitHub remote keeps `pending` forever.

**Risks:**

1. **The ADR and the parser drift.** **Mitigation:** the rule compares each list in §1 with the parser, and the part key kinds with both the parser's key pattern and the `Locator` type.

## Compliance and Enforcement

**Not built yet:** a manifest without the parts that were skipped. The Story `setup-owns-what-it-wrote` builds it. Until then, `init` records a file of the project that it left alone as if it had written it.

**Not built yet:** the answer of §2.5. The Story `no-old-releases` builds it. Until then, an unknown schema is refused without a way out, and ARCH-007 update-manifest-compatibility-promise and ARCH-011 update-on-older-repos still hold.

1. **Rule** `manifest-schema-matches-adr` (archgate, error): the schema number, the top-level fields, the part record fields, the recorded policies and the key kinds, against `manifest.pure.ts`, `manifest.types.ts` and `part.types.ts`.
2. **Tests:** `manifest.test.ts`, `record.test.ts`, `init-records.test.ts`.
3. **Review:** §2. The rule reads names only; what a record means is held by the tests, not the rule.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-008 Update Ownership Policies and the Decision Table](./ARCH-008-update-ownership-policies-and-decision-table.md)
- [ARCH-010 Update Installed State](./ARCH-010-update-installed-state.md)
- [ARCH-023 Run Records](./ARCH-023-run-records.md)
- [Architecture sketch §1 and §2](../../docs/reports/architecture-sketch.md)
