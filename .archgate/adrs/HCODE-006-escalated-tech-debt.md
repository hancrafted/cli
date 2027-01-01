---
type: adr
id: HCODE-006
title: 'Escalated Tech Debt'
domain: harness-code
rules: true
files: ['.oxlintrc.json', 'harness.config.json', '.audit/hancrafted-monorepo.todo.md', '.audit/hancrafted-monorepo.debt.md']
paths: ['.oxlintrc.json', 'harness.config.json', '.audit/**']
description: 'A shortcut is escalated before it is built and recorded in a repo file that names the unit removing it; an override that switches a rule of the oxlint plugin off is such a shortcut, and it carries its reason and a link to an open ticket.'
---

# Escalated Tech Debt

## Context

A shortcut taken silently is debt nobody priced; one taken openly is a decision. Agents under a deadline reach for the shortcut first and report it never, so the record has to be part of the work. Prohibition fails the other way: an agent forbidden to cut corners cuts them out of sight. The compliant path is escalation, and only the unescalated shortcut violates.

An override in `.oxlintrc.json` is the shortcut that everybody can see: it switches one rule off for named files. Nothing ends it unless it names the work that removes it, so it stays after that work has landed or was never scheduled.

Options:

1. **Forbid every shortcut.** The shortcut still happens and nobody records it.
2. **Keep a list of exemptions in a file of its own.** The list and the override drift apart.
3. **Escalate, record, and link each override to the ticket that removes it.** The reason and the link stand where the rule is switched off. Chosen.

## Decision

### 1. Escalate before building

1. A change that trades architecture or agent legibility for delivery MUST stop and escalate first: name the trade-off, state the cost (what gets harder later, how to undo it), and get the operator to accept it.
2. Acceptance is the operator's decision; an agent MUST NOT accept for them.
3. After acceptance the shortcut MUST be fenced to the smallest scope that holds it.
4. A change that trades neither architecture nor agent legibility MUST proceed without asking.

### 2. Record the shortcut

1. An accepted shortcut MUST have a record in a repo file: its cost, how to undo it, and the unit that removes it. A `debt:` pointer (HCODE-004) at the fence names that file.
2. A record without a removing unit MUST NOT stand; a shortcut with no end is a design decision and goes in an ADR.

### 3. Overrides name their ticket (📜 Rule: `exemption-names-removing-unit`)

1. An override in `.oxlintrc.json` that switches a rule of the plugin off for some files MUST carry its reason and a link to the ticket that removes it.

### 4. The ticket is open (📜 Rule: `debt-record-names-open-unit`)

1. Review checks that the ticket is open.

## Do's and Don'ts

### Do's

1. **DO** stop and name the cost before a change that trades architecture or agent legibility. (Decision 1)
2. **DO** proceed without asking when a change trades neither. (Decision 1)
3. **DO** fence the shortcut and write its record in the same change. (Decision 2)
4. **DO** write the reason and the link to the ticket in the change that adds an override. (Decision 3, 📜 Rule: `exemption-names-removing-unit`)
5. **DO** delete the override in the change that removes its cause. (Decision 3)
6. **DO** open the linked ticket in review and check that it is still open. (Decision 4, 📜 Rule: `debt-record-names-open-unit`)

### Don'ts

1. **DON'T** accept a shortcut on the operator's behalf and call it temporary. (Decision 1)
2. **DON'T** keep a record with no removing unit. (Decision 2)
3. **DON'T** add an override without a reason or a ticket. (Decision 3)
4. **DON'T** close a ticket while an override still links it. (Decision 4)

## Consequences

**Positive:**

1. **Priced debt:** every accepted shortcut has a record that states its cost and its end.
2. **Compliant escape hatch:** an honest shortcut passes; only a hidden one fails.
3. **Overrides end:** each one names the ticket that removes it.

**Negative:**

1. **Escalation costs a pause:** a deadline change waits for the operator's answer.
2. **Acceptance is unchecked:** no check sees whether anyone accepted the shortcut; review carries that.
3. **An open ticket is a review duty:** the gate does not read the tracker.

**Risks:**

1. **A ticket is closed and its override stays.** **Mitigation:** review checks the ticket of each override (§4).

## Compliance and Enforcement

**Not built yet:** the plugin for oxlint and the check of its overrides. The Story `lint-plugin` builds them, and it moves the rule of this ADR to an ADR of the domain `ARCH`. The rest of this ADR then ships in a pack. Until then, the two archgate rules of today stay: `exemption-names-removing-unit` checks that each ADR in `adrExemptions` of `harness.config.json` names an open unit in `adrExemptionUnits`, and `debt-record-names-open-unit` checks that each debt record in `.audit/` names an open unit.

1. **Rule** (archgate, error): the reason and the link of each override in `.oxlintrc.json` (§3).
2. **Review:** acceptance of each shortcut (§1), the content of each record (§2) and the open ticket of each override (§4).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HCODE-004 Pointer Markers](./HCODE-004-pointer-markers.md) — the `debt:` pointer.
- [HCODE-003 Comments](./HCODE-003-comments.md) — why a `TODO` comment is not a record.
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [Technical debt, Martin Fowler](https://martinfowler.com/bliki/TechnicalDebt.html) — debt as a deliberate, priced choice.
