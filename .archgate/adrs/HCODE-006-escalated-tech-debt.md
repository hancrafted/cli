---
type: adr
id: HCODE-006
title: 'Escalated Tech Debt'
domain: harness-code
rules: true
files: ['harness.config.json', '.audit/hancrafted-monorepo.todo.md', '.audit/hancrafted-monorepo.debt.md']
paths: ['harness.config.json', '.audit/**']
description: 'A shortcut is escalated before it is built and recorded in a repo file that names the unit removing it; an adrExemptions glob is such a shortcut, and the unit it names must still be open in the audit todo; a debt record names an open unit the same way.'
---

# Escalated Tech Debt

## Context

A shortcut taken silently is debt nobody priced; one taken openly is a decision. Agents under a deadline reach for the shortcut first and report it never, so the record has to be part of the work. Prohibition fails the other way: an agent forbidden to cut corners cuts them out of sight. The compliant path is escalation, and only the unescalated shortcut violates.

An `adrExemptions` glob in `harness.config.json` is the shortcut a rule can see: it switches one ADR off for named files. Nothing ends it unless it names the work that removes it, so it stays after that work has landed or was never scheduled.

Options:

1. **Forbid every shortcut.** The shortcut still happens and nobody records it.
2. **Name the removing unit in prose.** A reviewer can read it; no check can, so a stale unit passes.
3. **Escalate, record, and key each exemption to an open unit.** A rule reads the key and the audit todo. Chosen.

## Decision

### 1. Escalate before building

1. A change that trades architecture or agent legibility for delivery MUST stop and escalate first: name the trade-off, state the cost (what gets harder later, how to undo it), and get the operator to accept it.
2. Acceptance is the operator's decision; an agent MUST NOT accept for them.
3. After acceptance the shortcut MUST be fenced to the smallest scope that holds it.
4. A change that trades neither architecture nor agent legibility MUST proceed without asking.

### 2. Record the shortcut

1. An accepted shortcut MUST have a record in a repo file: its cost, how to undo it, and the unit that removes it. A `debt:` pointer (HCODE-004) at the fence names that file.
2. A record without a removing unit MUST NOT stand; a shortcut with no end is a design decision and goes in an ADR.

### 3. Exemptions name an open unit (📜 Rule: `exemption-names-removing-unit`)

1. Every ADR id in `adrExemptions` that lists a glob MUST have an entry in `adrExemptionUnits` in `harness.config.json`: one unit id, such as `U3f`.
2. The unit MUST be open in `.audit/hancrafted-monorepo.todo.md`: a line that starts with `- [ ]` and then the unit id. A unit that is absent from the todo, or ticked, means the exemption has no end or outlived it.
3. An `adrExemptionUnits` entry for an ADR that lists no glob MUST NOT stay.

### 4. Debt records name an open unit (📜 Rule: `debt-record-names-open-unit`)

1. Every record in `.audit/hancrafted-monorepo.debt.md` MUST have a `- Removing unit:` line that names at least one unit id, and every unit it names MUST be open in the audit todo.
2. The line MUST start with its unit ids, joined by `,` or `and`; the first word that is not a unit id ends the list, so prose after it may name any unit.
3. A record whose unit is ticked MUST be removed with its fence, or its unit reopened; a record outlives its fence otherwise.

## Do's and Don'ts

### Do's

1. **DO** stop and name the cost before a change that trades architecture or agent legibility. (Decision 1)
2. **DO** proceed without asking when a change trades neither. (Decision 1)
3. **DO** fence the shortcut and write its record in the same change. (Decision 2)
4. **DO** add the unit id to `adrExemptionUnits` in the change that adds an `adrExemptions` glob. (Decision 3, 📜 Rule: `exemption-names-removing-unit`)
5. **DO** delete the `adrExemptionUnits` entry in the change that removes the last glob of its ADR. (Decision 3)
6. **DO** remove a debt record in the change that removes its fence. (Decision 4, 📜 Rule: `debt-record-names-open-unit`)

### Don'ts

1. **DON'T** accept a shortcut on the operator's behalf and call it temporary. (Decision 1)
2. **DON'T** keep a record with no removing unit. (Decision 2)
3. **DON'T** tick a unit while an exemption still names it. (Decision 3)
4. **DON'T** tick a unit while a debt record still names it. (Decision 4)

## Consequences

**Positive:**

1. **Priced debt:** every accepted shortcut has a record that states its cost and its end.
2. **Compliant escape hatch:** an honest shortcut passes; only a hidden one fails.
3. **Exemptions end:** a unit that finishes with its exemption in place turns the gate red.

**Negative:**

1. **Escalation costs a pause:** a deadline change waits for the operator's answer.
2. **Acceptance is unchecked:** the rule sees the unit key, not whether anyone accepted the shortcut; review carries that.
3. **The audit todo is read as data:** ticking a unit is an act the gate now sees.

**Risks:**

1. **A todo line is reworded so the unit id no longer leads.** **Mitigation:** the rule reports the exemption as unit-less until the line is fixed.

## Compliance and Enforcement

1. **Rule** `exemption-names-removing-unit` (archgate, error): `adrExemptions` and `adrExemptionUnits` in `harness.config.json` against the unit lines of the audit todo.
2. **Rule** `debt-record-names-open-unit` (archgate, error): the removing-unit line of each record in the debt file against the unit lines of the audit todo.
3. **Review:** acceptance of each shortcut (§1) and the content of each record (§2).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HCODE-004 Pointer Markers](./HCODE-004-pointer-markers.md) — the `debt:` pointer.
- [HCODE-003 Comments](./HCODE-003-comments.md) — why a `TODO` comment is not a record.
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [Technical debt, Martin Fowler](https://martinfowler.com/bliki/TechnicalDebt.html) — debt as a deliberate, priced choice.
