---
type: adr
id: HDOC-003
title: 'Decision Records'
domain: harness-doc
rules: false
files: ['**/decision-records/**', '.archgate/adrs/*.md']
paths: ['**/decision-records/**', '.archgate/adrs/*.md']
description: 'When a decision is an ADR and when it is a decision record, and why only decisions that hold today are kept.'
---

# Decision Records

## Context

An ADR loads each time an agent touches a file that it governs. A decision that no rule can check, and that no other project needs, costs that context and gives little back. In the ADR folder it also hides the decisions that are enforced.

A replaced decision is worse than a missing one. An agent that finds it by search follows it, because the text still reads like a rule.

Options:

1. **Every decision is an ADR.** One place, but the enforced decisions get lost among the others.
2. **Keep replaced decisions with a status.** The history is at hand, but each reader has to check the status first.
3. **ADRs for what is enforced or ships, decision records for the rest, and only decisions that hold today.** Chosen.

## Decision

### 1. ADR or decision record

1. A decision MUST be an ADR when a rule can enforce it or when it is meant to ship to other projects.
2. Any other decision MUST be a decision record in the `decision-records/` folder of its domain.
3. A decision record MUST have the type `product-decision` when it decides what users get, and `technical-decision` when it decides how that is built.

### 2. Only what holds today

1. When a decision changes, its record MUST change with it. When it no longer holds, the record MUST be deleted. The version history keeps the old text.
2. The `status` of a decision record MUST be `accepted`. There MUST NOT be a value for a replaced, rejected or obsolete decision.
3. A record MUST name the options that were rejected and why, so that nobody proposes them again.

## Do's and Don'ts

### Do's

1. **DO** ask first whether a rule could fail on a breach. If it could, write an ADR and its rule. (Decision 1)
2. **DO** edit the record in the change that reverses its decision. (Decision 2)
3. **DO** search the version history for the reason behind an old state. (Decision 2)

### Don'ts

1. **DON'T** write an ADR for a decision that only a reviewer can judge and that stays in this project. (Decision 1)
2. **DON'T** mark a record as superseded and keep it. (Decision 2)
3. **DON'T** keep a proposal as a decision record; discuss it where the work is tracked. (Decision 2)

## Consequences

**Positive:**

1. **Safe to follow:** every decision that an agent finds holds today.
2. **Few ADRs:** each one is enforced or ships.

**Negative:**

1. **History needs a tool:** an old decision is only in the version history.

**Risks:**

1. **A decision changes in code and its record stays.** **Mitigation:** the document is one step from the domain's index, and review compares the change with the records of that domain.
2. **A decision record becomes enforceable later.** **Mitigation:** move it to an ADR in the change that adds the rule, and delete the record.

## Compliance and Enforcement

1. **Markdown check** on the root config: the two types and the only `status` value. This ADR has no rules file, because a rule here would repeat that check.
2. **Review:** ADR or decision record, and no text about a decision that no longer holds.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-001 Document Folders](./HDOC-001-document-folders.md)
- [HDOC-002 Document Types and Fields](./HDOC-002-document-types-and-fields.md)
- [HADR-001 ADR Content](./HADR-001-adr-content.md)
- [Documenting Architecture Decisions](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) — keeps replaced decisions; section 2 departs from it on purpose.
