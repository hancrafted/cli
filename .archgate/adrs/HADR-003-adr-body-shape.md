---
type: adr
id: HADR-003
title: 'ADR Body Shape'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.md', '.archgate/adrs/*.rules.ts']
paths: ['.archgate/adrs/**']
description: "The body every ADR carries: six canonical sections in one order, Decision anchors with a number and a title, and numbered Do's and Don'ts blocks."
---

# ADR Body Shape

## Context

An agent finds a constraint faster when every ADR has the same sections in the same order. A pointer such as `HADR-003 §2` resolves only when Decision anchors are numbered. HADR-006 builds on these numbered anchors to tie each rule marker to its rule.

## Decision

### 1. Six sections (📜 Rule: `adr-required-sections`)

1. Every ADR MUST carry the H2 headings `## Context`, `## Decision`, `## Do's and Don'ts`, `## Consequences`, `## Compliance and Enforcement` and `## References`, in this order, once each.

### 2. Numbered Decision (📜 Rule: `adr-numbered-decision`)

1. Decision anchors MUST read `### N.` in sequence from 1, and each anchor MUST hold an ordered list that starts at 1. The anchor MUST carry a title. A table or a list below an item is allowed.

### 3. Numbered Do's and Don'ts (📜 Rule: `adr-numbered-dos-donts`)

1. The section MUST hold one `### Do's` heading and then one `### Don'ts` heading.
2. Each block MUST be an ordered list from 1, each item with a bold `**DO**` or `**DON'T**` prefix.

## Do's and Don'ts

### Do's

1. **DO** write all six sections, in order, once each. (Decision 1, 📜 Rule: `adr-required-sections`)
2. **DO** number Decision anchors `### 1.`, `### 2.`, each with a title and an ordered list. (Decision 2, 📜 Rule: `adr-numbered-decision`)
3. **DO** put `### Do's` before `### Don'ts`, each list starting at 1. (Decision 3, 📜 Rule: `adr-numbered-dos-donts`)

### Don'ts

1. **DON'T** use unordered bullets as the items of a Decision anchor; put them below an item. (Decision 2)
2. **DON'T** let the Don'ts list continue the numbers of the Do's list. (Decision 3)

## Consequences

**Positive:**

1. **Same shape everywhere:** an agent reads any ADR the same way.
2. **Stable pointers:** `<ID> §N` resolves to one anchor.

**Negative:**

1. **Ceremony:** a small decision still carries six sections.

**Risks:**

1. **Empty sections pass.** The rule checks the headings, not the quality of the text. **Mitigation:** review reads each section.

## Compliance and Enforcement

**Not built yet:** the checks for the order of the sections, for a section that appears twice and for an anchor without a title. The Story `lint-plugin` builds them. Until then, `adr-required-sections` checks only that each section is present, and review checks the rest.

1. **Rules** (archgate, error): `adr-required-sections`, `adr-numbered-decision`, `adr-numbered-dos-donts`.
2. **Review:** section quality.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-002 ADR Layout and Frontmatter](./HADR-002-adr-layout-and-frontmatter.md)
- [HADR-004 ADR Rules Files](./HADR-004-adr-rules-files.md)
- [HADR-006 ADR Rule Markers](./HADR-006-adr-rule-markers.md) — the rule markers that point at these anchors.
- [HCODE-004 Pointer Markers](./HCODE-004-pointer-markers.md)
