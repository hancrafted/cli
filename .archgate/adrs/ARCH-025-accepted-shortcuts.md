---
type: adr
id: ARCH-025
title: 'Accepted Shortcuts'
domain: architecture
rules: true
files: ['.oxlintrc.json', 'harness.config.json', '.audit/hancrafted-monorepo.todo.md', '.audit/hancrafted-monorepo.debt.md']
paths: ['.oxlintrc.json', 'harness.config.json', '.audit/**']
description: 'How this repository checks HCODE-006: an override that switches a rule of the hancrafted plugin off names its reason and its ticket, and each exemption and debt record names an open unit.'
---

# Accepted Shortcuts

## Context

HCODE-006 escalated-tech-debt says what every project does with a shortcut: escalate it, record it and name the work that removes it. Where this repository keeps its shortcuts is its own matter: overrides in `.oxlintrc.json`, and the plan and the debt records in `.audit/`. A shipped rule reads no value of a project (HADR-001 adr-content), so the checks for these files belong to an ADR of this repository.

Options:

1. **Leave the checks to review.** An override without a ticket stays unseen.
2. **Keep the checks in HCODE-006.** They then ship to projects that have none of these files.
3. **An ADR of this repository checks its own files.** Chosen.

## Decision

### 1. Overrides name their ticket (📜 Rule: `override-names-its-ticket`)

1. An override in `.oxlintrc.json` that switches a rule of the hancrafted plugin off for some files MUST hold a comment with its reason and a link to the issue that removes it. Any severity other than an error counts as switched off.

### 2. Exemptions name an open unit (📜 Rule: `exemption-names-removing-unit`)

1. Each ADR in `adrExemptions` of `harness.config.json` MUST name, in `adrExemptionUnits`, a unit that is open in `.audit/hancrafted-monorepo.todo.md`.

### 3. Debt records name an open unit (📜 Rule: `debt-record-names-open-unit`)

1. Each record in `.audit/hancrafted-monorepo.debt.md` MUST name an open unit of the same plan.

## Do's and Don'ts

### Do's

1. **DO** write the reason and the link as a comment inside the override. (Decision 1, 📜 Rule: `override-names-its-ticket`)
2. **DO** name the unit in the change that adds an exemption. (Decision 2, 📜 Rule: `exemption-names-removing-unit`)
3. **DO** delete a debt record in the change that removes its shortcut. (Decision 3, 📜 Rule: `debt-record-names-open-unit`)

### Don'ts

1. **DON'T** lower a rule of the plugin to a warning to avoid the comment. (Decision 1)
2. **DON'T** tick a unit while an exemption or a record still names it. (Decision 2)

## Consequences

**Positive:**

1. **Overrides end:** each one names the issue that removes it.
2. **HCODE-006 stays general:** it holds no value of this repository.

**Negative:**

1. **The gate reads no tracker:** it cannot see that an issue is closed.

**Risks:**

1. **A ticket is closed and its override stays.** **Mitigation:** review opens the ticket of each override (HCODE-006 §4).

## Compliance and Enforcement

1. **Rules** (archgate, error): `override-names-its-ticket`, `exemption-names-removing-unit`, `debt-record-names-open-unit`.
2. **Review:** the reason is true and the ticket is open.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HCODE-006 Escalated Tech Debt](./HCODE-006-escalated-tech-debt.md)
- [HADR-001 ADR Content](./HADR-001-adr-content.md)
- [HADR-004 ADR Rules Files](./HADR-004-adr-rules-files.md)
