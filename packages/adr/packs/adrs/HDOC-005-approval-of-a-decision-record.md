---
type: adr
id: HDOC-005
title: 'Approval of a Decision Record'
domain: harness-doc
rules: false
files: ['**/decision-records/**']
paths: ['**/decision-records/**']
description: 'How the verified list of a decision record shows that a person approved it, who may add an entry, and when it must go.'
---

# Approval of a Decision Record

## Context

Agents write most decision records. A reader cannot see from the text whether a person ever agreed with it, and the discussion that would show it is in a ticket that nobody opens.

Options:

1. **Only the merge counts.** Nothing to maintain, but a merge covers many files and does not say which decision was read.
2. **A `status` for approved records.** One field, but it would mix "in force" with "seen by a person".
3. **An optional list of the people who approved the record.** Chosen.

## Decision

### 1. The `verified` list

1. `status: accepted` says that a decision is in force. A decision record MAY also have a `verified` list, which says that a person approved it: one entry for each person, with `by: human:<id>` and the time of the approval in `at`. The `<id>` has lowercase letters, digits and hyphens.
2. An agent MUST NOT add an entry that the person did not give, and MUST take the time from the approval itself. A new approval by the same person MUST replace the old entry.
3. Whoever changes the decision MUST remove `verified` in the same change. The correction of a typing error does not change the decision.
4. An entry MUST NOT name a commit. The commit that adds the entry holds the approved text, and a squash, a rebase or a rewritten history would break the hash.

## Do's and Don'ts

### Do's

1. **DO** read a record without `verified` as in force, but not yet approved by a person. (Decision 1)

### Don'ts

1. **DON'T** keep `verified` when you change what was decided. (Decision 1)

## Consequences

**Positive:**

1. **Approval is visible:** a record shows whether a person approved it, without a search through tickets.

**Negative:**

1. **An approval is a claim:** agents and people can commit under one identity, so the merge on the code host is the stronger evidence.

**Risks:**

1. **A changed decision keeps its old approval.** **Mitigation:** review compares each changed record with its `verified` list. No check finds this; a hash of the approved text would be the next step.

## Compliance and Enforcement

1. **Markdown check** on the root config: the person and time of each `verified` entry. This ADR has no rules file, because a rule here would repeat that check.
2. **Review:** no `verified` entry that outlived a change, only one entry for each person, and none that names a commit.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-003 Decision Records](./HDOC-003-decision-records.md)
- [Open Knowledge Format](https://github.com/GoogleCloudPlatform/open-knowledge-format), section 5.2 — `verified`; section 1 departs from it: only people count, one entry is still a list, and a change removes the entry.
